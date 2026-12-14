/**
 * Zoom and pan of the map as pure viewBox math: the window keeps the map's aspect ratio,
 * stays inside the map and never zooms out past it.
 */

/** A window on the map, in map units. */
export interface ViewBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface MapPoint {
  readonly x: number;
  readonly y: number;
}

/** Screen box of the drawn map, as getBoundingClientRect gives it. */
export interface ScreenRect {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/** Deepest zoom: one sixth of the map's width on screen. */
export const MAX_ZOOM = 6;

/** How many times the window is narrower than the whole map. */
export function zoomLevel(view: ViewBox, full: ViewBox): number {
  return full.width / view.width;
}

/** Fits a window inside the map: width between full/MAX_ZOOM and full, origin inside the edges. */
function clampView(view: ViewBox, full: ViewBox): ViewBox {
  const width = Math.min(full.width, Math.max(full.width / MAX_ZOOM, view.width));
  const height = (width * full.height) / full.width;
  const x = Math.min(full.x + full.width - width, Math.max(full.x, view.x));
  const y = Math.min(full.y + full.height - height, Math.max(full.y, view.y));

  return { x, y, width, height };
}

/** Zooms by a factor (above 1 zooms in) keeping the focus point at the same place on screen. */
export function zoomAt(view: ViewBox, factor: number, focus: MapPoint, full: ViewBox): ViewBox {
  const target = clampView({ ...view, width: view.width / factor }, full);
  const applied = view.width / target.width;

  return clampView(
    {
      x: focus.x - (focus.x - view.x) / applied,
      y: focus.y - (focus.y - view.y) / applied,
      width: target.width,
      height: target.height,
    },
    full,
  );
}

/** Moves the window by a distance in map units, stopping at the edges. */
export function panBy(view: ViewBox, dx: number, dy: number, full: ViewBox): ViewBox {
  return clampView({ ...view, x: view.x + dx, y: view.y + dy }, full);
}

/** The map point under a screen point, through the current window. */
export function toMapPoint(
  view: ViewBox,
  rect: ScreenRect,
  clientX: number,
  clientY: number,
): MapPoint {
  return {
    x: view.x + ((clientX - rect.left) / rect.width) * view.width,
    y: view.y + ((clientY - rect.top) / rect.height) * view.height,
  };
}
