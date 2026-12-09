import { TestBed } from '@angular/core/testing';
import type { DataConnection } from 'peerjs';
import { FullGameState, PlayerConfig, TerritoryCard } from '@engine/models/game.models';
import { RiskEngine } from '@engine/risk-engine';
import { ClientToHostMessage, HostToClientMessage } from '@services/network/p2p.models';
import { GameStorageService, SavedGameRecord } from '@services/storage/game-storage.service';
import { FakeGameStorage } from '@services/storage/fake-game-storage';
import { GAME_SESSION_GATEWAY } from './game-session.gateway';
import { LocalSessionGateway } from './local-session.gateway';

const SECRET_STORAGE_KEY = 'risik2_client_secret_id';
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

class FakeConnection {
  readonly sent: HostToClientMessage[] = [];
  private readonly handlers = new Map<string, (arg?: unknown) => void>();

  on(event: string, handler: (arg?: unknown) => void): this {
    this.handlers.set(event, handler);
    return this;
  }

  send(message: HostToClientMessage): void {
    this.sent.push(structuredClone(message));
  }

  close(): void {
    this.handlers.get('close')?.();
  }

  receive(message: ClientToHostMessage): void {
    this.handlers.get('data')?.(message);
  }

  last<T extends HostToClientMessage['type']>(type: T): Extract<HostToClientMessage, { type: T }> {
    const found = this.sent.filter((m) => m.type === type).at(-1);
    if (!found) throw new Error(`No ${type} message sent`);
    return found as Extract<HostToClientMessage, { type: T }>;
  }
}

function card(id: string, symbol: TerritoryCard['symbol']): TerritoryCard {
  return { id, territoryId: null, symbol };
}

function isHidden(c: TerritoryCard): boolean {
  return c.territoryId === null && c.id.startsWith('hidden_');
}

function createGateway(): LocalSessionGateway {
  TestBed.configureTestingModule({
    providers: [{ provide: GameStorageService, useClass: FakeGameStorage }],
  });
  return TestBed.inject(LocalSessionGateway);
}

function savedRecord(fullState: FullGameState): SavedGameRecord {
  return {
    id: 'test',
    title: 'test',
    updatedAt: 0,
    turnNumber: fullState.turnNumber,
    mapVariant: fullState.mapVariant,
    activePlayerName: '',
    playersCount: fullState.players.length,
    fullState,
  };
}

/** A started CLASSIC_42 state where every player holds one known card. */
function stateWithHands(players: PlayerConfig[], activePlayerIndex = 0): FullGameState {
  const state = RiskEngine.createNewGame({
    mapVariant: 'CLASSIC_42',
    players,
    seed: 11,
  }).getFullState();
  state.players.forEach((p, idx) => (p.cards = [card(`card_of_${p.id}_${idx}`, 'INFANTRY')]));
  state.activePlayerIndex = activePlayerIndex;
  return state;
}

/** Turns the gateway into a running host whose slot p1 belongs to the host secret. */
function becomeHost(gateway: LocalSessionGateway): string {
  const hostSecret = localStorage.getItem(SECRET_STORAGE_KEY)!;
  gateway.networkMode.set('HOST');
  gateway.roomCode.set('RSK-TEST42');
  gateway.lobbySlots.update((slots) =>
    slots.map((s, idx) =>
      idx === 0 ? { ...s, assignedClientSecretId: hostSecret, isOnlineConnected: true } : s,
    ),
  );
  return hostSecret;
}

function connectGuest(gateway: LocalSessionGateway): FakeConnection {
  const conn = new FakeConnection();
  gateway['transport'].acceptGuestConnection(conn as unknown as DataConnection);
  return conn;
}

describe('GameSessionGateway contract', () => {
  beforeEach(() => localStorage.clear());

  it('resolves the UI gateway token to the local session gateway', () => {
    const gateway = createGateway();
    expect(TestBed.inject(GAME_SESSION_GATEWAY)).toBe(gateway);
  });
});

