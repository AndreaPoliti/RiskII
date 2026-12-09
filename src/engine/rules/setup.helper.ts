// src/engine/rules/setup.helper.ts
import { TerritoryId } from '@engine/map/map.models';
import {
  AuctionState,
  ELECTION_BUDGET,
  PlayerState,
  TerritoryState,
} from '@engine/models/game.models';
import { SeededRng } from '@engine/utils/prng';

/** Gives a free territory to a player, with 1 army taken from the starting pool. */
export function claimTerritory(territory: TerritoryState, player: PlayerState): void {
  territory.ownerId = player.id;
  territory.armies = 1;
  player.reinforcementsAvailable = Math.max(0, player.reinforcementsAvailable - 1);
}

/**
 * AUTOMATIC deployment: each player's remaining pool goes one army at a time
 * to a random owned territory, with no 1 + neighbors cap.
 */
export function distributeRemainingArmies(
  territories: Record<TerritoryId, TerritoryState>,
  players: PlayerState[],
  rng: SeededRng,
): void {
  for (const player of players) {
    const ownedIds = Object.values(territories)
      .filter((t) => t.ownerId === player.id)
      .map((t) => t.id);

    while (player.reinforcementsAvailable > 0 && ownedIds.length > 0) {
      territories[ownedIds[rng.nextInt(0, ownedIds.length - 1)]].armies += 1;
      player.reinforcementsAvailable -= 1;
    }
  }
}

/** Opens the ELECTION auction on the first lot of a shuffled queue. */
export function createAuction(lots: TerritoryId[], playerIds: string[]): AuctionState {
  const [currentTerritoryId, ...queue] = lots;

  return {
    currentTerritoryId,
    queue,
    requeued: [],
    highBid: 0,
    highBidderId: null,
    budgets: Object.fromEntries(playerIds.map((id) => [id, ELECTION_BUDGET])),
  };
}

/** The player with fewest territories; ties are drawn with the match PRNG. */
export function pickPlayerWithFewestTerritories(
  territories: Record<TerritoryId, TerritoryState>,
  players: PlayerState[],
  rng: SeededRng,
): PlayerState {
  const counts = players.map(
    (p) => Object.values(territories).filter((t) => t.ownerId === p.id).length,
  );
  const fewest = Math.min(...counts);
  const tied = players.filter((_, idx) => counts[idx] === fewest);

  return tied[rng.nextInt(0, tied.length - 1)];
}
