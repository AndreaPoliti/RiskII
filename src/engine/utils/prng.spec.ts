import { SeededRng } from './prng';

function sequence(seed: number, length: number): number[] {
  const rng = new SeededRng(seed);
  return Array.from({ length }, () => rng.rollDie(6));
}

describe('SeededRng', () => {
  it('produces the same sequence for the same seed', () => {
    for (const seed of [0, 1, 42, 123456789, -7]) {
      expect(sequence(seed, 50)).toEqual(sequence(seed, 50));
    }
  });

  it('produces different sequences for different seeds', () => {
    expect(sequence(1, 50)).not.toEqual(sequence(2, 50));
  });

  it('resumes the same sequence from a saved state', () => {
    const rng = new SeededRng(99);
    rng.rollDie(6);
    rng.rollDie(6);
    const resumed = new SeededRng(rng.state);
    expect(Array.from({ length: 10 }, () => resumed.nextFloat())).toEqual(
      Array.from({ length: 10 }, () => rng.nextFloat()),
    );
  });

  it('keeps dice rolls in range', () => {
    const rolls = sequence(7, 1000);
    expect(Math.min(...rolls)).toBe(1);
    expect(Math.max(...rolls)).toBe(6);
  });

  it('shuffles deterministically without losing items', () => {
    const items = Array.from({ length: 20 }, (_, i) => i);
    const a = new SeededRng(5).shuffle(items);
    const b = new SeededRng(5).shuffle(items);
    expect(a).toEqual(b);
    expect([...a].sort((x, y) => x - y)).toEqual(items);
  });
});
