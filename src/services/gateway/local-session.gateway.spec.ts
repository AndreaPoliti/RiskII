import { TestBed } from '@angular/core/testing';
import type { DataConnection } from 'peerjs';
import {
  DEFAULT_GAME_SETTINGS,
  FullGameState,
  PlayerConfig,
  TerritoryCard,
} from '@engine/models/game.models';
import { RiskEngine } from '@engine/risk-engine';
import { ClientToHostMessage, HostToClientMessage } from '@services/network/p2p.models';
import { GameStorageService, SavedGameRecord } from '@services/storage/game-storage.service';
import { FakeGameStorage } from '@services/storage/fake-game-storage';
import { translate } from '@app/i18n/translate';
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
    // A fixed seed whose first player is p1.
    const seedSpy = vi.spyOn(crypto, 'getRandomValues').mockImplementation((array) => {
      (array as Uint32Array)[0] = 5;
      return array;
    });
    gateway.startNewGame();
    seedSpy.mockRestore();
    expect(gateway.state().activePlayerIndex).toBe(0);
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

describe('LocalSessionGateway game settings', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.useRealTimers());

  it('starts the new game with the lobby settings', () => {
    const gateway = createGateway();
    gateway.lobbySettings.set({ ...DEFAULT_GAME_SETTINGS, cardTradeMode: 'FIXED_SET' });

    gateway.startNewGame();

    expect(gateway.state().settings.cardTradeMode).toBe('FIXED_SET');
  });

  it('sends the lobby settings to guests', () => {
    const gateway = createGateway();
    becomeHost(gateway);
    gateway.lobbySettings.set({ ...DEFAULT_GAME_SETTINGS, victoryCondition: 'MISSION' });
    const conn = connectGuest(gateway);

    conn.receive({ type: 'JOIN_LOBBY', clientSecretId: 'guest-secret', playerName: 'Ospite' });

    expect(conn.last('LOBBY_SYNC').settings.victoryCondition).toBe('MISSION');
  });

  it('sends the deploy cap to guests in LOBBY_SYNC', () => {
    const gateway = createGateway();
    becomeHost(gateway);
    gateway.lobbySettings.set({ ...DEFAULT_GAME_SETTINGS, deployCap: 'NONE' });
    const conn = connectGuest(gateway);

    conn.receive({ type: 'JOIN_LOBBY', clientSecretId: 'guest-secret', playerName: 'Ospite' });

    expect(conn.last('LOBBY_SYNC').settings.deployCap).toBe('NONE');
  });
});

describe('LocalSessionGateway election auction clock', () => {
  const humans: PlayerConfig[] = [
    { id: 'p1', name: 'Uno', color: '#ef4444', isAi: false },
    { id: 'p2', name: 'Due', color: '#3b82f6', isAi: false },
  ];

  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
  });
  afterEach(() => vi.useRealTimers());

  function startElection(players: PlayerConfig[]): LocalSessionGateway {
    const gateway = createGateway();
    gateway.lobbySettings.set({ ...DEFAULT_GAME_SETTINGS, territoryAllocation: 'ELECTION' });
    gateway.startNewGame('CLASSIC_42', players);
    return gateway;
  }

  const lot = (gateway: LocalSessionGateway) => gateway.state().auction!.currentTerritoryId;

  it('shows a 5-second countdown after 5 seconds without bids, then closes the lot', () => {
    const gateway = startElection(humans);
    const first = lot(gateway);

    vi.advanceTimersByTime(4_900);
    expect(gateway.auctionCountdown()).toBeNull();

    vi.advanceTimersByTime(300);
    expect(gateway.auctionCountdown()).toBe(5);

    vi.advanceTimersByTime(5_000);
    expect(lot(gateway)).not.toBe(first);
    expect(gateway.state().auction!.queue.at(-1)).toBe(first);
  });

  it('restarts the wait after a bid', () => {
    const gateway = startElection(humans);
    const first = lot(gateway);

    vi.advanceTimersByTime(7_000);
    gateway.dispatch({ type: 'PLACE_BID', playerId: 'p2', raise: 5 });
    vi.advanceTimersByTime(4_000);

    expect(gateway.auctionCountdown()).toBeNull();
    expect(lot(gateway)).toBe(first);

    vi.advanceTimersByTime(6_500);
    expect(gateway.state().territories[first].ownerId).toBe('p2');
  });

  it('closes a lot after 60 seconds even while bids go on', () => {
    const gateway = startElection(humans);
    const first = lot(gateway);

    for (let second = 0; second < 56; second += 4) {
      const bidder = second % 8 === 0 ? 'p1' : 'p2';
      gateway.dispatch({ type: 'PLACE_BID', playerId: bidder, raise: 5 });
      vi.advanceTimersByTime(4_000);
    }
    vi.advanceTimersByTime(4_500);

    expect(gateway.state().territories[first].ownerId).not.toBeNull();
  });

  it('lets AI generals bid', () => {
    const gateway = startElection([
      humans[0],
      { id: 'p2', name: 'Due', color: '#3b82f6', isAi: true, aiGeneralId: 'NAPOLEON' },
    ]);

    vi.advanceTimersByTime(2_000);

    expect(gateway.state().auction!.highBidderId).toBe('p2');
  });

  it('never lets a guest close a lot', () => {
    const gateway = createGateway();
    becomeHost(gateway);
    const conn = connectGuest(gateway);
    conn.receive({ type: 'JOIN_LOBBY', clientSecretId: 'guest-secret', playerName: 'Ospite' });
    gateway.lobbySettings.set({ ...DEFAULT_GAME_SETTINGS, territoryAllocation: 'ELECTION' });
    gateway.startNewGame('CLASSIC_42', humans);
    const first = lot(gateway);

    conn.receive({
      type: 'GAME_COMMAND',
      clientSecretId: 'guest-secret',
      command: { type: 'CLOSE_AUCTION_LOT', playerId: 'p2' },
    });

    expect(lot(gateway)).toBe(first);
    expect(conn.last('COMMAND_ERROR').error).toBe(translate('network.errors.hostClosesLots'));
  });
});

describe('LocalSessionGateway text', () => {
  beforeEach(() => localStorage.clear());

  it('reads the default seats and the offline status from the catalog', () => {
    const gateway = createGateway();

    expect(gateway.connectionStatus()).toBe(translate('network.status.offline'));
    expect(gateway.lobbySlots()[0].name).toBe(translate('players.host'));
    expect(gateway.lobbySlots()[1].name).toBe(translate('players.ai.NAPOLEON'));
  });

  it('tells a guest without a seat why the command fails, from the catalog', () => {
    const gateway = createGateway();
    becomeHost(gateway);
    const conn = connectGuest(gateway);
    conn.receive({ type: 'JOIN_LOBBY', clientSecretId: 'guest-secret', playerName: 'Ospite' });
    gateway.lobbySlots.update((slots) =>
      slots.map((s) => ({ ...s, assignedClientSecretId: undefined })),
    );

    conn.receive({
      type: 'GAME_COMMAND',
      clientSecretId: 'guest-secret',
      command: { type: 'END_TURN', playerId: 'p2' },
    });

    expect(conn.last('COMMAND_ERROR').error).toBe(translate('network.errors.notSeated'));
  });
});
