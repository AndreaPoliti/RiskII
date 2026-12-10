import { CardSymbol, TerritoryCard } from '@engine/models/game.models';
import { findValidCardSetInHand, getCardTradeBonus, isValidCardSet } from './cards.helper';

function hand(...symbols: CardSymbol[]): [TerritoryCard, TerritoryCard, TerritoryCard] {
  const cards = symbols.map((symbol, i) => ({ id: `c${i}`, territoryId: null, symbol }));
  return [cards[0], cards[1], cards[2]];
}

describe('getCardTradeBonus', () => {
  it('ASCENDING grows with the trade count, whatever the symbols', () => {
    const set = hand('INFANTRY', 'INFANTRY', 'INFANTRY');
    expect([0, 1, 2, 3, 4, 5, 6, 7].map((n) => getCardTradeBonus('ASCENDING', n, set))).toEqual([
      4, 6, 8, 10, 12, 15, 20, 25,
    ]);
  });

  it('FIXED_SET pays the original table, whatever the trade count', () => {
    expect(getCardTradeBonus('FIXED_SET', 9, hand('ARTILLERY', 'ARTILLERY', 'ARTILLERY'))).toBe(4);
    expect(getCardTradeBonus('FIXED_SET', 0, hand('INFANTRY', 'INFANTRY', 'INFANTRY'))).toBe(6);
    expect(getCardTradeBonus('FIXED_SET', 0, hand('CAVALRY', 'CAVALRY', 'CAVALRY'))).toBe(8);
    expect(getCardTradeBonus('FIXED_SET', 0, hand('INFANTRY', 'CAVALRY', 'ARTILLERY'))).toBe(10);
    expect(getCardTradeBonus('FIXED_SET', 0, hand('INFANTRY', 'INFANTRY', 'WILD'))).toBe(12);
  });
});

describe('isValidCardSet', () => {
  it('accepts three equal or three different symbols in both modes', () => {
    for (const mode of ['ASCENDING', 'FIXED_SET'] as const) {
      expect(isValidCardSet(hand('CAVALRY', 'CAVALRY', 'CAVALRY'), mode)).toBe(true);
      expect(isValidCardSet(hand('INFANTRY', 'CAVALRY', 'ARTILLERY'), mode)).toBe(true);
      expect(isValidCardSet(hand('INFANTRY', 'INFANTRY', 'CAVALRY'), mode)).toBe(false);
    }
  });

  it('accepts a joker with two equal cards in both modes', () => {
    expect(isValidCardSet(hand('WILD', 'ARTILLERY', 'ARTILLERY'), 'ASCENDING')).toBe(true);
    expect(isValidCardSet(hand('WILD', 'ARTILLERY', 'ARTILLERY'), 'FIXED_SET')).toBe(true);
  });

  it('refuses a joker with two different cards in FIXED_SET only', () => {
    expect(isValidCardSet(hand('WILD', 'INFANTRY', 'CAVALRY'), 'ASCENDING')).toBe(true);
    expect(isValidCardSet(hand('WILD', 'INFANTRY', 'CAVALRY'), 'FIXED_SET')).toBe(false);
  });

  it('refuses two jokers in FIXED_SET only', () => {
    expect(isValidCardSet(hand('WILD', 'WILD', 'CAVALRY'), 'ASCENDING')).toBe(true);
    expect(isValidCardSet(hand('WILD', 'WILD', 'CAVALRY'), 'FIXED_SET')).toBe(false);
  });
});

describe('findValidCardSetInHand', () => {
  it('skips a joker with two different cards in FIXED_SET', () => {
    const cards = hand('WILD', 'INFANTRY', 'CAVALRY');
    expect(findValidCardSetInHand(cards, 'ASCENDING')).not.toBeNull();
    expect(findValidCardSetInHand(cards, 'FIXED_SET')).toBeNull();
  });
});
