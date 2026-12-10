// src/engine/ai/ai-setup.ts
import { MapGraph, TerritoryId, TerritoryNode } from '@engine/map/map.models';
import { GameCommand, PlayerViewState } from '@engine/models/game.models';

/** Armies per step under ROUND_ROBIN_3 (D4). */
const ROUND_ROBIN_STEP = 3;

/** Share of a continent the player owns, from 0 to 1. */
function continentShare(
  state: PlayerViewState,
  graph: MapGraph,
  node: TerritoryNode,
  playerId: string,
) {
  const continent = graph.territoryList.filter((t) => t.continentId === node.continentId);
  const owned = continent.filter((t) => state.territories[t.id].ownerId === playerId).length;

  return owned / continent.length;
}

/** How much a territory is worth to the player during the setup, higher is better. */
function setupValue(
  state: PlayerViewState,
  graph: MapGraph,
  node: TerritoryNode,
  playerId: string,
  continentFocusBonus: number,
): number {
  const continentSize = graph.territoryList.filter(
    (t) => t.continentId === node.continentId,
  ).length;
  const ownNeighbors = node.neighbors.filter(
    (id) => state.territories[id].ownerId === playerId,
  ).length;

  return (
    continentShare(state, graph, node, playerId) * continentFocusBonus +
    ownNeighbors * 4 +
    (12 - continentSize)
  );
}

function bestOf<T>(items: T[], score: (item: T) => number): T {
  return items.reduce((best, item) => (score(item) > score(best) ? item : best));
}

/** The AI move in SETUP_ALLOCATION (GRAB), SETUP_CAPITAL and SETUP_DEPLOYMENT. */
export function computeSetupCommand(
  state: PlayerViewState,
  graph: MapGraph,
  playerId: string,
  continentFocusBonus: number,
): GameCommand {
  const owned = graph.territoryList.filter((t) => state.territories[t.id].ownerId === playerId);
  const enemyNeighbors = (node: TerritoryNode) =>
    node.neighbors.filter((id) => state.territories[id].ownerId !== playerId).length;

  if (state.phase === 'SETUP_ALLOCATION') {
    const free = graph.territoryList.filter((t) => state.territories[t.id].ownerId === null);
    const pick = bestOf(free, (t) => setupValue(state, graph, t, playerId, continentFocusBonus));

    return { type: 'CLAIM_TERRITORY', playerId, territoryId: pick.id };
  }

  if (state.phase === 'SETUP_CAPITAL') {
    // A capital deep inside the own territories is the hardest to reach.
    const pick = bestOf(owned, (t) => -enemyNeighbors(t) * 10 + state.territories[t.id].armies);

    return { type: 'CHOOSE_CAPITAL', playerId, territoryId: pick.id };
  }

  const player = state.players.find((p) => p.id === playerId)!;
  const frontline = owned.filter((t) => enemyNeighbors(t) > 0);
  const pick = bestOf(frontline.length > 0 ? frontline : owned, (t) => {
    const capitalBonus = state.capitals[playerId] === t.id ? 20 : 0;

    return enemyNeighbors(t) * 3 + continentShare(state, graph, t, playerId) * 10 + capitalBonus;
  });

  const stepLeft =
    state.settings.initialDeployment === 'ROUND_ROBIN_3'
      ? ROUND_ROBIN_STEP - state.setupPlacedThisTurn
      : player.reinforcementsAvailable;

  return {
    type: 'DEPLOY_ARMIES',
    playerId,
    territoryId: pick.id,
    armies: Math.min(stepLeft, player.reinforcementsAvailable),
  };
}

/**
 * The AI raise in the open ELECTION auction, or null to stay out. The AI values
 * the lot by its setup value and spreads its budget over the lots it still needs.
 */
export function computeAiBid(
  state: PlayerViewState,
  graph: MapGraph,
  playerId: string,
): GameCommand | null {
  const auction = state.auction;

  if (state.phase !== 'SETUP_ALLOCATION' || !auction || auction.highBidderId === playerId) {
    return null;
  }

  const player = state.players.find((p) => p.id === playerId);
  if (!player || player.isEliminated) {
    return null;
  }

  const budget = auction.budgets[playerId] ?? 0;
  const alive = state.players.filter((p) => !p.isEliminated).length;
  const lotsLeft = auction.queue.length + 1;
  const owned = Object.values(state.territories).filter((t) => t.ownerId === playerId).length;
  const fairShare = Math.ceil(graph.territoryList.length / alive);
  const stillNeeded = Math.max(1, fairShare - owned);
  const node = graph.territories[auction.currentTerritoryId as TerritoryId];
  const value = 20 + setupValue(state, graph, node, playerId, 40);
  const limit = Math.min(value, budget / Math.min(stillNeeded, lotsLeft) + 10, budget);
  const bid = auction.highBid + 5;

  return bid <= limit ? { type: 'PLACE_BID', playerId, raise: 5 } : null;
}
