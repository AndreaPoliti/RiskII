import { CardSymbol, TerritoryCard } from '@engine/models/game.models';
import { getCardTradeBonus } from './cards.helper';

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

  it('FIXED_SET values the combination, whatever the trade count', () => {
    expect(getCardTradeBonus('FIXED_SET', 9, hand('INFANTRY', 'INFANTRY', 'INFANTRY'))).toBe(4);
    expect(getCardTradeBonus('FIXED_SET', 0, hand('CAVALRY', 'CAVALRY', 'CAVALRY'))).toBe(6);
    expect(getCardTradeBonus('FIXED_SET', 0, hand('ARTILLERY', 'ARTILLERY', 'ARTILLERY'))).toBe(8);
    expect(getCardTradeBonus('FIXED_SET', 0, hand('INFANTRY', 'CAVALRY', 'ARTILLERY'))).toBe(10);
    expect(getCardTradeBonus('FIXED_SET', 0, hand('INFANTRY', 'INFANTRY', 'WILD'))).toBe(10);
  });
});
