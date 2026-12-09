// src/engine/models/game.models.ts
import { ContinentId, MapVariant, TerritoryId } from '@engine/map/map.models';

export type TurnPhase =
  | 'SETUP_ALLOCATION'
  | 'SETUP_CAPITAL'
  | 'SETUP_DEPLOYMENT'
  | 'DEPLOY'
  | 'ATTACK'
  | 'OCCUPY'
  | 'FORTIFY'
  | 'GAME_OVER';

// ================= IMPOSTAZIONI PARTITA (SPEC 4.1) =================

export type TerritoryAllocation = 'RANDOM' | 'GRAB' | 'ELECTION';
export type InitialDeployment = 'AUTOMATIC' | 'MANUAL';
export type CardTradeMode = 'ASCENDING' | 'FIXED_SET';
export type VictoryCondition =
  'DOMINATION_100' | 'DOMINATION_80' | 'DOMINATION_60' | 'MISSION' | 'CAPITAL';

export interface GameSettings {
  territoryAllocation: TerritoryAllocation;
  initialDeployment: InitialDeployment;
  cardTradeMode: CardTradeMode;
  victoryCondition: VictoryCondition;
}

/** Settings of a match created without explicit settings, and of older saves. */
export const DEFAULT_GAME_SETTINGS: GameSettings = {
  territoryAllocation: 'RANDOM',
  initialDeployment: 'AUTOMATIC',
  cardTradeMode: 'ASCENDING',
  victoryCondition: 'DOMINATION_100',
};

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 8;

/** A secret mission (SPEC 4.1, MISSION victory). */
export type MissionCard =
  | {
      id: string;
      kind: 'CONTINENTS';
      continentIds: ContinentId[];
      /** Further whole continents of the holder's choice. */
      extraContinents: number;
    }
  | { id: string; kind: 'TERRITORIES'; count: number; minArmies: number }
  | {
      id: string;
      kind: 'ELIMINATE';
      targetPlayerId: string;
      /** Territories to own instead, when the target is the holder or falls to someone else. */
      fallbackCount: number;
    };

/** The open ELECTION auction: one territory at a time, raised publicly. */
export interface AuctionState {
  currentTerritoryId: TerritoryId;
  queue: TerritoryId[];
  /** Lots already put back once because nobody bid. */
  requeued: TerritoryId[];
  highBid: number;
  highBidderId: string | null;
  budgets: Record<string, number>;
}

export const ELECTION_BUDGET = 1000;

export type CardSymbol = 'INFANTRY' | 'CAVALRY' | 'ARTILLERY' | 'WILD';

export interface TerritoryCard {
  id: string;
  territoryId: TerritoryId | null;
  symbol: CardSymbol;
}

export type AiGeneralId = 'CAMPBELL' | 'VAUBAN' | 'MARLBOROUGH' | 'NAPOLEON';

export interface PlayerConfig {
  id: string;
  name: string;
  color: string;
  isAi: boolean;
  aiGeneralId?: AiGeneralId;
}

export interface PlayerState extends PlayerConfig {
  isEliminated: boolean;
  /** Who took the last territory of this player. */
  eliminatedBy?: string | null;
  reinforcementsAvailable: number;
  conqueredTerritoryThisTurn: boolean;
  cards: TerritoryCard[];
}

export interface TerritoryState {
  id: TerritoryId;
  /** Null only while GRAB or ELECTION still allocate the map. */
  ownerId: string | null;
  armies: number;
}

export interface PendingOccupation {
  fromId: TerritoryId;
  toId: TerritoryId;
  minArmies: number;
  maxArmies: number;
}

export interface DieDuelResult {
  attackerRoll: number;
  defenderRoll: number;
  attackerWon: boolean;
}

export interface CombatReport {
  /** Sequential combat number within the match, from FullGameState.combatSequence. */
  id: number;
  fromId: TerritoryId;
  toId: TerritoryId;
  attackerPlayerId: string;
  defenderPlayerId: string;
  attackerRolls: number[];
  defenderRolls: number[];
  diceDuels: DieDuelResult[];
  attackerLosses: number;
  defenderLosses: number;
  attackerRemainingArmies: number;
  defenderRemainingArmies: number;
  conquered: boolean;
  roundsFought: number;
}

export interface ReinforcementBreakdown {
  ownedTerritoriesCount: number;
  largestConnectedEmpire: number;
  baseArmies: number;
  continentBonuses: { continentId: ContinentId; name: string; bonus: number }[];
  totalArmies: number;
}

export interface FullGameState {
  gameId: string;
  mapVariant: MapVariant;
  settings: GameSettings;
  rngState: number;
  turnNumber: number;
  activePlayerIndex: number;
  phase: TurnPhase;
  players: PlayerState[];
  territories: Record<TerritoryId, TerritoryState>;
  /** Traccia quante armate sono state schierate su ogni territorio nel turno corrente */
  deployedThisTurn: Partial<Record<TerritoryId, number>>;
  /** Territorio di origine bloccato una volta iniziato lo spostamento tattico multiplo */
  fortifySourceId: TerritoryId | null;
  deck: TerritoryCard[];
  discardPile: TerritoryCard[];
  cardTradesCount: number;
  /** Number of combats resolved so far; the source of CombatReport.id. */
  combatSequence: number;
  pendingOccupation: PendingOccupation | null;
  lastCombat: CombatReport | null;
  lastReinforcementBreakdown: ReinforcementBreakdown | null;
  winnerId: string | null;
  /** ELECTION allocation in progress, else null. */
  auction: AuctionState | null;
  /** Capitals chosen so far; the view shows only the viewer entry until all are revealed. */
  pendingCapitals: Record<string, TerritoryId>;
  /** Revealed capitals, by player. */
  capitals: Record<string, TerritoryId>;
  /** Secret missions; the view shows only the viewer entry. */
  missions: Record<string, MissionCard>;
}

export type PlayerViewState = Omit<FullGameState, 'rngState' | 'deck' | 'discardPile'> & {
  deckCount: number;
};

// ================= COMANDI (Command Pattern) =================

export type GameCommand =
  | {
      type: 'TRADE_CARDS';
      playerId: string;
      cardIds: [string, string, string];
    }
  | {
      type: 'DEPLOY_ARMIES';
      playerId: string;
      territoryId: TerritoryId;
      armies: number;
    }
  | {
      type: 'ATTACK';
      playerId: string;
      fromId: TerritoryId;
      toId: TerritoryId;
      mode: 'SINGLE' | 'BLITZ';
      attackerDice?: 1 | 2 | 3;
    }
  | {
      type: 'OCCUPY_TERRITORY';
      playerId: string;
      armiesToMove: number;
    }
  | {
      type: 'END_ATTACK_PHASE';
      playerId: string;
    }
  | {
      type: 'FORTIFY';
      playerId: string;
      fromId: TerritoryId;
      toId: TerritoryId;
      armies: number;
    }
  | {
      type: 'END_TURN';
      playerId: string;
    }
  | { type: 'CLAIM_TERRITORY'; playerId: string; territoryId: TerritoryId }
  | { type: 'PLACE_BID'; playerId: string; raise: 5 | 10 }
  /** Sent only by the host gateway clock; never accepted from a guest. */
  | { type: 'CLOSE_AUCTION_LOT'; playerId: string }
  | { type: 'CHOOSE_CAPITAL'; playerId: string; territoryId: TerritoryId }
  | { type: 'CLAIM_MISSION_VICTORY'; playerId: string };

export interface ActionResult {
  success: boolean;
  error?: string;
  state: PlayerViewState;
}
