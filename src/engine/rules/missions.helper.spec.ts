import { buildMapGraph } from '@engine/map/map-graph.helper';
import { SeededRng } from '@engine/utils/prng';
import { createMissionDeck, dealMissions } from './missions.helper';

describe('mission deck', () => {
  it('holds continent, territory and one elimination mission per player', () => {
    const deck = createMissionDeck(buildMapGraph('CLASSIC_42'), ['p1', 'p2', 'p3']);
    const kinds = deck.map((m) => m.kind);

    expect(kinds.filter((k) => k === 'CONTINENTS').length).toBe(6);
    expect(kinds.filter((k) => k === 'TERRITORIES').length).toBe(2);
    expect(deck.filter((m) => m.kind === 'ELIMINATE').map((m) => m.targetPlayerId)).toEqual([
      'p1',
      'p2',
      'p3',
    ]);
  });

  it('scales territory missions to the map size', () => {
    const counts = (variant: 'CLASSIC_42' | 'RISK_II_48') =>
      createMissionDeck(buildMapGraph(variant), ['p1', 'p2'])
        .filter((m) => m.kind === 'TERRITORIES')
        .map((m) => (m.kind === 'TERRITORIES' ? m.count : 0));
    expect(counts('CLASSIC_42')).toEqual([24, 18]);
    expect(counts('RISK_II_48')).toEqual([27, 21]);
  });

  it('deals one mission per player, reproducibly from the seed', () => {
    const graph = buildMapGraph('RISK_II_48');
    const first = dealMissions(graph, ['p1', 'p2', 'p3', 'p4'], new SeededRng(9));
    const second = dealMissions(graph, ['p1', 'p2', 'p3', 'p4'], new SeededRng(9));

    expect(Object.keys(first)).toEqual(['p1', 'p2', 'p3', 'p4']);
    expect(first).toEqual(second);
  });
});