describe('LocalSessionGateway P2P security', () => {
  beforeEach(() => localStorage.clear());

  it('never sends client secrets to guests in LOBBY_SYNC', () => {
    const gateway = createGateway();
    becomeHost(gateway);
    const conn = connectGuest(gateway);

    conn.receive({ type: 'JOIN_LOBBY', clientSecretId: 'guest-secret', playerName: 'Ospite' });

    const sync = conn.last('LOBBY_SYNC');
    expect(sync.yourPlayerId).toBe('p2');
    expect(JSON.stringify(sync)).not.toContain('guest-secret');
    expect(sync.slots.every((s) => !('assignedClientSecretId' in s))).toBe(true);
  });

  it('never sends client secrets to guests in STATE_SYNC', () => {
    const gateway = createGateway();
    const hostSecret = becomeHost(gateway);
    const conn = connectGuest(gateway);
    conn.receive({ type: 'JOIN_LOBBY', clientSecretId: 'guest-secret', playerName: 'Ospite' });

    gateway.startNewGame();

    const sync = JSON.stringify(conn.last('STATE_SYNC'));
    expect(sync).not.toContain('guest-secret');
    expect(sync).not.toContain(hostSecret);
  });

  it('binds a connection to the secret of its first JOIN_LOBBY', () => {
    const gateway = createGateway();
    const hostSecret = becomeHost(gateway);
    const conn = connectGuest(gateway);
    conn.receive({ type: 'JOIN_LOBBY', clientSecretId: 'guest-secret', playerName: 'Ospite' });
    gateway.startNewGame();
    const before = JSON.stringify(gateway.state().territories);

    // The guest replays the host secret to act as p1, whose turn it is.
    const p1Territory = Object.values(gateway.state().territories).find((t) => t.ownerId === 'p1')!;
    conn.receive({
      type: 'GAME_COMMAND',
      clientSecretId: hostSecret,
      command: { type: 'DEPLOY_ARMIES', playerId: 'p1', territoryId: p1Territory.id, armies: 1 },
    });

    expect(JSON.stringify(gateway.state().territories)).toBe(before);
    expect(conn.last('COMMAND_ERROR').error).toContain('p2');
  });

  it('ignores a later JOIN_LOBBY or CLAIM_SLOT that carries another secret', () => {
    const gateway = createGateway();
    const hostSecret = becomeHost(gateway);
    const conn = connectGuest(gateway);
    conn.receive({ type: 'JOIN_LOBBY', clientSecretId: 'guest-secret', playerName: 'Ospite' });

    conn.receive({ type: 'JOIN_LOBBY', clientSecretId: hostSecret, playerName: 'Impostore' });
    conn.receive({ type: 'CLAIM_SLOT', clientSecretId: hostSecret, slotId: 'p3', playerName: 'X' });

    const slots = gateway.lobbySlots();
    expect(slots[0].assignedClientSecretId).toBe(hostSecret);
    expect(slots[0].name).not.toBe('Impostore');
    expect(slots.find((s) => s.id === 'p3')?.assignedClientSecretId).toBe('guest-secret');
    expect(slots.filter((s) => s.assignedClientSecretId === 'guest-secret')).toHaveLength(1);
  });

  it('refuses to claim a slot that another guest holds', () => {
    const gateway = createGateway();
    becomeHost(gateway);
    const first = connectGuest(gateway);
    first.receive({ type: 'JOIN_LOBBY', clientSecretId: 'guest-a', playerName: 'A' });
    const second = connectGuest(gateway);
    second.receive({ type: 'JOIN_LOBBY', clientSecretId: 'guest-b', playerName: 'B' });
    const slotOfA = gateway.lobbySlots().find((s) => s.assignedClientSecretId === 'guest-a')!;

    second.receive({
      type: 'CLAIM_SLOT',
      clientSecretId: 'guest-b',
      slotId: slotOfA.id,
      playerName: 'B',
    });

    expect(gateway.lobbySlots().find((s) => s.id === slotOfA.id)?.assignedClientSecretId).toBe(
      'guest-a',
    );
  });

  it('ignores messages sent before JOIN_LOBBY', () => {
    const gateway = createGateway();
    becomeHost(gateway);
    const conn = connectGuest(gateway);

    conn.receive({
      type: 'CLAIM_SLOT',
      clientSecretId: 'guest-secret',
      slotId: 'p3',
      playerName: 'X',
    });

    expect(gateway.lobbySlots().some((s) => s.assignedClientSecretId === 'guest-secret')).toBe(
      false,
    );
    expect(conn.sent).toEqual([]);
  });

  it('creates the client secret with crypto.randomUUID', () => {
    createGateway();
    expect(localStorage.getItem(SECRET_STORAGE_KEY)).toMatch(UUID_PATTERN);
  });

  it('replaces a legacy Math.random secret', () => {
    localStorage.setItem(SECRET_STORAGE_KEY, 'secret_abc123_1700000000000');
    createGateway();
    expect(localStorage.getItem(SECRET_STORAGE_KEY)).toMatch(UUID_PATTERN);
  });

  it('keeps an existing UUID secret across reloads', () => {
    const existing = crypto.randomUUID();
    localStorage.setItem(SECRET_STORAGE_KEY, existing);
    createGateway();
    expect(localStorage.getItem(SECRET_STORAGE_KEY)).toBe(existing);
  });
});

