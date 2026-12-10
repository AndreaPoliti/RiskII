// src/engine/rules/victory.helper.ts
import { MapGraph, MapVariant } from '@engine/map/map.models';
import { FullGameState, VictoryCondition } from '@engine/models/game.models';

/** The state a victory check reads; a PlayerViewState fits, so the AI can check its own goal. */
export type VictoryInput = Pick<FullGameState, 'territories' | 'players' | 'missions' | 'capitals'>;

/** SPEC 4.1 table: territories to hold for each domination goal, on 42 and 48 territories. */
const DOMINATION_THRESHOLDS: Partial<
  Record<VictoryCondition, [classic42: number, risk48: number]>
> = {
  DOMINATION_100: [42, 48],
  DOMINATION_80: [34, 38],
  DOMINATION_60: [25, 33],
};

/** Enemy capitals to own, besides the own capital, by number of players at the start. */
const REQUIRED_ENEMY_CAPITALS: Record<number, number> = {
  2: 1,
  3: 2,
  4: 2,
  5: 3,
  6: 3,
  7: 4,
  8: 4,
};

/** Territories a domination goal needs, or null for mission and capital games. */
export function getDominationThreshold(
  condition: VictoryCondition,
  variant: MapVariant,
): number | null {
  const row = DOMINATION_THRESHOLDS[condition];

  if (!row) {
    return null;
  }

  return variant === 'CLASSIC_42' ? row[0] : row[1];
}

export function getRequiredEnemyCapitals(playerCount: number): number {
  return REQUIRED_ENEMY_CAPITALS[playerCount] ?? Math.max(1, playerCount - 1);
}

export function countOwnedTerritories(
  state: VictoryInput,
  playerId: string,
  minArmies = 1,
): number {
  return Object.values(state.territories).filter(
    (t) => t.ownerId === playerId && t.armies >= minArmies,
  ).length;
}

/** CAPITAL goal: the player holds the own capital and enough enemy capitals. */
export function hasCapitalVictory(state: VictoryInput, playerId: string): boolean {
  const own = state.capitals[playerId];

  if (!own || state.territories[own]?.ownerId !== playerId) {
    return false;
  }

  const enemyCapitalsHeld = Object.entries(state.capitals).filter(
    ([ownerId, territoryId]) =>
      ownerId !== playerId && state.territories[territoryId]?.ownerId === playerId,
  ).length;

  return enemyCapitalsHeld >= getRequiredEnemyCapitals(state.players.length);
}

function ownsContinent(
  state: VictoryInput,
  graph: MapGraph,
  playerId: string,
  continentId: string,
) {
  return graph.territoryList
    .filter((t) => t.continentId === continentId)
    .every((t) => state.territories[t.id]?.ownerId === playerId);
}

/** MISSION goal: whether the player's secret mission is fulfilled right now. */
export function isMissionAccomplished(
  state: VictoryInput,
  graph: MapGraph,
  playerId: string,
): boolean {
  const mission = state.missions[playerId];

  if (!mission) {
    return false;
  }

  switch (mission.kind) {
    case 'CONTINENTS': {
      const listed = new Set<string>(mission.continentIds);
      const others = Object.keys(graph.continents).filter(
        (id) => !listed.has(id) && ownsContinent(state, graph, playerId, id),
      );

      return (
        mission.continentIds.every((id) => ownsContinent(state, graph, playerId, id)) &&
        others.length >= mission.extraContinents
      );
    }

    case 'TERRITORIES':
      return countOwnedTerritories(state, playerId, mission.minArmies) >= mission.count;

    case 'ELIMINATE': {
      const target = state.players.find((p) => p.id === mission.targetPlayerId);

      if (
        target &&
        target.id !== playerId &&
        target.isEliminated &&
        target.eliminatedBy === playerId
      ) {
        return true;
      }

      const fallbackApplies = !target || target.id === playerId || target.isEliminated;

      return fallbackApplies && countOwnedTerritories(state, playerId) >= mission.fallbackCount;
    }
  }
}

/** The state findWinner reads: the victory input plus the goal and the turn order. */
export type WinnerInput = VictoryInput &
  Pick<FullGameState, 'settings' | 'mapVariant' | 'activePlayerIndex'>;

/** Whether the player meets the match goal right now: domination, capitals or mission. */
function meetsGoal(state: WinnerInput, graph: MapGraph, playerId: string): boolean {
  const condition = state.settings.victoryCondition;

  if (condition === 'CAPITAL') {
    return hasCapitalVictory(state, playerId);
  }

  if (condition === 'MISSION') {
    return isMissionAccomplished(state, graph, playerId);
  }

  const threshold = getDominationThreshold(condition, state.mapVariant);

  return threshold !== null && countOwnedTerritories(state, playerId) >= threshold;
}

/**
 * The first living player who meets the match goal, or null (D15).
 * The active player is checked first, then the others in seat order after it.
 */
export function findWinner(state: WinnerInput, graph: MapGraph): string | null {
  const { players, activePlayerIndex } = state;
  const ordered = [...players.slice(activePlayerIndex), ...players.slice(0, activePlayerIndex)];
  const winner = ordered.find((p) => !p.isEliminated && meetsGoal(state, graph, p.id));

  return winner?.id ?? null;
}
