import { buildMapGraph } from '@engine/map/map-graph.helper';
import { TerritoryId } from '@engine/map/map.models';
import { TerritoryState } from '@engine/models/game.models';
import { calculateReinforcements } from './reinforcements.helper';

const graph = buildMapGraph('CLASSIC_42');

function territoriesOwning(owned: readonly TerritoryId[]): Record<TerritoryId, TerritoryState> {
  const mine = new Set(owned);

  return Object.fromEntries(
    graph.territoryList.map((t) => [
      t.id,
      { id: t.id, ownerId: mine.has(t.id) ? 'p1' : 'p2', armies: 1 },
    ]),
  ) as Record<TerritoryId, TerritoryState>;
}

/** Territories in map order, skipping whole continents so no bonus applies. */
function scattered(count: number): TerritoryId[] {
  const byContinent = new Map<string, TerritoryId[]>();

  for (const t of graph.territoryList) {
    byContinent.set(t.continentId, [...(byContinent.get(t.continentId) ?? []), t.id]);
  }
  const pool = [...byContinent.values()].flatMap((ids) => ids.slice(0, ids.length - 1));

  return pool.slice(0, count);
}

describe('calculateReinforcements', () => {
  it.each([
    [1, 1],
    [2, 1],
    [3, 1],
    [14, 4],
    [20, 6],
  ])('gives floor(territories / 3), at least 1, for %i territories', (owned, expected) => {
    const breakdown = calculateReinforcements(graph, territoriesOwning(scattered(owned)), 'p1');

    expect(breakdown.ownedTerritoriesCount).toBe(owned);
    expect(breakdown.baseArmies).toBe(expected);
    expect(breakdown.totalArmies).toBe(expected);
  });

  it('adds the bonus of every fully owned continent', () => {
    const southAmerica = graph.territoryList
      .filter((t) => t.continentId === 'south_america')
      .map((t) => t.id);
    const breakdown = calculateReinforcements(graph, territoriesOwning(southAmerica), 'p1');

    expect(breakdown).toEqual({
      ownedTerritoriesCount: 4,
      baseArmies: 1,
      continentBonuses: [{ continentId: 'south_america', name: 'Sud America', bonus: 2 }],
      totalArmies: 3,
    });
  });

  it('gives 14 plus every continent bonus for the whole map', () => {
    const all = graph.territoryList.map((t) => t.id);
    const breakdown = calculateReinforcements(graph, territoriesOwning(all), 'p1');

    expect(breakdown.baseArmies).toBe(14);
    expect(breakdown.totalArmies).toBe(14 + 5 + 2 + 5 + 3 + 7 + 2);
  });
});
