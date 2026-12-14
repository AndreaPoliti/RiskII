import { MAX_ZOOM, ViewBox, panBy, toMapPoint, zoomAt, zoomLevel } from './map-zoom';

const FULL: ViewBox = { x: 0, y: 0, width: 1200, height: 600 };

describe('map zoom', () => {
  it('zooms in around the focus point, which stays put on screen', () => {
    const view = zoomAt(FULL, 2, { x: 300, y: 150 }, FULL);
    expect(view).toEqual({ x: 150, y: 75, width: 600, height: 300 });
    expect(zoomLevel(view, FULL)).toBe(2);
  });

  it('never zooms out past the whole map', () => {
    const view = zoomAt(FULL, 0.5, { x: 600, y: 300 }, FULL);
    expect(view).toEqual(FULL);
  });

  it(`never zooms in past ${MAX_ZOOM}x`, () => {
    const view = zoomAt(FULL, 100, { x: 600, y: 300 }, FULL);
    expect(zoomLevel(view, FULL)).toBe(MAX_ZOOM);
    expect(view.height).toBe(FULL.height / MAX_ZOOM);
  });

  it('keeps the zoomed window inside the map near the edges', () => {
    const corner: ViewBox = { x: 600, y: 300, width: 600, height: 300 };
    const view = zoomAt(corner, 0.75, { x: 600, y: 300 }, FULL);
    expect(view.width).toBe(800);
    expect(view.x + view.width).toBe(FULL.width);
    expect(view.y + view.height).toBe(FULL.height);
  });

  it('pans the window and stops at the edges', () => {
    const zoomed = zoomAt(FULL, 2, { x: 600, y: 300 }, FULL);
    expect(panBy(zoomed, 100, -50, FULL)).toEqual({ ...zoomed, x: 400, y: 100 });
    expect(panBy(zoomed, -9999, 9999, FULL)).toEqual({ ...zoomed, x: 0, y: 300 });
  });

  it('does not pan the whole map', () => {
    expect(panBy(FULL, 100, 100, FULL)).toEqual(FULL);
  });

  it('maps a screen point to map units through the current window', () => {
    const view: ViewBox = { x: 200, y: 100, width: 600, height: 300 };
    const rect = { left: 10, top: 20, width: 300, height: 150 };
    expect(toMapPoint(view, rect, 160, 95)).toEqual({ x: 500, y: 250 });
  });
});
