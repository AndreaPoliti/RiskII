/** Projected drawing data of one territory, in MAP_VIEWBOX units. */
export interface TerritoryGeometry {
  /** SVG path data of every polygon of the territory. */
  readonly d: string;
  /** Visual center of the largest polygon: army badge and label position. */
  readonly anchor: { readonly x: number; readonly y: number };
  /** Bounding box of the kept polygons, used as card silhouette viewBox. */
  readonly bbox: {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
  };
}
