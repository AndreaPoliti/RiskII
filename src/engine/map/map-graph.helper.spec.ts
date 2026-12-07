import { MapVariant } from './map.models';
import { buildMapGraph, validateGraphSymmetry } from './map-graph.helper';

describe('buildMapGraph', () => {
  const cases: [MapVariant, number][] = [
    ['RISK_II_48', 48],
    ['CLASSIC_42', 42],
  ];

  for (const [variant, size] of cases) {
    it(`builds ${size} territories for ${variant}`, () => {
      expect(buildMapGraph(variant).territoryList).toHaveLength(size);
    });

    it(`has a symmetric adjacency graph for ${variant}`, () => {
      expect(validateGraphSymmetry(buildMapGraph(variant))).toEqual([]);
    });

    it(`has no isolated territory in ${variant}`, () => {
      const isolated = buildMapGraph(variant)
        .territoryList.filter((t) => t.neighbors.length === 0)
        .map((t) => t.id);
      expect(isolated).toEqual([]);
    });
  }
});
