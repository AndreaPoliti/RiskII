// src/engine/rules/missions.helper.ts
import { ContinentId, MapGraph } from '@engine/map/map.models';
import { MissionCard } from '@engine/models/game.models';
import { SeededRng } from '@engine/utils/prng';
import { getDominationThreshold } from './victory.helper';

/** Continent missions; the last two also ask for one more continent of choice. */
const CONTINENT_MISSIONS: Array<[ContinentId[], number]> = [
  [['north_america', 'africa'], 0],
  [['north_america', 'oceania'], 0],
  [['asia', 'south_america'], 0],
  [['asia', 'africa'], 0],
  [['europe', 'south_america'], 1],
  [['europe', 'oceania'], 1],
];

/** Territory missions on the 42-territory map, scaled to the map size. */
const TERRITORY_MISSIONS_ON_42: Array<{ count: number; minArmies: number }> = [
  { count: 24, minArmies: 1 },
  { count: 18, minArmies: 2 },
];

/** The mission deck for a match: continents, territories and one elimination per player. */
export function createMissionDeck(graph: MapGraph, playerIds: readonly string[]): MissionCard[] {
  const territoryCount = graph.territoryList.length;
  const fallbackCount = getDominationThreshold('DOMINATION_60', graph.variant) ?? territoryCount;
  const continents: MissionCard[] = CONTINENT_MISSIONS.map(
    ([continentIds, extraContinents], i) => ({
      id: `mission_continents_${i + 1}`,
      kind: 'CONTINENTS',
      continentIds,
      extraContinents,
    }),
  );
  const territories: MissionCard[] = TERRITORY_MISSIONS_ON_42.map((m, i) => ({
    id: `mission_territories_${i + 1}`,
    kind: 'TERRITORIES',
    count: Math.round((m.count * territoryCount) / 42),
    minArmies: m.minArmies,
  }));
  const eliminations: MissionCard[] = playerIds.map((targetPlayerId) => ({
    id: `mission_eliminate_${targetPlayerId}`,
    kind: 'ELIMINATE',
    targetPlayerId,
    fallbackCount,
  }));

  return [...continents, ...territories, ...eliminations];
}

/** Shuffles the deck with the match PRNG and deals one mission per player. */
export function dealMissions(
  graph: MapGraph,
  playerIds: readonly string[],
  rng: SeededRng,
): Record<string, MissionCard> {
  const deck = rng.shuffle(createMissionDeck(graph, playerIds));

  return Object.fromEntries(playerIds.map((id, i) => [id, deck[i]]));
}
