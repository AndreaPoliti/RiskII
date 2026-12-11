import { buildMapGraph } from '@engine/map/map-graph.helper';
import { TerritoryId } from '@engine/map/map.models';
import {
  MAP_VIEWBOX,
  TERRITORY_CONTACTS,
  TERRITORY_GEOMETRY,
  UNCLAIMED_LAND_D,
} from './territory-geometry.generated';

const ALL_IDS = buildMapGraph('RISK_II_48').territoryList.map((t) => t.id);

describe('generated territory geometry', () => {
  it('covers exactly the 48 territories of the graph', () => {
    expect(Object.keys(TERRITORY_GEOMETRY).sort()).toEqual([...ALL_IDS].sort());
  });

  it.each(ALL_IDS)('%s has path data, an anchor and a bbox inside the viewBox', (id) => {
    const { d, anchor, bbox } = TERRITORY_GEOMETRY[id as TerritoryId];
    expect(d).toMatch(/^M[\d. ]+.*Z$/);
    expect(anchor.x).toBeGreaterThan(0);
    expect(anchor.x).toBeLessThan(MAP_VIEWBOX.width);
    expect(anchor.y).toBeGreaterThan(0);
    expect(anchor.y).toBeLessThan(MAP_VIEWBOX.height);
    expect(bbox.width).toBeGreaterThan(0);
    expect(bbox.height).toBeGreaterThan(0);
    expect(anchor.x).toBeGreaterThanOrEqual(bbox.x);
    expect(anchor.x).toBeLessThanOrEqual(bbox.x + bbox.width);
    expect(anchor.y).toBeGreaterThanOrEqual(bbox.y);
    expect(anchor.y).toBeLessThanOrEqual(bbox.y + bbox.height);
  });

  it('keeps the map wider than tall, close to the old 1200 board', () => {
    expect(MAP_VIEWBOX.width).toBe(1200);
    expect(MAP_VIEWBOX.height).toBeGreaterThan(500);
    expect(MAP_VIEWBOX.height).toBeLessThan(700);
  });

  it('places Alaska at the west edge and Kamchatka at the east edge', () => {
    expect(TERRITORY_GEOMETRY.alaska.anchor.x).toBeLessThan(MAP_VIEWBOX.width / 4);
    expect(TERRITORY_GEOMETRY.kamchatka.anchor.x).toBeGreaterThan((MAP_VIEWBOX.width * 3) / 4);
  });

  it('records land borders between neighbouring territories', () => {
    const has = (a: TerritoryId, b: TerritoryId) =>
      TERRITORY_CONTACTS.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
    expect(has('western_united_states', 'eastern_united_states')).toBe(true);
    expect(has('egypt', 'north_africa')).toBe(true);
    expect(has('brazil', 'north_africa')).toBe(false);
    expect(has('alaska', 'kamchatka')).toBe(false);
  });

  it('stays light enough to ship in the main bundle', () => {
    const size =
      Object.values(TERRITORY_GEOMETRY).reduce((acc, g) => acc + g.d.length, 0) +
      UNCLAIMED_LAND_D.length;
    expect(size).toBeLessThan(200_000);
  });
});
