import { MapGraph, TerritoryId } from '@engine/map/map.models';
import { PlayerViewState } from '@engine/models/game.models';

/** The five map views of SPEC section 10. */
export type MapView =
  'POLITICAL' | 'CONTINENTS' | 'BORDER_THREAT' | 'TROOP_STRENGTH' | 'CARDS_HELD';

/** The views in switch order, Political first. */
export const MAP_VIEWS: readonly MapView[] = [
  'POLITICAL',
  'CONTINENTS',
  'BORDER_THREAT',
  'TROOP_STRENGTH',
  'CARDS_HELD',
];

/** How one territory is painted in a view: a 0-5 level for CSS, and a highlight flag. */
export interface TerritoryPaint {
  readonly level: number | null;
  readonly highlight: boolean;
}

const MAX_LEVEL = 5;

/** Own armies over adjacent enemy armies, from safest (level 0) down to the last bucket. */
const THREAT_RATIOS = [2, 1.5, 1, 0.75, 0.5];

const UNPAINTED: TerritoryPaint = { level: null, highlight: false };

/** Level of a border territory: 0 when own armies at least double the enemy, 5 below half. */
function threatLevel(own: number, enemy: number): number {
  const ratio = own / enemy;
  const bucket = THREAT_RATIOS.findIndex((min) => ratio >= min);

  return bucket === -1 ? MAX_LEVEL : bucket;
}

/** Paints every territory of the graph for a view, from the viewer's side. */
export function paintMap(
  view: MapView,
  state: PlayerViewState,
  graph: MapGraph,
  viewerId: string | null,
): Record<TerritoryId, TerritoryPaint> {
  const paint = {} as Record<TerritoryId, TerritoryPaint>;
  const territories = state.territories;

  for (const node of graph.territoryList) {
    paint[node.id] = UNPAINTED;
  }

  if (view === 'BORDER_THREAT' && viewerId) {
    for (const node of graph.territoryList) {
      if (territories[node.id].ownerId !== viewerId) {
        continue;
      }

      const enemy = node.neighbors
        .map((id) => territories[id])
        .filter((t) => t.ownerId !== null && t.ownerId !== viewerId)
        .reduce((sum, t) => sum + t.armies, 0);

      if (enemy > 0) {
        paint[node.id] = {
          level: threatLevel(territories[node.id].armies, enemy),
          highlight: false,
        };
      }
    }
  }

  if (view === 'TROOP_STRENGTH') {
    const owned = graph.territoryList.filter((node) => territories[node.id].ownerId !== null);
    const max = Math.max(1, ...owned.map((node) => territories[node.id].armies));

    for (const node of owned) {
      const level = Math.ceil((territories[node.id].armies / max) * MAX_LEVEL);

      paint[node.id] = { level, highlight: false };
    }
  }

  if (view === 'CARDS_HELD' && viewerId) {
    const hand = state.players.find((p) => p.id === viewerId)?.cards ?? [];

    for (const card of hand) {
      if (card.territoryId && paint[card.territoryId]) {
        const isOwn = territories[card.territoryId].ownerId === viewerId;

        paint[card.territoryId] = { level: isOwn ? 1 : 0, highlight: true };
      }
    }
  }

  return paint;
}
