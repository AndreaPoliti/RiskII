// src/services/gateway/local-session.gateway.ts
import { computed, inject, Injectable, signal } from '@angular/core';
import { computeNextAiCommand } from '@engine/ai/ai-bot';
import { computeAiBid } from '@engine/ai/ai-setup';
import { MapVariant } from '@engine/map/map.models';
import {
  ActionResult,
  FullGameState,
  GameSettings,
  MAX_PLAYERS,
  GameCommand,
  PlayerConfig,
  PlayerViewState,
} from '@engine/models/game.models';
import { RULE_PRESETS } from '@engine/models/rule-presets';
import { RiskEngine } from '@engine/risk-engine';
import {
  HostToClientMessage,
  LobbySlotInfo,
  NetworkMode,
  PublicLobbySlot,
} from '@services/network/p2p.models';
import {
  createRoomCode,
  GuestMessage,
  normalizeRoomCode,
  PeerTransport,
} from '@services/network/peer-transport';
import { GameStorageService, SavedGameRecord } from '@services/storage/game-storage.service';
import { translate } from '@app/i18n/translate';
import type { GameSessionGateway } from './game-session.gateway';

const SECRET_STORAGE_KEY = 'risik2_client_secret_id';

/** ELECTION clock (SPEC 4.1 as amended in docs/plans/_game-settings.md). */
const AUCTION_TICK_MS = 250;
const AUCTION_IDLE_MS = 5_000;
const AUCTION_COUNTDOWN_MS = 5_000;
const AUCTION_LOT_MAX_MS = 60_000;

/** AI generals wait this long after the last bid, so humans can follow the auction. */
const AUCTION_AI_DELAY_MS = 1_200;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/**
 * Creates a seed for a new match; the engine itself never reads a random source.
 * The seed only picks where the game PRNG starts: it is not a secret (issue #4).
 */
function createGameSeed(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0];
}

/** Keeps only the PlayerConfig fields, so lobby secrets never enter the game state. */
function toPlayerConfig(slot: PlayerConfig): PlayerConfig {
  const { id, name, color, isAi, aiGeneralId } = slot;

  return aiGeneralId ? { id, name, color, isAi, aiGeneralId } : { id, name, color, isAi };
}

/** Removes the client secret from each slot before the slots leave the host. */
function toPublicSlots(slots: LobbySlotInfo[]): PublicLobbySlot[] {
  return slots.map(({ assignedClientSecretId: _, ...slot }) => slot);
}

/** Lobby seats before anyone edits them: the host plus three AI generals, named from the catalog. */
export const DEFAULT_PLAYERS: LobbySlotInfo[] = [
  { id: 'p1', name: translate('players.host'), color: '#ef4444', isAi: false },
  {
    id: 'p2',
    name: translate('players.ai.NAPOLEON'),
    color: '#3b82f6',
    isAi: true,
    aiGeneralId: 'NAPOLEON',
  },
  {
    id: 'p3',
    name: translate('players.ai.VAUBAN'),
    color: '#22c55e',
    isAi: true,
    aiGeneralId: 'VAUBAN',
  },
  {
    id: 'p4',
    name: translate('players.ai.MARLBOROUGH'),
    color: '#eab308',
    isAi: true,
    aiGeneralId: 'MARLBOROUGH',
  },
];

/**
 * Runs the match on this device (OFFLINE and HOST) or mirrors the host's view
 * (GUEST). Session rules live here; PeerTransport only moves messages.
 */
@Injectable({ providedIn: 'root' })
export class LocalSessionGateway implements GameSessionGateway {
  private readonly storage = inject(GameStorageService);
  private engine!: RiskEngine;
  private aiTimer: ReturnType<typeof setTimeout> | null = null;

  private readonly clientSecretId = this.getOrCreateClientSecret();
  private readonly transport = new PeerTransport(
    this.clientSecretId,
    {
      onGuestJoined: (secret, name) => this.onGuestJoined(secret, name),
      onGuestMessage: (secret, message) => this.onGuestMessage(secret, message),
      onGuestLeft: (secret) => this.onGuestLeft(secret),
    },
    {
      onHostMessage: (message) => this.handleHostMessageOnGuest(message),
      onHostClosed: () => {
        this.connectionStatus.set(translate('network.status.hostClosed'));
        this.lastError.set(translate('network.errors.hostClosed'));
      },
    },
  );

