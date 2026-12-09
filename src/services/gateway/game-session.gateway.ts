// src/services/gateway/game-session.gateway.ts
import { InjectionToken, Signal, WritableSignal, inject } from '@angular/core';
import { MapVariant } from '@engine/map/map.models';
import {
  ActionResult,
  GameCommand,
  GameSettings,
  PlayerConfig,
  PlayerState,
  PlayerViewState,
} from '@engine/models/game.models';
import { LobbySlotInfo, NetworkMode } from '@services/network/p2p.models';
import { SavedGameRecord } from '@services/storage/game-storage.service';
import { LocalSessionGateway } from './local-session.gateway';

/**
 * The only door between the UI and a match (SPEC 2, rule 1). Components read
 * a PlayerViewState and send GameCommand objects; they never see the engine,
 * the FullGameState or the network transport behind it.
 */
export interface GameSessionGateway {
  /* Match view */
  readonly state: Signal<PlayerViewState>;
  readonly activePlayer: Signal<PlayerState>;
  readonly myViewerPlayer: Signal<PlayerState>;
  readonly canActNow: Signal<boolean>;
  readonly isAiThinking: Signal<boolean>;
  readonly lastError: Signal<string | null>;
  readonly hotSeatHandoffPlayer: Signal<PlayerState | null>;

  /* Lobby and network */
  readonly isLobbyOpen: Signal<boolean>;
  readonly networkMode: Signal<NetworkMode>;
  readonly roomCode: Signal<string | null>;
  readonly connectionStatus: Signal<string>;
  readonly localPlayerId: Signal<string | null>;
  readonly lobbySlots: WritableSignal<LobbySlotInfo[]>;
  readonly lobbyMapVariant: WritableSignal<MapVariant>;
  readonly lobbySettings: WritableSignal<GameSettings>;
  readonly auctionCountdown: Signal<number | null>;
  readonly savedGames: Signal<SavedGameRecord[]>;

  dispatch(command: GameCommand): ActionResult;
  confirmHotSeatHandoff(): void;

  hostOnlineRoom(hostName: string): void;
  joinOnlineRoom(codeInput: string, guestName: string): void;
  claimLobbySlot(slotId: string, playerName: string): void;
  disconnectNetwork(): void;
  broadcastLobbyFromHost(): void;

  startNewGame(mapVariant?: MapVariant, players?: PlayerConfig[]): void;
  loadSavedGame(record: SavedGameRecord): void;
  saveManualGame(title: string): Promise<void>;
  deleteSavedGame(id: string): Promise<void>;
  openLobby(): void;
  resumeCurrentGame(): void;
}

/** Injects the session gateway the UI talks to; the local gateway by default. */
export const GAME_SESSION_GATEWAY = new InjectionToken<GameSessionGateway>('GameSessionGateway', {
  providedIn: 'root',
  factory: () => inject(LocalSessionGateway),
});
