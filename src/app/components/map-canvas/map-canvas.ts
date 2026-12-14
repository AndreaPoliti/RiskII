import { Component, ElementRef, computed, input, output, signal, viewChild } from '@angular/core';
import { MessageKey } from '@app/i18n/translate';
import { TranslatePipe } from '@app/i18n/translate.pipe';
import { buildMapGraph } from '@engine/map/map-graph.helper';
import { TerritoryId } from '@engine/map/map.models';
import { PlayerViewState } from '@engine/models/game.models';
import { arrowPath } from '@app/map-art/arrow-path';
import { MapView, paintMap } from '@app/map-art/map-view-paint';
import {
  MapPoint,
  MAX_ZOOM,
  panBy,
  ViewBox,
  toMapPoint,
  zoomAt,
  zoomLevel,
} from '@app/map-art/map-zoom';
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

/** The whole map: the window zoom and pan start from and return to. */
const FULL_VIEW: ViewBox = { x: 0, y: 0, width: MAP_VIEWBOX.width, height: MAP_VIEWBOX.height };

/** Zoom factor of one +/- button press, and of one wheel notch. */
const BUTTON_STEP = 1.5;
const WHEEL_STEP = 1.2;

/** Pixels a single pointer must travel before a press becomes a pan instead of a tap. */
const DRAG_THRESHOLD = 6;

const distance = (a: MapPoint, b: MapPoint) => Math.hypot(a.x - b.x, a.y - b.y);
const midpoint = (a: MapPoint, b: MapPoint): MapPoint => ({
  x: (a.x + b.x) / 2,
  y: (a.y + b.y) / 2,
});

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

  private readonly svg = viewChild.required<ElementRef<SVGSVGElement>>('mapSvg');

  /** Window on the map: pinch, drag, wheel and the zoom buttons move it. */
  readonly zoom = signal<ViewBox>(FULL_VIEW);
  readonly viewBox = computed(() => {
    const { x, y, width, height } = this.zoom();

    return `${x} ${y} ${width} ${height}`;
  });
  readonly isZoomed = computed(() => zoomLevel(this.zoom(), FULL_VIEW) > 1.001);
  readonly isMaxZoom = computed(() => zoomLevel(this.zoom(), FULL_VIEW) >= MAX_ZOOM - 0.001);

  /** Screen positions of the pointers down on the map, by pointer id. */
  private readonly pointers = new Map<number, MapPoint>();
  private pressOrigin: MapPoint | null = null;
  private isDragging = false;
  /** Set when a drag ends, so the click that follows does not pick a territory. */
  private swallowClick = false;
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

  /** Curved arrow from the selected source to the target; two halves across the Pacific. */
  readonly arrow = computed(() => {
    const from = this.sourceId();
    const to = this.targetId();

    if (!from || !to) {
      return [];
    }

    return arrowPath(
      TERRITORY_GEOMETRY[from].anchor,
      TERRITORY_GEOMETRY[to].anchor,
      MAP_VIEWBOX.width,
    );
  });

  /** Owner of the capital on this territory: revealed capitals, or the viewer's pending one. */
  capitalOwner(territoryId: TerritoryId): string | null {
    const s = this.state();
    const all = { ...(s.capitals ?? {}), ...(s.pendingCapitals ?? {}) };

    return Object.keys(all).find((playerId) => all[playerId] === territoryId) ?? null;
  }

  /** A tap on a territory; the click that ends a pan or pinch is not one. */
  select(territoryId: TerritoryId): void {
    if (this.swallowClick) {
      this.swallowClick = false;

      return;
    }

    this.territorySelect.emit(territoryId);
  }

  zoomIn(): void {
    this.zoomAtCenter(BUTTON_STEP);
  }

  zoomOut(): void {
    this.zoomAtCenter(1 / BUTTON_STEP);
  }

  resetZoom(): void {
    this.zoom.set(FULL_VIEW);
  }

  onWheel(event: WheelEvent): void {
    const rect = this.screenRect();

    if (!rect || event.deltaY === 0) {
      return;
    }

    event.preventDefault();
    const factor = event.deltaY < 0 ? WHEEL_STEP : 1 / WHEEL_STEP;
    this.zoom.update((view) =>
      zoomAt(view, factor, toMapPoint(view, rect, event.clientX, event.clientY), FULL_VIEW),
    );
  }

  onPointerDown(event: PointerEvent): void {
    this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (this.pointers.size === 1) {
      this.pressOrigin = { x: event.clientX, y: event.clientY };
      this.isDragging = false;
      this.swallowClick = false;
    }
  }

  onPointerMove(event: PointerEvent): void {
    const previous = this.pointers.get(event.pointerId);
    const rect = this.screenRect();

    if (!previous || !rect) {
      return;
    }

    const next = { x: event.clientX, y: event.clientY };

    if (this.pointers.size >= 2) {
      const before = [...this.pointers.values()];
      this.pointers.set(event.pointerId, next);
      this.pinch(before, [...this.pointers.values()], rect);
      this.isDragging = true;

      return;
    }

    if (!this.isDragging && distance(this.pressOrigin ?? previous, next) < DRAG_THRESHOLD) {
      return;
    }

    this.isDragging = true;
    this.pointers.set(event.pointerId, next);
    this.zoom.update((view) => {
      const scale = view.width / rect.width;

      return panBy(view, (previous.x - next.x) * scale, (previous.y - next.y) * scale, FULL_VIEW);
    });
  }

  onPointerUp(event: PointerEvent): void {
    if (!this.pointers.delete(event.pointerId)) {
      return;
    }

    if (this.isDragging) {
      this.swallowClick = true;
    }

    if (this.pointers.size === 0) {
      this.isDragging = false;
      this.pressOrigin = null;
    }
  }

  /** Zooms by the change of distance between two fingers and pans by the move of their middle. */
  private pinch(before: MapPoint[], after: MapPoint[], rect: DOMRect): void {
    const startGap = distance(before[0], before[1]);

    if (startGap === 0) {
      return;
    }

    const factor = distance(after[0], after[1]) / startGap;
    const from = midpoint(before[0], before[1]);
    const to = midpoint(after[0], after[1]);

    this.zoom.update((view) => {
      const zoomed = zoomAt(view, factor, toMapPoint(view, rect, from.x, from.y), FULL_VIEW);
      const scale = zoomed.width / rect.width;

      return panBy(zoomed, (from.x - to.x) * scale, (from.y - to.y) * scale, FULL_VIEW);
    });
  }

  private zoomAtCenter(factor: number): void {
    this.zoom.update((view) =>
      zoomAt(view, factor, { x: view.x + view.width / 2, y: view.y + view.height / 2 }, FULL_VIEW),
    );
  }

  /** The drawn map's box on screen; null before layout, when it has no size. */
  private screenRect(): DOMRect | null {
    const rect = this.svg().nativeElement.getBoundingClientRect();

    return rect.width > 0 && rect.height > 0 ? rect : null;
  }

  isRouteHighlighted(from: TerritoryId, to: TerritoryId): boolean {
    const src = this.sourceId();

    return src === from || src === to;
  }
}