  // Match state signals
  readonly state = signal<PlayerViewState>(null!);
  readonly lastError = signal<string | null>(null);
  readonly isAiThinking = signal<boolean>(false);
  readonly isLobbyOpen = signal<boolean>(true);
  readonly savedGames = signal<SavedGameRecord[]>([]);

  // P2P multiplayer signals
  readonly networkMode = signal<NetworkMode>('OFFLINE');
  readonly roomCode = signal<string | null>(null);
  readonly connectionStatus = signal<string>(translate('network.status.offline'));
  readonly localPlayerId = signal<string | null>('p1');
  readonly lobbySlots = signal<LobbySlotInfo[]>(structuredClone(DEFAULT_PLAYERS));
  /** The lobby starts from the original board game rules (D19). */
  readonly lobbyMapVariant = signal<MapVariant>(RULE_PRESETS.RISIKO_CLASSIC.mapVariant);
  readonly lobbySettings = signal<GameSettings>({ ...RULE_PRESETS.RISIKO_CLASSIC.settings });

  /** Seconds left before the current ELECTION lot closes, once nobody bids for 5 seconds. */
  readonly auctionCountdown = signal<number | null>(null);
  private auctionTimer: ReturnType<typeof setInterval> | null = null;
  private auctionLotKey = '';
  private auctionBidKey = '';
  private lotStartedAt = 0;
  private lastBidAt = 0;
  private aiBidRotation = 0;

  /** HotSeat: the human who confirmed sitting at the device for the current turn. */
  private readonly hotSeatConfirmedId = signal<string | null>(null);

  readonly activePlayer = computed(() => {
    const s = this.state();

    return s.players[s.activePlayerIndex];
  });

  /**
   * Whether whoever looks at this screen may move now.
   * - OFFLINE: any human player may move (HotSeat).
   * - HOST / GUEST: only when the active turn belongs to its localPlayerId.
   */
  readonly canActNow = computed(() => {
    if (this.isAiThinking()) {
      return false;
    }

    if (this.hotSeatHandoffPlayer()) {
      return false;
    }

    const active = this.activePlayer();

    if (!active || active.isAi) {
      return false;
    }

    if (this.networkMode() === 'OFFLINE') {
      return true;
    }

    return active.id === this.localPlayerId();
  });

  /** The local player, so the card tray always shows its own hand. */
  readonly myViewerPlayer = computed(() => {
    const s = this.state();

    if (this.networkMode() === 'OFFLINE') {
      return this.activePlayer();
    }

    const myId = this.localPlayerId();

    return s.players.find((p) => p.id === myId) ?? this.activePlayer();
  });

  /**
   * HotSeat with two or more humans: the human whose turn it is, until they confirm
   * that the device was handed to them. Every hand stays hidden meanwhile.
   */
  readonly hotSeatHandoffPlayer = computed(() => {
    if (this.networkMode() !== 'OFFLINE' || this.isLobbyOpen()) {
      return null;
    }

    const s = this.state();
    // The open auction is public and played by everyone at once: no handoff.
    if (s.phase === 'GAME_OVER' || s.auction) {
      return null;
    }

    const active = s.players[s.activePlayerIndex];

    if (!active || active.isAi || s.players.filter((p) => !p.isAi).length < 2) {
      return null;
    }

    return active.id === this.hotSeatConfirmedId() ? null : active;
  });

  constructor() {
    this.engine = RiskEngine.createNewGame({
      mapVariant: 'RISK_II_48',
      players: DEFAULT_PLAYERS.map(toPlayerConfig),
      seed: createGameSeed(),
    });
    this.refreshLocalView();
    void this.refreshSavesList();
  }

  /** HotSeat: the active human confirms they hold the device, and their hand is shown. */
  confirmHotSeatHandoff(): void {
    const player = this.hotSeatHandoffPlayer();

    if (!player) {
      return;
    }

    this.hotSeatConfirmedId.set(player.id);
    this.refreshLocalView();
  }

  /**
   * Who looks at this screen. HOST: its own seat. OFFLINE: the only human, or the
   * active human once the HotSeat handoff is confirmed; otherwise a spectator.
   */
  private localViewerId(): string | null {
    if (this.networkMode() === 'HOST') {
      return this.localPlayerId();
    }

    const full = this.engine.getFullState();
    const humans = full.players.filter((p) => !p.isAi);

    if (humans.length === 1) {
      return humans[0].id;
    }

    if (full.auction) {
      return null;
    }

    const active = full.players[full.activePlayerIndex];

    return !active.isAi && active.id === this.hotSeatConfirmedId() ? active.id : null;
  }