describe('LocalSessionGateway hidden information', () => {
  const players: PlayerConfig[] = [
    { id: 'p1', name: 'Uno', color: '#ef4444', isAi: false },
    { id: 'p2', name: 'Due', color: '#3b82f6', isAi: true, aiGeneralId: 'NAPOLEON' },
    { id: 'p3', name: 'Tre', color: '#22c55e', isAi: true, aiGeneralId: 'VAUBAN' },
  ];

  beforeEach(() => localStorage.clear());
  afterEach(() => vi.useRealTimers());

  it('sends guests without a slot a view that hides every hand', () => {
    const gateway = createGateway();
    becomeHost(gateway);
    gateway.loadSavedGame(savedRecord(stateWithHands(players)));
    const conn = new FakeConnection();
    gateway['transport']['guestConnections'].set(
      'no-slot-secret',
      conn as unknown as DataConnection,
    );

    gateway['broadcastGameStateFromHost']();

    const sync = conn.last('STATE_SYNC');
    expect(sync.yourPlayerId).toBeNull();
    expect(sync.state.players.flatMap((p) => p.cards).every(isHidden)).toBe(true);
  });

  it('gives the AI its own player view', () => {
    vi.useFakeTimers();
    const gateway = createGateway();
    gateway.loadSavedGame(savedRecord(stateWithHands(players, 1)));
    const viewSpy = vi.spyOn(gateway['engine'], 'getPlayerView');

    vi.advanceTimersByTime(400);

    const viewers = viewSpy.mock.calls.map(([viewer]) => viewer);
    expect(viewers).toContain('p2');
    expect(viewers).not.toContain(undefined);
  });
});

describe('LocalSessionGateway HotSeat', () => {
  const twoHumans: PlayerConfig[] = [
    { id: 'p1', name: 'Uno', color: '#ef4444', isAi: false },
    { id: 'p2', name: 'Due', color: '#3b82f6', isAi: false },
  ];

  beforeEach(() => localStorage.clear());

  function loadFortifyingP1(gateway: LocalSessionGateway, players: PlayerConfig[]): void {
    const state = stateWithHands(players);
    state.phase = 'FORTIFY';
    gateway.loadSavedGame(savedRecord(state));
  }

  it('hides every hand until the active human confirms the handoff', () => {
    const gateway = createGateway();
    loadFortifyingP1(gateway, twoHumans);

    expect(gateway.hotSeatHandoffPlayer()?.id).toBe('p1');
    expect(gateway.canActNow()).toBe(false);
    expect(
      gateway
        .state()
        .players.flatMap((p) => p.cards)
        .every(isHidden),
    ).toBe(true);
  });

  it('shows only the active human hand after the handoff', () => {
    const gateway = createGateway();
    loadFortifyingP1(gateway, twoHumans);

    gateway.confirmHotSeatHandoff();

    expect(gateway.hotSeatHandoffPlayer()).toBeNull();
    expect(gateway.canActNow()).toBe(true);
    expect(gateway.state().players[0].cards.every(isHidden)).toBe(false);
    expect(gateway.state().players[1].cards.every(isHidden)).toBe(true);
  });

  it('asks for a new handoff when the turn passes to another human', () => {
    const gateway = createGateway();
    loadFortifyingP1(gateway, twoHumans);
    gateway.confirmHotSeatHandoff();

    gateway.dispatch({ type: 'END_TURN', playerId: 'p1' });

    expect(gateway.hotSeatHandoffPlayer()?.id).toBe('p2');
    expect(
      gateway
        .state()
        .players.flatMap((p) => p.cards)
        .every(isHidden),
    ).toBe(true);
  });

  it('needs no handoff with a single human player', () => {
    const gateway = createGateway();
    loadFortifyingP1(gateway, [
      twoHumans[0],
      { id: 'p2', name: 'Due', color: '#3b82f6', isAi: true, aiGeneralId: 'NAPOLEON' },
    ]);

    expect(gateway.hotSeatHandoffPlayer()).toBeNull();
    expect(gateway.state().players[0].cards.every(isHidden)).toBe(false);
    expect(gateway.state().players[1].cards.every(isHidden)).toBe(true);
  });
});
