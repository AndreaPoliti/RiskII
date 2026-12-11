import { Component, computed, input, output } from '@angular/core';
import { MessageKey } from '@app/i18n/translate';
import { TranslatePipe } from '@app/i18n/translate.pipe';
import { buildMapGraph } from '@engine/map/map-graph.helper';
import { TerritoryId } from '@engine/map/map.models';
import { PlayerViewState } from '@engine/models/game.models';
import { MapView, paintMap } from '@app/map-art/map-view-paint';
import { buildSeaRoutes } from '@app/map-art/sea-routes';
import {
  GRATICULE_D,
  MAP_VIEWBOX,
  SPHERE_D,
  TERRITORY_GEOMETRY,
  UNCLAIMED_LAND_D,
} from '@app/map-art/territory-geometry.generated';

/** DEPLOY badge of one territory under the FRIENDLY_NEIGHBORS cap (D3). */
export interface DeployQuotaBadge {
  readonly alreadyDeployed: number;
  readonly maxPerTurn: number;
  readonly remainingAllowed: number;
}

/** Below this bbox area (viewBox units squared) a territory gets a ring to stay visible. */
const SMALL_TERRITORY_AREA = 60;

/** Offset of the name label under the army badge. */
const LABEL_OFFSET = 19;

@Component({
  imports: [TranslatePipe],
  selector: 'app-map-canvas',
  templateUrl: './map-canvas.html',
  styleUrls: ['./map-canvas.scss', './map-canvas-art.scss', './map-canvas-views.scss'],
})
/** The antique world map: territory shapes, army seals, sea routes and selection. */
export class MapCanvasComponent {
  readonly state = input.required<PlayerViewState>();
  readonly sourceId = input<TerritoryId | null>(null);
  readonly targetId = input<TerritoryId | null>(null);
  readonly validTargets = input<ReadonlySet<TerritoryId>>(new Set());
  readonly quotas = input<ReadonlyMap<TerritoryId, DeployQuotaBadge>>(new Map());
  readonly view = input<MapView>('POLITICAL');
  /** Whose side BORDER_THREAT and CARDS_HELD take: the local viewer. */
  readonly viewerId = input<string | null>(null);

  readonly territorySelect = output<TerritoryId>();

  readonly viewBox = `0 0 ${MAP_VIEWBOX.width} ${MAP_VIEWBOX.height}`;
  readonly width = MAP_VIEWBOX.width;
  readonly height = MAP_VIEWBOX.height;
  readonly sphereD = SPHERE_D;
  readonly graticuleD = GRATICULE_D;
  readonly unclaimedD = UNCLAIMED_LAND_D;
  readonly labelOffset = LABEL_OFFSET;

  readonly graph = computed(() => buildMapGraph(this.state().mapVariant));

  /** Static drawing data of the active territories; owners and armies are read per render. */
  readonly territories = computed(() =>
    this.graph().territoryList.map((node) => {
      const geometry = TERRITORY_GEOMETRY[node.id];

      return {
        id: node.id,
        name: node.name,
        continentId: node.continentId,
        d: geometry.d,
        anchor: geometry.anchor,
        isSmall: geometry.bbox.width * geometry.bbox.height < SMALL_TERRITORY_AREA,
      };
    }),
  );

  /** Territories outside the variant (the 6 islands on CLASSIC_42), drawn as plain land. */
  readonly inertLandD = computed(() => {
    const active = this.graph().territories;

    return (Object.keys(TERRITORY_GEOMETRY) as TerritoryId[])
      .filter((id) => !active[id])
      .map((id) => TERRITORY_GEOMETRY[id].d)
      .join('');
  });

  readonly seaRoutes = computed(() => buildSeaRoutes(this.graph()));

  readonly paint = computed(() =>
    paintMap(this.view(), this.state(), this.graph(), this.viewerId()),
  );

  /** Continents with their bonus, for the CONTINENTS legend. */
  readonly continents = computed(() => Object.values(this.graph().continents));

  /** Bottom-left corner of the legend, outside the oval of the globe. */
  readonly legendY = MAP_VIEWBOX.height - 128;

  readonly levels = [0, 1, 2, 3, 4, 5];

  /** End labels of the 0-5 color scale, for the views that paint levels. */
  readonly scaleLegend = computed<{ low: MessageKey; high: MessageKey } | null>(() => {
    switch (this.view()) {
      case 'BORDER_THREAT':
        return { low: 'mapView.threatLow', high: 'mapView.threatHigh' };
      case 'TROOP_STRENGTH':
        return { low: 'mapView.troopsLow', high: 'mapView.troopsHigh' };
      default:
        return null;
    }
  });

  /** Straight attack line between the selected source and target, when both are set. */
  readonly attackLine = computed(() => {
    const from = this.sourceId();
    const to = this.targetId();

    if (!from || !to) {
      return null;
    }

    const a = TERRITORY_GEOMETRY[from].anchor;
    const b = TERRITORY_GEOMETRY[to].anchor;

    return Math.abs(a.x - b.x) > MAP_VIEWBOX.width / 2
      ? null
      : { x1: a.x, y1: a.y, x2: b.x, y2: b.y };
  });

  /** Owner of the capital on this territory: revealed capitals, or the viewer's pending one. */
  capitalOwner(territoryId: TerritoryId): string | null {
    const s = this.state();
    const all = { ...(s.capitals ?? {}), ...(s.pendingCapitals ?? {}) };

    return Object.keys(all).find((playerId) => all[playerId] === territoryId) ?? null;
  }

  isRouteHighlighted(from: TerritoryId, to: TerritoryId): boolean {
    const src = this.sourceId();

    return src === from || src === to;
  }
}