  private refreshLocalView(): void {
    this.state.set(this.engine.getPlayerView(this.localViewerId()));
    this.syncAuctionClock();
  }

  // ================= P2P MULTIPLAYER (HOST AND GUEST) =================

  /**
   * Opens a room as HOST under a short code (such as RSK-7KQ2MX).
   */
  hostOnlineRoom(hostName: string): void {
    this.disconnectNetwork();
    const shortCode = createRoomCode();

    this.connectionStatus.set(translate('network.status.creatingRoom'));
    this.transport.hostRoom(shortCode, {
      onOpen: () => {
        this.networkMode.set('HOST');
        this.roomCode.set(shortCode);
        this.localPlayerId.set('p1');
        this.connectionStatus.set(translate('network.status.roomActive', { code: shortCode }));

        // Seat 1 belongs to the host
        const slots = structuredClone(this.lobbySlots());

        if (slots.length > 0) {
          slots[0].id = 'p1';
          slots[0].name = hostName.trim() || translate('players.hostFallback');
          slots[0].isAi = false;
          slots[0].assignedClientSecretId = this.clientSecretId;
          slots[0].isOnlineConnected = true;
        }

        this.lobbySlots.set(slots);
      },
      onError: (type) => {
        this.lastError.set(translate('network.errors.p2p', { type }));
        this.connectionStatus.set(translate('network.status.error', { type }));
      },
    });
  }

  /**
   * Joins a friend's room as GUEST.
   */
  joinOnlineRoom(codeInput: string, guestName: string): void {
    if (!codeInput.trim()) {
      return;
    }

    this.disconnectNetwork();
    const normalizedCode = normalizeRoomCode(codeInput);

    this.connectionStatus.set(translate('network.status.connecting', { code: normalizedCode }));
    this.transport.joinRoom(normalizedCode, {
      onOpen: () => {
        this.networkMode.set('GUEST');
        this.roomCode.set(normalizedCode);
        this.connectionStatus.set(translate('network.status.connected', { code: normalizedCode }));
        this.transport.sendToHost({
          type: 'JOIN_LOBBY',
          clientSecretId: this.clientSecretId,
          playerName: guestName.trim() || translate('players.guestFallback'),
        });
      },
      onError: (type) => {
        this.connectionStatus.set(translate('network.status.connectFailed', { type }));
        this.lastError.set(translate('network.errors.roomNotFound', { code: normalizedCode }));
      },
    });
  }

  /**
   * Lets a guest claim one lobby seat.
   */
  claimLobbySlot(slotId: string, playerName: string): void {
    if (this.networkMode() !== 'GUEST') {
      return;
    }

    this.transport.sendToHost({
      type: 'CLAIM_SLOT',
      clientSecretId: this.clientSecretId,
      slotId,
      playerName,
    });
  }

  disconnectNetwork(): void {
    this.transport.close();

    this.networkMode.set('OFFLINE');
    this.roomCode.set(null);
    this.localPlayerId.set('p1');
    this.connectionStatus.set(translate('network.status.offline'));
  }

  // ================= P2P HOST INTERNALS =================

  private onGuestJoined(secret: string, playerName: string): void {
    this.assignOrReconnectGuestSlot(secret, playerName);
    this.broadcastLobbyFromHost();
    // A match already running reaches the guest at once
    if (!this.isLobbyOpen()) {
      this.broadcastGameStateFromHost();
    }
  }

  private onGuestMessage(secret: string, message: GuestMessage): void {
    if (message.type === 'CLAIM_SLOT') {
      this.assignGuestToSpecificSlot(secret, message.slotId, message.playerName);
      this.broadcastLobbyFromHost();
    } else if (message.type === 'GAME_COMMAND') {
      this.handleRemoteGuestCommand(secret, message.command);
    }
  }

  private onGuestLeft(secret: string): void {
    const updated = this.lobbySlots().map((s) =>
      s.assignedClientSecretId === secret ? { ...s, isOnlineConnected: false } : s,
    );
    this.lobbySlots.set(updated);
    this.broadcastLobbyFromHost();
  }

