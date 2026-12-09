// src/engine/rules/starting-armies.helper.ts
import { MapVariant } from '@engine/map/map.models';
import { MAX_PLAYERS, MIN_PLAYERS } from '@engine/models/game.models';

/** SPEC 4.2: starting armies per player, by player count, on 42 and 48 territories. */
const STARTING_ARMIES: Record<number, [classic42: number, risk48: number]> = {
  2: [40, 45],
  3: [35, 40],
  4: [30, 35],
  5: [25, 30],
  6: [20, 25],
  7: [20, 22],
  8: [15, 20],
};

/** Starting armies of each player, the territory armies included. */
export function getStartingArmies(playerCount: number, variant: MapVariant): number {
  const row = STARTING_ARMIES[playerCount];

  if (!row || playerCount < MIN_PLAYERS || playerCount > MAX_PLAYERS) {
    throw new Error(`Una partita richiede da ${MIN_PLAYERS} a ${MAX_PLAYERS} giocatori.`);
  }

  return variant === 'CLASSIC_42' ? row[0] : row[1];
}
