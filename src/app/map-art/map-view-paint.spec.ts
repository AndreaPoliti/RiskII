import { buildMapGraph } from '@engine/map/map-graph.helper';
import { TerritoryId } from '@engine/map/map.models';
import { DEFAULT_GAME_SETTINGS, PlayerViewState } from '@engine/models/game.models';
import { RiskEngine } from '@engine/risk-engine';
import { paintMap } from './map-view-paint';

const graph = buildMapGraph('CLASSIC_42');

/** A CLASSIC_42 view for p1, with every territory set by the patch (default: p2 with 1 army). */
function stateWith(
  owners: Partial<Record<TerritoryId, [string | null, number]>>,
  cards: (TerritoryId | null)[] = [],
): PlayerViewState {
  const state = RiskEngine.createNewGame({
    mapVariant: 'CLASSIC_42',
    players: [
      { id: 'p1', name: 'Uno', color: '#ef4444', isAi: false },
      { id: 'p2', name: 'Due', color: '#3b82f6', isAi: false },
    ],
    seed: 5,
    settings: DEFAULT_GAME_SETTINGS,
  }).getPlayerView('p1');

  for (const t of graph.territoryList) {
    const [ownerId, armies] = owners[t.id] ?? ['p2', 1];
    state.territories[t.id] = { id: t.id, ownerId, armies };
  }

  state.players[0].cards = cards.map((territoryId, i) => ({
    id: `c${i}`,
    territoryId,
    symbol: territoryId ? 'INFANTRY' : 'WILD',
  }));

  return state;
}

describe('paintMap', () => {
  it('leaves POLITICAL and CONTINENTS to plain CSS', () => {
    const state = stateWith({});
    for (const view of ['POLITICAL', 'CONTINENTS'] as const) {
      const paint = paintMap(view, state, graph, 'p1');
      expect(Object.values(paint).every((p) => p.level === null && !p.highlight)).toBe(true);
    }
  });

  it('BORDER_THREAT rates own border territories by own over adjacent enemy armies', () => {
    // brazil touches venezuela, peru, argentina, north_africa
    const state = stateWith({
      brazil: ['p1', 10],
      venezuela: ['p1', 2],
      peru: ['p2', 1],
      argentina: ['p2', 1],
      north_africa: ['p2', 2],
      central_america: ['p2', 20],
    });
    const paint = paintMap('BORDER_THREAT', state, graph, 'p1');

    expect(paint.brazil.level).toBe(0); // 10 vs 4: safe
    expect(paint.venezuela.level).toBe(5); // 2 vs 21: in danger
    expect(paint.peru.level).toBeNull(); // enemy territory
  });

  it('BORDER_THREAT leaves own inland territories and unowned ones unrated', () => {
    const state = stateWith({
      western_australia: ['p1', 3],
      eastern_australia: ['p1', 3],
      new_guinea: ['p1', 3],
      indonesia: ['p1', 3],
      siam: [null, 0],
    });
    const paint = paintMap('BORDER_THREAT', state, graph, 'p1');

    expect(paint.western_australia.level).toBeNull();
    expect(paint.indonesia.level).toBeNull(); // only neighbor outside is unowned siam
    expect(paint.siam.level).toBeNull();
  });

  it('BORDER_THREAT rates nothing without a viewer', () => {
    const paint = paintMap('BORDER_THREAT', stateWith({ brazil: ['p1', 1] }), graph, null);
    expect(Object.values(paint).every((p) => p.level === null)).toBe(true);
  });

  it('TROOP_STRENGTH scales armies against the largest stack, for every owner', () => {
    const state = stateWith({ brazil: ['p1', 20], peru: ['p2', 10], siam: [null, 0] });
    const paint = paintMap('TROOP_STRENGTH', state, graph, 'p1');

    expect(paint.brazil.level).toBe(5);
    expect(paint.peru.level).toBe(3);
    expect(paint.egypt.level).toBe(1);
    expect(paint.siam.level).toBeNull();
  });

  it('CARDS_HELD highlights the hand and marks the territories the viewer owns', () => {
    const state = stateWith({ brazil: ['p1', 3] }, ['brazil', 'peru', null]);
    const paint = paintMap('CARDS_HELD', state, graph, 'p1');

    expect(paint.brazil).toEqual({ level: 1, highlight: true });
    expect(paint.peru).toEqual({ level: 0, highlight: true });
    expect(paint.egypt).toEqual({ level: null, highlight: false });
  });

  it('CARDS_HELD highlights nothing for an empty hand or a spectator', () => {
    expect(
      Object.values(paintMap('CARDS_HELD', stateWith({}), graph, 'p1')).some((p) => p.highlight),
    ).toBe(false);
    expect(
      Object.values(paintMap('CARDS_HELD', stateWith({}, ['brazil']), graph, null)).some(
        (p) => p.highlight,
      ),
    ).toBe(false);
  });
});