  private assignOrReconnectGuestSlot(secretId: string, name: string): void {
    const slots = structuredClone(this.lobbySlots());

    // 1. A guest that held a seat gets it back (reconnect after a reload)
    let existing = slots.find((s) => s.assignedClientSecretId === secretId);

    if (existing) {
      existing.isOnlineConnected = true;
      existing.name = name || existing.name;
      this.lobbySlots.set(slots);

      return;
    }

    // 2. Take the first free human seat, or turn the first AI seat into a human one
    let target =
      slots.find((s) => !s.isAi && !s.assignedClientSecretId) ?? slots.find((s) => s.isAi);

    if (target) {
      target.isAi = false;
      delete target.aiGeneralId;
      target.name = name;
      target.assignedClientSecretId = secretId;
      target.isOnlineConnected = true;
    } else if (slots.length < MAX_PLAYERS) {
      const newIdx = slots.length + 1;
      slots.push({
        id: `p${newIdx}`,
        name,
        color: '#a855f7',
        isAi: false,
        assignedClientSecretId: secretId,
        isOnlineConnected: true,
      });
    }

    this.lobbySlots.set(slots);
  }

  private assignGuestToSpecificSlot(secretId: string, slotId: string, name: string): void {
    const slots = structuredClone(this.lobbySlots());
    const target = slots.find((s) => s.id === slotId);
    // A seat held by the host or by another guest cannot be taken over.
    if (!target || (target.assignedClientSecretId && target.assignedClientSecretId !== secretId)) {
      return;
    }

    // Frees the guest's previous seat
    for (const s of slots) {
      if (s.assignedClientSecretId === secretId) {
        s.assignedClientSecretId = undefined;
        s.isOnlineConnected = false;
      }
    }

    target.isAi = false;
    delete target.aiGeneralId;
    target.name = name || target.name;
    target.assignedClientSecretId = secretId;
    target.isOnlineConnected = true;

    this.lobbySlots.set(slots);
  }

  private handleRemoteGuestCommand(secretId: string, command: GameCommand): void {
    const slot = this.lobbySlots().find((s) => s.assignedClientSecretId === secretId);

    if (!slot) {
      this.transport.sendToGuest(secretId, {
        type: 'COMMAND_ERROR',
        error: translate('network.errors.notSeated'),
      });

      return;
    }

    if (command.type === 'CLOSE_AUCTION_LOT') {
      this.transport.sendToGuest(secretId, {
        type: 'COMMAND_ERROR',
        error: translate('network.errors.hostClosesLots'),
      });

      return;
    }

    // Forces the playerId bound to the guest's WebRTC channel (anti-spoofing)
    const verifiedCommand: GameCommand = {
      ...command,
      playerId: slot.id,
    };

    const res = this.dispatch(verifiedCommand);

    if (!res.success && res.error) {
      this.transport.sendToGuest(secretId, { type: 'COMMAND_ERROR', error: res.error });
    }
  }

  public broadcastLobbyFromHost(): void {
    if (this.networkMode() !== 'HOST') {
      return;
    }

    const code = this.roomCode() ?? '';
    const slots = this.lobbySlots();

    for (const secretId of this.transport.connectedGuests()) {
      const assignedSlot = slots.find((s) => s.assignedClientSecretId === secretId);
      this.transport.sendToGuest(secretId, {
        type: 'LOBBY_SYNC',
        roomCode: code,
        mapVariant: this.lobbyMapVariant(),
        settings: this.lobbySettings(),
        slots: toPublicSlots(slots),
        yourPlayerId: assignedSlot?.id ?? null,
        isGameInProgress: !this.isLobbyOpen(),
      });
    }
  }

  private broadcastGameStateFromHost(): void {
    if (this.networkMode() !== 'HOST') {
      return;
    }

    const slots = this.lobbySlots();

    for (const secretId of this.transport.connectedGuests()) {
      const assignedSlot = slots.find((s) => s.assignedClientSecretId === secretId);
      const viewerId = assignedSlot?.id ?? null;
      this.transport.sendToGuest(secretId, {
        type: 'STATE_SYNC',
        yourPlayerId: viewerId,
        state: this.engine.getPlayerView(viewerId),
        isAiThinking: this.isAiThinking(),
        isLobbyOpen: this.isLobbyOpen(),
        auctionCountdown: this.auctionCountdown(),
      });
    }
  }

  private handleHostMessageOnGuest(msg: HostToClientMessage): void {
    if (msg.type === 'LOBBY_SYNC') {
      this.lobbyMapVariant.set(msg.mapVariant);
      this.lobbySettings.set(msg.settings);
      this.lobbySlots.set(msg.slots);
      this.localPlayerId.set(msg.yourPlayerId);
    } else if (msg.type === 'STATE_SYNC') {
      this.localPlayerId.set(msg.yourPlayerId);
      this.state.set(msg.state);
      this.isAiThinking.set(msg.isAiThinking);
      this.isLobbyOpen.set(msg.isLobbyOpen);
      this.auctionCountdown.set(msg.auctionCountdown);
      this.lastError.set(null);
    } else if (msg.type === 'COMMAND_ERROR') {
      this.lastError.set(msg.error);
    }
  }

