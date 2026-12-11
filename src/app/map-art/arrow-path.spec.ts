import { arrowPath } from './arrow-path';

const WIDTH = 1200;

/** Numbers of an SVG path, in order. */
const numbers = (d: string) => d.match(/-?\d+(\.\d+)?/g)!.map(Number);

describe('arrowPath', () => {
  it('draws one curved segment from source to target, with the head', () => {
    const parts = arrowPath({ x: 100, y: 200 }, { x: 300, y: 200 }, WIDTH);
    expect(parts).toHaveLength(1);
    expect(parts[0].head).toBe(true);
    expect(parts[0].d).toMatch(/^M[\d.\s-]+Q/);
    const [x1, y1, cx, cy, x2, y2] = numbers(parts[0].d);
    expect([x1, y1]).toEqual([100, 200]);
    expect([x2, y2]).toEqual([300, 200]);
    expect(cx).toBe(200);
    expect(cy).toBeLessThan(200); // the arc bows north
  });

  it('splits a Pacific pair into two halves across the map edges', () => {
    const alaska = { x: 120, y: 120 };
    const kamchatka = { x: 1100, y: 130 };
    const parts = arrowPath(alaska, kamchatka, WIDTH);
    expect(parts).toHaveLength(2);

    const [fromHalf, toHalf] = parts;
    expect(fromHalf.head).toBe(false);
    expect(numbers(fromHalf.d).slice(0, 2)).toEqual([120, 120]);
    expect(numbers(fromHalf.d).slice(-2)).toEqual([1100 - WIDTH, 130]);

    expect(toHalf.head).toBe(true);
    expect(numbers(toHalf.d).slice(0, 2)).toEqual([120 + WIDTH, 120]);
    expect(numbers(toHalf.d).slice(-2)).toEqual([1100, 130]);
  });
});
