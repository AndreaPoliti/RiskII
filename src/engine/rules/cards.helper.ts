// src/engine/rules/cards.helper.ts
import { MapGraph } from '@engine/map/map.models';
import { CardSymbol, CardTradeMode, TerritoryCard } from '@engine/models/game.models';
import { SeededRng } from '@engine/utils/prng';

const SYMBOLS: CardSymbol[] = ['INFANTRY', 'CAVALRY', 'ARTILLERY'];

/**
 * Crea e mescola il mazzo di carte (1 per ogni territorio della mappa + 2 Jolly).
 */
export function createShuffledDeck(graph: MapGraph, rng: SeededRng): TerritoryCard[] {
  const cards: TerritoryCard[] = graph.territoryList.map((node, index) => ({
    id: `card_${node.id}`,
    territoryId: node.id,
    symbol: SYMBOLS[index % SYMBOLS.length],
  }));

  cards.push(
    { id: 'card_wild_1', territoryId: null, symbol: 'WILD' },
    { id: 'card_wild_2', territoryId: null, symbol: 'WILD' },
  );

  return rng.shuffle(cards);
}

/**
 * Whether 3 cards form a valid set in the given mode (SPEC 4.1, cardTradeMode).
 * Both modes: three equal symbols, or three different symbols.
 * ASCENDING: any set with at least one joker.
 * FIXED_SET: one joker with two equal symbols only (original rules).
 */
export function isValidCardSet(
  cards: [TerritoryCard, TerritoryCard, TerritoryCard],
  mode: CardTradeMode,
): boolean {
  const others = cards.filter((c) => c.symbol !== 'WILD');
  const wildCount = cards.length - others.length;
  const uniqueSymbols = new Set(others.map((c) => c.symbol));

  if (wildCount === 0) {
    return uniqueSymbols.size === 1 || uniqueSymbols.size === 3;
  }

  if (mode === 'ASCENDING') {
    return true;
  }

  return wildCount === 1 && uniqueSymbols.size === 1;
}

/**
 * The first valid set in a hand for the given mode, or null.
 */
export function findValidCardSetInHand(
  hand: TerritoryCard[],
  mode: CardTradeMode,
): [TerritoryCard, TerritoryCard, TerritoryCard] | null {
  if (hand.length < 3) return null;

  for (let i = 0; i < hand.length - 2; i++) {
    for (let j = i + 1; j < hand.length - 1; j++) {
      for (let k = j + 1; k < hand.length; k++) {
        const candidate: [TerritoryCard, TerritoryCard, TerritoryCard] = [
          hand[i],
          hand[j],
          hand[k],
        ];
        if (isValidCardSet(candidate, mode)) {
          return candidate;
        }
      }
    }
  }
  return null;
}

const ASCENDING_SCALE = [4, 6, 8, 10, 12, 15];
const FIXED_SET_VALUES: Record<Exclude<CardSymbol, 'WILD'>, number> = {
  ARTILLERY: 4,
  INFANTRY: 6,
  CAVALRY: 8,
};
const FIXED_SET_MIXED = 10;
const FIXED_SET_WILD = 12;

/**
 * Armies a valid set is worth (SPEC 4.1, cardTradeMode).
 * ASCENDING: by trade number across the match (0 = first), 4, 6, 8, 10, 12, 15, then +5 each.
 * FIXED_SET: three artillery 4, three infantry 6, three cavalry 8, one of each 10,
 * one joker with two equal cards 12.
 */
export function getCardTradeBonus(
  mode: CardTradeMode,
  tradesCount: number,
  cards: readonly TerritoryCard[],
): number {
  if (mode === 'FIXED_SET') {
    if (cards.some((c) => c.symbol === 'WILD')) {
      return FIXED_SET_WILD;
    }

    const symbols = new Set(cards.map((c) => c.symbol));
    const [only] = [...symbols];

    return symbols.size === 1 && only !== 'WILD' ? FIXED_SET_VALUES[only] : FIXED_SET_MIXED;
  }

  if (tradesCount < ASCENDING_SCALE.length) {
    return ASCENDING_SCALE[tradesCount];
  }

  return 15 + (tradesCount - ASCENDING_SCALE.length + 1) * 5;
}