  // ================= MATCH AND SAVES =================

  async refreshSavesList(): Promise<void> {
    const saves = await this.storage.getAllSaves();

    this.savedGames.set(saves);
  }

  startNewGame(
    mapVariant: MapVariant = this.lobbyMapVariant(),
    players: PlayerConfig[] = this.lobbySlots(),
  ): void {
    if (this.networkMode() === 'GUEST') {
      return;
    }

    this.clearAiTimer();
    this.engine = RiskEngine.createNewGame({
      mapVariant,
      players: players.map(toPlayerConfig),
      seed: createGameSeed(),
      settings: this.lobbySettings(),
    });
    this.hotSeatConfirmedId.set(null);
    this.refreshLocalView();
    this.lastError.set(null);
    this.isLobbyOpen.set(false);

    this.persistAutosave();
    this.broadcastGameStateFromHost();
    this.scheduleAiIfNeeded();
  }

  loadSavedGame(record: SavedGameRecord): void {
    if (this.networkMode() === 'GUEST') {
      return;
    }

    this.clearAiTimer();
    const restoredState: FullGameState = structuredClone(record.fullState);

    this.engine = new RiskEngine(restoredState);

    // Lobby seats follow the players of the loaded save
    const currentSlots = this.lobbySlots();
    const syncedSlots: LobbySlotInfo[] = restoredState.players.map((p, idx) => {
      const existingSlot = currentSlots[idx];

      return {
        id: p.id,
        name: p.name,
        color: p.color,
        isAi: p.isAi,
        aiGeneralId: p.aiGeneralId,
        assignedClientSecretId: p.isAi ? undefined : existingSlot?.assignedClientSecretId,
        isOnlineConnected: p.isAi ? false : existingSlot?.isOnlineConnected,
      };
    });
    this.lobbySlots.set(syncedSlots);

    this.hotSeatConfirmedId.set(null);
    this.isLobbyOpen.set(false);
    this.refreshLocalView();
    this.lastError.set(null);

    this.broadcastLobbyFromHost();
    this.broadcastGameStateFromHost();
    this.scheduleAiIfNeeded();
  }

  async saveManualGame(title: string): Promise<void> {
    if (this.networkMode() === 'GUEST') {
      return;
    }

    await this.storage.saveManualSlot(title, this.engine.getFullState());
    await this.refreshSavesList();
  }

  async deleteSavedGame(id: string): Promise<void> {
    await this.storage.deleteSave(id);
    await this.refreshSavesList();
  }

  dispatch(command: GameCommand): ActionResult {
    // A P2P guest forwards the command to the host over WebRTC
    if (this.networkMode() === 'GUEST') {
      this.transport.sendToHost({
        type: 'GAME_COMMAND',
        clientSecretId: this.clientSecretId,
        command,
      });

      return { success: true, state: this.state() };
    }

    // Authoritative run (OFFLINE or HOST)
    const result = this.engine.dispatch(command);

    this.refreshLocalView();
    this.lastError.set(result.error ?? null);

    if (result.success) {
      this.persistAutosave();
      this.broadcastGameStateFromHost();
    }

    this.scheduleAiIfNeeded();

    return result;
  }

  openLobby(): void {
    this.clearAiTimer();
    this.isAiThinking.set(false);
    void this.refreshSavesList();
    this.isLobbyOpen.set(true);
    this.syncAuctionClock();
    this.broadcastGameStateFromHost();
  }

  resumeCurrentGame(): void {
    this.isLobbyOpen.set(false);
    this.broadcastGameStateFromHost();
    this.scheduleAiIfNeeded();
  }

  private persistAutosave(): void {
    if (this.networkMode() === 'GUEST') {
      return;
    }

    void this.storage.saveAutosave(this.engine.getFullState()).then(() => this.refreshSavesList());
  }

