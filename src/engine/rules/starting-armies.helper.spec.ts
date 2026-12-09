import { getStartingArmies } from './starting-armies.helper';

describe('getStartingArmies (SPEC 4.2)', () => {
  it.each([
    [2, 40, 45],
    [3, 35, 40],
    [4, 30, 35],
    [5, 25, 30],
    [6, 20, 25],
    [7, 20, 22],
    [8, 15, 20],
  ])('gives %i players %i armies on 42 and %i on 48 territories', (players, on42, on48) => {
    expect(getStartingArmies(players, 'CLASSIC_42')).toBe(on42);
    expect(getStartingArmies(players, 'RISK_II_48')).toBe(on48);
  });

  it('rejects player counts outside 2..8', () => {
    expect(() => getStartingArmies(1, 'CLASSIC_42')).toThrow();
    expect(() => getStartingArmies(9, 'RISK_II_48')).toThrow();
  });
});
