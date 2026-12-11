import { MapGraph, TerritoryId } from '@engine/map/map.models';
import {
  MAP_VIEWBOX,
  TERRITORY_CONTACTS,
  TERRITORY_GEOMETRY,
} from './territory-geometry.generated';

/** A dashed line between two neighbors whose shapes do not touch. */
export interface SeaRoute {
  /** Pair key, the two ids sorted and joined by `--`; shared by both halves of a wrap-around. */
  readonly route: string;
  readonly from: TerritoryId;
  readonly to: TerritoryId;
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
  /** Half of a route that crosses the map edge (the Pacific). */
  readonly isWrapAround: boolean;
}

/** How far a wrap-around half reaches past its anchor towards the map edge. */
const WRAP_STUB = 70;

/** Sorted pair keys of territories whose shapes share a border. */
const contactKeys = new Set(TERRITORY_CONTACTS.map(([a, b]) => [a, b].sort().join('--')));

/** Neighbor pairs of the graph that share no land border, as lines between anchors. */
export function buildSeaRoutes(graph: MapGraph): SeaRoute[] {
  const routes: SeaRoute[] = [];
  const seen = new Set<string>();

  for (const from of graph.territoryList) {
    for (const toId of from.neighbors) {
      const route = [from.id, toId].sort().join('--');

      if (seen.has(route) || contactKeys.has(route) || !graph.territories[toId]) {
        continue;
      }

      const a = TERRITORY_GEOMETRY[from.id].anchor;
      const b = TERRITORY_GEOMETRY[toId].anchor;

      seen.add(route);

      if (Math.abs(a.x - b.x) <= MAP_VIEWBOX.width / 2) {
        routes.push({
          route,
          from: from.id,
          to: toId,
          x1: a.x,
          y1: a.y,
          x2: b.x,
          y2: b.y,
          isWrapAround: false,
        });

        continue;
      }

      const [west, east] = a.x < b.x ? [a, b] : [b, a];
      const [westId, eastId] = a.x < b.x ? [from.id, toId] : [toId, from.id];

      routes.push(
        {
          route,
          from: westId,
          to: eastId,
          x1: west.x,
          y1: west.y,
          x2: west.x - WRAP_STUB,
          y2: west.y,
          isWrapAround: true,
        },
        {
          route,
          from: eastId,
          to: westId,
          x1: east.x,
          y1: east.y,
          x2: east.x + WRAP_STUB,
          y2: east.y,
          isWrapAround: true,
        },
      );
    }
  }

  return routes;
}