  private scheduleAiIfNeeded(): void {
    this.clearAiTimer();
    this.syncAuctionClock();

    if (this.networkMode() === 'GUEST' || this.isLobbyOpen()) {
      this.isAiThinking.set(false);

      return;
    }

    const current = this.state();
    // During the open auction the AI bids through the auction clock instead.
    if (current.phase === 'GAME_OVER' || current.auction) {
      this.isAiThinking.set(false);
      this.broadcastGameStateFromHost();

      return;
    }

    const active = current.players[current.activePlayerIndex];

    if (!active.isAi) {
      this.isAiThinking.set(false);
      this.broadcastGameStateFromHost();

      return;
    }

    this.isAiThinking.set(true);
    this.broadcastGameStateFromHost();

    this.aiTimer = setTimeout(() => {
      // The AI sees only its own PlayerViewState, as SPEC 7.1 requires.
      const aiView = this.engine.getPlayerView(active.id);
      const cmd = computeNextAiCommand(aiView, this.engine.getMapGraph());
      const res = this.engine.dispatch(cmd);

      if (!res.success) {
        this.engine.dispatch({ type: 'END_TURN', playerId: active.id });
      }

      this.refreshLocalView();

      this.persistAutosave();
      this.broadcastGameStateFromHost();
      this.scheduleAiIfNeeded();
    }, 350);
  }

  private clearAiTimer(): void {
    if (this.aiTimer !== null) {
      clearTimeout(this.aiTimer);
      this.aiTimer = null;
    }
  }

  // ================= ELECTION AUCTION (HOST AND OFFLINE) =================

  /** Starts or stops the auction clock to match the current state. */
  private syncAuctionClock(): void {
    const running =
      this.networkMode() !== 'GUEST' && !this.isLobbyOpen() && this.state()?.auction != null;

    if (!running) {
      if (this.auctionTimer !== null) {
        clearInterval(this.auctionTimer);
        this.auctionTimer = null;
      }

      this.auctionLotKey = '';
      this.setAuctionCountdown(null);

      return;
    }

    this.observeAuction(Date.now());
    this.auctionTimer ??= setInterval(() => this.tickAuction(), AUCTION_TICK_MS);
  }

  /** Restarts the lot clock on a new lot and the idle clock on a new bid. */
  private observeAuction(now: number): void {
    const auction = this.state().auction;

    if (!auction) {
      return;
    }

    const lotKey = `${auction.currentTerritoryId}:${auction.queue.length}`;

    if (lotKey !== this.auctionLotKey) {
      this.auctionLotKey = lotKey;
      this.lotStartedAt = now;
      this.lastBidAt = now;
    }

    const bidKey = `${lotKey}:${auction.highBid}:${auction.highBidderId}`;

    if (bidKey !== this.auctionBidKey) {
      this.auctionBidKey = bidKey;
      this.lastBidAt = now;
    }
  }

  private tickAuction(): void {
    const now = Date.now();

    this.observeAuction(now);

    const idle = now - this.lastBidAt;

    if (
      now - this.lotStartedAt >= AUCTION_LOT_MAX_MS ||
      idle >= AUCTION_IDLE_MS + AUCTION_COUNTDOWN_MS
    ) {
      this.setAuctionCountdown(null);
      this.dispatch({ type: 'CLOSE_AUCTION_LOT', playerId: this.state().players[0].id });

      return;
    }

    this.setAuctionCountdown(
      idle >= AUCTION_IDLE_MS
        ? Math.ceil((AUCTION_IDLE_MS + AUCTION_COUNTDOWN_MS - idle) / 1000)
        : null,
    );

    if (idle >= AUCTION_AI_DELAY_MS) {
      this.placeAiBid();
    }
  }

  /** The first AI general, in rotating order, that wants to raise bids once. */
  private placeAiBid(): void {
    const generals = this.state().players.filter((p) => p.isAi && !p.isEliminated);

    for (let i = 0; i < generals.length; i++) {
      const general = generals[(this.aiBidRotation + i) % generals.length];
      const bid = computeAiBid(
        this.engine.getPlayerView(general.id),
        this.engine.getMapGraph(),
        general.id,
      );

      if (bid) {
        this.aiBidRotation = (this.aiBidRotation + i + 1) % generals.length;
        this.dispatch(bid);

        return;
      }
    }
  }

  private setAuctionCountdown(value: number | null): void {
    if (this.auctionCountdown() === value) {
      return;
    }

    this.auctionCountdown.set(value);
    this.broadcastGameStateFromHost();
  }

  private getOrCreateClientSecret(): string {
    const existing = localStorage.getItem(SECRET_STORAGE_KEY);
    // Older builds stored a guessable Math.random secret: replace it.
    if (existing && UUID_PATTERN.test(existing)) {
      return existing;
    }

    const generated = crypto.randomUUID();

    localStorage.setItem(SECRET_STORAGE_KEY, generated);

    return generated;
  }
}
