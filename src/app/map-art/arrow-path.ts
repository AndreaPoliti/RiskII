/** A point in map viewBox units. */
export interface MapPoint {
  readonly x: number;
  readonly y: number;
}

/** One drawn piece of an arrow; only the piece that reaches the target carries the head. */
export interface ArrowPart {
  readonly d: string;
  readonly head: boolean;
}

/** How far the arc bows from the straight line, as a share of its length. */
const BOW = 0.22;

const round = (n: number) => Math.round(n * 10) / 10;

/** A quadratic arc from a to b that bows north (towards smaller y). */
function arc(a: MapPoint, b: MapPoint): string {
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = Math.hypot(dx, dy) || 1;
  // Unit normal; flipped so the bow always points north.
  let nx = -dy / length;
  let ny = dx / length;

  if (ny > 0) {
    nx = -nx;
    ny = -ny;
  }

  const cx = mx + nx * length * BOW;
  const cy = my + ny * length * BOW;

  return `M${round(a.x)} ${round(a.y)} Q${round(cx)} ${round(cy)} ${round(b.x)} ${round(b.y)}`;
}

/**
 * The curved arrow from source to target. A pair more than half the map apart crosses the
 * Pacific: it is drawn twice, shifted by the map width, so each half leaves through one edge.
 */
export function arrowPath(from: MapPoint, to: MapPoint, mapWidth: number): ArrowPart[] {
  if (Math.abs(from.x - to.x) <= mapWidth / 2) {
    return [{ d: arc(from, to), head: true }];
  }

  const shift = from.x < to.x ? -mapWidth : mapWidth;

  return [
    { d: arc(from, { x: to.x + shift, y: to.y }), head: false },
    { d: arc({ x: from.x - shift, y: from.y }, to), head: true },
  ];
}
