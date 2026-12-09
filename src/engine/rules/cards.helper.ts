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
 * Verifica se 3 carte formano un Tris valido in Risk II:
 * - 3 simboli identici
 * - 3 simboli tutti diversi
 * - Qualsiasi combinazione contenente almeno 1 carta WILD (Jolly)
 */
export function isValidCardSet(cards: [TerritoryCard, TerritoryCard, TerritoryCard]): boolean {
  const wildCount = cards.filter((c) => c.symbol === 'WILD').length;
  if (wildCount >= 1) return true;

  const uniqueSymbols = new Set(cards.map((c) => c.symbol));
  return uniqueSymbols.size === 1 || uniqueSymbols.size === 3;
}

/**
 * Cerca automaticamente nella mano di un giocatore il primo Tris valido disponibile.
 */
export function findValidCardSetInHand(
  hand: TerritoryCard[],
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
        if (isValidCardSet(candidate)) {
          return candidate;
        }
      }
    }
  }
  return null;
}

const ASCENDING_SCALE = [4, 6, 8, 10, 12, 15];
const FIXED_SET_VALUES: Record<Exclude<CardSymbol, 'WILD'>, number> = {
  INFANTRY: 4,
  CAVALRY: 6,
  ARTILLERY: 8,
};
const FIXED_SET_MIXED = 10;

/**
 * Armies a valid set is worth (SPEC 4.1, cardTradeMode).
 * ASCENDING: by trade number across the match (0 = first), 4, 6, 8, 10, 12, 15, then +5 each.
 * FIXED_SET: three infantry 4, three cavalry 6, three artillery 8, one of each or any wild 10.
 */
export function getCardTradeBonus(
  mode: CardTradeMode,
  tradesCount: number,
  cards: readonly TerritoryCard[],
): number {
  if (mode === 'FIXED_SET') {
    const symbols = new Set(cards.map((c) => c.symbol));
    const [only] = [...symbols];

    return symbols.size === 1 && only !== 'WILD' ? FIXED_SET_VALUES[only] : FIXED_SET_MIXED;
  }

  if (tradesCount < ASCENDING_SCALE.length) {
    return ASCENDING_SCALE[tradesCount];
  }

  return 15 + (tradesCount - ASCENDING_SCALE.length + 1) * 5;
}
