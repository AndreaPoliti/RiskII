import { buildMapGraph } from './map/map-graph.helper';
import { TerritoryId } from './map/map.models';
import {
  DEFAULT_GAME_SETTINGS,
  FullGameState,
  GameSettings,
  PlayerConfig,
} from './models/game.models';
import { RiskEngine } from './risk-engine';
import { getStartingArmies } from './rules/starting-armies.helper';

function players(count: number): PlayerConfig[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    name: `P${i + 1}`,
    color: '#ef4444',
    isAi: false,
  }));
}

function newGame(settings: Partial<GameSettings>, count = 2, seed = 4): RiskEngine {
  return RiskEngine.createNewGame({
    mapVariant: 'CLASSIC_42',
    players: players(count),
    seed,
    settings: { ...DEFAULT_GAME_SETTINGS, ...settings },
  });
}

function armiesOf(state: FullGameState, playerId: string): number {
  return Object.values(state.territories)
    .filter((t) => t.ownerId === playerId)
    .reduce((sum, t) => sum + t.armies, 0);
}

function ownedBy(state: FullGameState, playerId: string): TerritoryId[] {
  return Object.values(state.territories)
    .filter((t) => t.ownerId === playerId)
    .map((t) => t.id);
}

function activeId(engine: RiskEngine): string {
  const s = engine.getFullState();
  return s.players[s.activePlayerIndex].id;
}

describe('GameSettings defaults', () => {
  it('uses the default settings when none are given', () => {
    const state = RiskEngine.createNewGame({
      mapVariant: 'CLASSIC_42',
      players: players(2),
      seed: 1,
    }).getFullState();
    expect(state.settings).toEqual(DEFAULT_GAME_SETTINGS);
    expect(state.phase).toBe('DEPLOY');
  });

  it('loads an older save without settings with the defaults', () => {
    const state = newGame({}).getFullState() as Partial<FullGameState>;
    delete state.settings;
    delete state.auction;
    delete state.capitals;
    delete state.pendingCapitals;
    delete state.missions;

    const loaded = new RiskEngine(state as FullGameState).getFullState();
    expect(loaded.settings).toEqual(DEFAULT_GAME_SETTINGS);
    expect(loaded.auction).toBeNull();
    expect(loaded.capitals).toEqual({});
    expect(loaded.missions).toEqual({});
  });

  it('loads a save without deployCap with the friendly-neighbors cap', () => {
    const state = newGame({}).getFullState();
    const { deployCap: _dropped, ...olderSettings } = state.settings;
    const older = { ...state, settings: olderSettings as GameSettings };

    const loaded = new RiskEngine(older).getFullState();
    expect(loaded.settings.deployCap).toBe('FRIENDLY_NEIGHBORS');
  });
});

describe('players and starting armies', () => {
  it.each([2, 5, 8])('gives each of %i players the SPEC starting armies', (count) => {
    const state = newGame({}, count).getFullState();
    for (const p of state.players) {
      expect(armiesOf(state, p.id)).toBe(getStartingArmies(count, 'CLASSIC_42'));
    }
  });

  it('refuses more than 8 players', () => {
    expect(() => newGame({}, 9)).toThrow();
  });
});

describe('cardTradeMode FIXED_SET', () => {
  it('pays the value of the combination', () => {
    const state = newGame({ cardTradeMode: 'FIXED_SET' }).getFullState();
    state.cardTradesCount = 5;
    state.players[0].reinforcementsAvailable = 0;
    state.players[0].cards = ['a', 'b', 'c'].map((id) => ({
      id,
      territoryId: null,
      symbol: 'CAVALRY' as const,
    }));
    const engine = new RiskEngine(state);

    expect(
      engine.dispatch({ type: 'TRADE_CARDS', playerId: 'p1', cardIds: ['a', 'b', 'c'] }).success,
    ).toBe(true);
    expect(engine.getFullState().players[0].reinforcementsAvailable).toBe(8);
  });
});

describe('deployCap', () => {
  it('lets the whole pool go on one territory with NONE', () => {
    const engine = newGame({ deployCap: 'NONE' });
    const state = engine.getFullState();
    const [target] = ownedBy(state, 'p1');
    const pool = state.players[0].reinforcementsAvailable;
    const before = state.territories[target].armies;

    const res = engine.dispatch({
      type: 'DEPLOY_ARMIES',
      playerId: 'p1',
      territoryId: target,
      armies: pool,
    });

    expect(res.success).toBe(true);
    expect(res.state.territories[target].armies).toBe(before + pool);
    expect(res.state.phase).toBe('ATTACK');
  });

  it('caps one territory at 1 + friendly neighbors with FRIENDLY_NEIGHBORS', () => {
    const engine = newGame({ deployCap: 'FRIENDLY_NEIGHBORS' });
    const state = engine.getFullState();
    const [target] = ownedBy(state, 'p1');
    const pool = state.players[0].reinforcementsAvailable;
    const before = state.territories[target].armies;
    const friendly = buildMapGraph('CLASSIC_42').territories[target].neighbors.filter(
      (id) => state.territories[id].ownerId === 'p1',
    ).length;

    const res = engine.dispatch({
      type: 'DEPLOY_ARMIES',
      playerId: 'p1',
      territoryId: target,
      armies: pool,
    });

    expect(res.state.territories[target].armies - before).toBe(Math.min(pool, 1 + friendly));
  });
});

describe('immediate domination victory (D15)', () => {
  it('ends DOMINATION_80 right after the conquest that reaches the threshold', () => {
    const graph = buildMapGraph('CLASSIC_42');
    const state = newGame({ victoryCondition: 'DOMINATION_80' }).getFullState();
    const all = graph.territoryList.map((t) => t.id);
    const p1Owned = new Set(all.slice(0, 33));
    for (const id of all) {
      state.territories[id] = { id, ownerId: p1Owned.has(id) ? 'p1' : 'p2', armies: 1 };
    }
    const from = all.find(
      (id) => p1Owned.has(id) && graph.territories[id].neighbors.some((n) => !p1Owned.has(n)),
    )!;
    const to = graph.territories[from].neighbors.find((n) => !p1Owned.has(n))!;
    state.territories[from].armies = 60;
    state.activePlayerIndex = 0;
    state.phase = 'ATTACK';
    const engine = new RiskEngine(state);

    const res = engine.dispatch({ type: 'ATTACK', playerId: 'p1', fromId: from, toId: to, mode: 'BLITZ' });

    expect(res.state.territories[to].ownerId).toBe('p1');
    expect(res.state.phase).toBe('GAME_OVER');
    expect(res.state.winnerId).toBe('p1');
    expect(res.state.pendingOccupation).toBeNull();
  });
});

describe('domination victory', () => {
  function fortifyingP1(owned: number): RiskEngine {
    const state = newGame({ victoryCondition: 'DOMINATION_60' }).getFullState();
    Object.values(state.territories).forEach((t, idx) => {
      t.ownerId = idx < owned ? 'p1' : 'p2';
      t.armies = 1;
    });
    state.phase = 'FORTIFY';
    return new RiskEngine(state);
  }

  it('ends the game when the player holds the threshold at the end of the turn', () => {
    const engine = fortifyingP1(25);
    engine.dispatch({ type: 'END_TURN', playerId: 'p1' });
    const state = engine.getFullState();
    expect(state.phase).toBe('GAME_OVER');
    expect(state.winnerId).toBe('p1');
  });

  it('goes on below the threshold', () => {
    const engine = fortifyingP1(24);
    engine.dispatch({ type: 'END_TURN', playerId: 'p1' });
    expect(engine.getFullState().phase).toBe('DEPLOY');
  });
});

describe('territoryAllocation GRAB', () => {
  it('lets players claim free territories in turn order', () => {
    const engine = newGame({ territoryAllocation: 'GRAB' });
    const state = engine.getFullState();
    expect(state.phase).toBe('SETUP_ALLOCATION');
    expect(Object.values(state.territories).every((t) => t.ownerId === null)).toBe(true);

    const [first, second] = Object.keys(state.territories) as TerritoryId[];
    expect(
      engine.dispatch({ type: 'CLAIM_TERRITORY', playerId: 'p2', territoryId: first }).success,
    ).toBe(false);
    expect(
      engine.dispatch({ type: 'CLAIM_TERRITORY', playerId: 'p1', territoryId: first }).success,
    ).toBe(true);
    expect(activeId(engine)).toBe('p2');
    expect(
      engine.dispatch({ type: 'CLAIM_TERRITORY', playerId: 'p2', territoryId: first }).success,
    ).toBe(false);
    expect(
      engine.dispatch({ type: 'CLAIM_TERRITORY', playerId: 'p2', territoryId: second }).success,
    ).toBe(true);
  });

  it('starts the first turn once the map is full', () => {
    const engine = newGame({ territoryAllocation: 'GRAB' });
    for (const id of Object.keys(engine.getFullState().territories) as TerritoryId[]) {
      engine.dispatch({ type: 'CLAIM_TERRITORY', playerId: activeId(engine), territoryId: id });
    }
    const state = engine.getFullState();
    expect(state.phase).toBe('DEPLOY');
    expect(state.activePlayerIndex).toBe(0);
    expect(state.turnNumber).toBe(1);
    expect(armiesOf(state, 'p1')).toBe(40);
    expect(armiesOf(state, 'p2')).toBe(40);
  });
});

describe('territoryAllocation ELECTION', () => {
  it('runs an open auction that any player may raise', () => {
    const engine = newGame({ territoryAllocation: 'ELECTION' });
    const lot = engine.getFullState().auction!.currentTerritoryId;

    expect(engine.dispatch({ type: 'PLACE_BID', playerId: 'p2', raise: 5 }).success).toBe(true);
    expect(engine.dispatch({ type: 'PLACE_BID', playerId: 'p2', raise: 5 }).success).toBe(false);
    expect(engine.dispatch({ type: 'PLACE_BID', playerId: 'p1', raise: 10 }).success).toBe(true);

    const auction = engine.getPlayerView('p2').auction!;
    expect(auction.highBid).toBe(15);
    expect(auction.highBidderId).toBe('p1');

    engine.dispatch({ type: 'CLOSE_AUCTION_LOT', playerId: 'p1' });
    const state = engine.getFullState();
    expect(state.territories[lot].ownerId).toBe('p1');
    expect(state.auction!.budgets['p1']).toBe(985);
    expect(state.auction!.currentTerritoryId).not.toBe(lot);
  });

  it('refuses a bid over the remaining budget', () => {
    const state = newGame({ territoryAllocation: 'ELECTION' }).getFullState();
    state.auction!.budgets['p1'] = 4;
    const engine = new RiskEngine(state);
    expect(engine.dispatch({ type: 'PLACE_BID', playerId: 'p1', raise: 5 }).success).toBe(false);
  });

  it('puts an unsold lot back once, then gives it to the player with fewest territories', () => {
    const engine = newGame({ territoryAllocation: 'ELECTION' });
    const lots = 42;
    const lot = engine.getFullState().auction!.currentTerritoryId;

    engine.dispatch({ type: 'PLACE_BID', playerId: 'p1', raise: 5 });
    engine.dispatch({ type: 'CLOSE_AUCTION_LOT', playerId: 'p1' });
    const unsold = engine.getFullState().auction!.currentTerritoryId;
    engine.dispatch({ type: 'CLOSE_AUCTION_LOT', playerId: 'p1' });
    expect(engine.getFullState().auction!.queue.at(-1)).toBe(unsold);
    expect(engine.getFullState().territories[unsold].ownerId).toBeNull();

    for (let i = 0; i < lots * 3; i++) {
      if (engine.getFullState().phase !== 'SETUP_ALLOCATION') break;
      engine.dispatch({ type: 'CLOSE_AUCTION_LOT', playerId: 'p1' });
    }
    const state = engine.getFullState();
    expect(state.phase).toBe('DEPLOY');
    expect(state.territories[lot].ownerId).toBe('p1');
    expect(state.territories[unsold].ownerId).not.toBeNull();
    expect(Math.abs(ownedBy(state, 'p1').length - ownedBy(state, 'p2').length)).toBeLessThanOrEqual(
      2,
    );
    expect(state.auction).toBeNull();
  });
});

describe('initialDeployment MANUAL', () => {
  it('lets each player place the whole pool, then starts the first turn', () => {
    const engine = newGame({ initialDeployment: 'MANUAL' });
    let state = engine.getFullState();
    expect(state.phase).toBe('SETUP_DEPLOYMENT');
    const pool = state.players[0].reinforcementsAvailable;
    const [p1Territory] = ownedBy(state, 'p1');

    expect(
      engine.dispatch({
        type: 'DEPLOY_ARMIES',
        playerId: 'p1',
        territoryId: p1Territory,
        armies: pool,
      }).success,
    ).toBe(true);
    state = engine.getFullState();
    expect(state.territories[p1Territory].armies).toBe(1 + pool);
    expect(activeId(engine)).toBe('p2');

    const [p2Territory] = ownedBy(state, 'p2');
    engine.dispatch({
      type: 'DEPLOY_ARMIES',
      playerId: 'p2',
      territoryId: p2Territory,
      armies: state.players[1].reinforcementsAvailable,
    });
    state = engine.getFullState();
    expect(state.phase).toBe('DEPLOY');
    expect(state.activePlayerIndex).toBe(0);
    expect(state.players[0].reinforcementsAvailable).toBeGreaterThanOrEqual(3);
  });
});

describe('victoryCondition CAPITAL', () => {
  it('collects hidden capital choices, then reveals them', () => {
    const engine = newGame({ victoryCondition: 'CAPITAL' });
    const state = engine.getFullState();
    expect(state.phase).toBe('SETUP_CAPITAL');
    const [p1Capital] = ownedBy(state, 'p1');
    const [p2Capital] = ownedBy(state, 'p2');

    expect(
      engine.dispatch({ type: 'CHOOSE_CAPITAL', playerId: 'p1', territoryId: p2Capital }).success,
    ).toBe(false);
    expect(
      engine.dispatch({ type: 'CHOOSE_CAPITAL', playerId: 'p1', territoryId: p1Capital }).success,
    ).toBe(true);
    expect(engine.getPlayerView('p2').pendingCapitals).toEqual({});
    expect(engine.getPlayerView('p1').pendingCapitals).toEqual({ p1: p1Capital });

    engine.dispatch({ type: 'CHOOSE_CAPITAL', playerId: 'p2', territoryId: p2Capital });
    const after = engine.getFullState();
    expect(after.capitals).toEqual({ p1: p1Capital, p2: p2Capital });
    expect(after.phase).toBe('DEPLOY');
  });

  it('wins by conquering the required enemy capital while holding the own one', () => {
    const state = newGame({ victoryCondition: 'CAPITAL' }, 3).getFullState();
    const ids = Object.keys(state.territories) as TerritoryId[];
    Object.values(state.territories).forEach((t) => {
      t.ownerId = 'p3';
      t.armies = 1;
    });
    state.territories['alaska'] = { id: 'alaska', ownerId: 'p1', armies: 40 };
    state.territories['kamchatka'] = { id: 'kamchatka', ownerId: 'p2', armies: 1 };
    state.territories['argentina'] = { id: 'argentina', ownerId: 'p1', armies: 1 };
    state.capitals = { p1: 'argentina', p2: 'kamchatka', p3: ids.find((id) => id === 'egypt')! };
    state.territories['egypt'].ownerId = 'p1';
    state.activePlayerIndex = 0;
    state.phase = 'ATTACK';
    const engine = new RiskEngine(state);

    engine.dispatch({
      type: 'ATTACK',
      playerId: 'p1',
      fromId: 'alaska',
      toId: 'kamchatka',
      mode: 'BLITZ',
    });

    const after = engine.getFullState();
    expect(after.territories['kamchatka'].ownerId).toBe('p1');
    expect(after.phase).toBe('GAME_OVER');
    expect(after.winnerId).toBe('p1');
  });
});

describe('victoryCondition MISSION', () => {
  it('deals one secret mission per player and shows only the own one', () => {
    const engine = newGame({ victoryCondition: 'MISSION' }, 3);
    expect(Object.keys(engine.getFullState().missions)).toEqual(['p1', 'p2', 'p3']);
    expect(Object.keys(engine.getPlayerView('p2').missions)).toEqual(['p2']);
    expect(engine.getPlayerView(null).missions).toEqual({});
  });

  it('ends the game as soon as a deploy fulfills the mission (D15)', () => {
    const state = newGame({ victoryCondition: 'MISSION' }).getFullState();
    const owned = ownedBy(state, 'p1');
    for (const id of owned) {
      state.territories[id].armies = 2;
    }
    state.territories[owned[0]].armies = 1;
    state.missions = {
      p1: { id: 'm', kind: 'TERRITORIES', count: owned.length, minArmies: 2 },
      p2: { id: 'm2', kind: 'TERRITORIES', count: 42, minArmies: 1 },
    };
    state.activePlayerIndex = 0;
    state.phase = 'DEPLOY';
    state.players[0].reinforcementsAvailable = 3;
    const engine = new RiskEngine(state);

    const res = engine.dispatch({
      type: 'DEPLOY_ARMIES',
      playerId: 'p1',
      territoryId: owned[0],
      armies: 1,
    });

    expect(res.success).toBe(true);
    expect(res.state.phase).toBe('GAME_OVER');
    expect(res.state.winnerId).toBe('p1');
  });
});

describe('setup phases', () => {
  it('refuses END_TURN while the setup runs', () => {
    const engine = newGame({ territoryAllocation: 'GRAB' });
    expect(engine.dispatch({ type: 'END_TURN', playerId: 'p1' }).success).toBe(false);
  });

  it('records who eliminated a player', () => {
    const state = newGame({}).getFullState();
    Object.values(state.territories).forEach((t) => {
      t.ownerId = 'p1';
      t.armies = 1;
    });
    state.territories['alaska'] = { id: 'alaska', ownerId: 'p1', armies: 40 };
    state.territories['kamchatka'] = { id: 'kamchatka', ownerId: 'p2', armies: 1 };
    state.phase = 'ATTACK';
    const engine = new RiskEngine(state);

    engine.dispatch({
      type: 'ATTACK',
      playerId: 'p1',
      fromId: 'alaska',
      toId: 'kamchatka',
      mode: 'BLITZ',
    });

    expect(engine.getFullState().players[1].eliminatedBy).toBe('p1');
  });
});

describe('first player (D9)', () => {
  function seedWithFirstPlayer(count: number, wanted: (index: number) => boolean): number {
    const seed = Array.from({ length: 50 }, (_, i) => i + 1).find((s) =>
      wanted(newGame({}, count, s).getFullState().firstPlayerIndex),
    );
    if (seed === undefined) {
      throw new Error('No seed draws the wanted first player.');
    }

    return seed;
  }

  it('draws the same first player for the same seed', () => {
    const a = newGame({}, 4, 9).getFullState().firstPlayerIndex;
    const b = newGame({}, 4, 9).getFullState().firstPlayerIndex;

    expect(a).toBe(b);
    expect(a).toBeGreaterThanOrEqual(0);
    expect(a).toBeLessThan(4);
  });

  it('draws different first players across seeds', () => {
    const drawn = new Set(
      Array.from({ length: 30 }, (_, i) => newGame({}, 3, i + 1).getFullState().firstPlayerIndex),
    );

    expect(drawn.size).toBe(3);
  });

  it('starts the first DEPLOY turn from the first player', () => {
    const seed = seedWithFirstPlayer(3, (i) => i !== 0);
    const state = newGame({}, 3, seed).getFullState();

    expect(state.phase).toBe('DEPLOY');
    expect(state.activePlayerIndex).toBe(state.firstPlayerIndex);
    expect(state.turnNumber).toBe(1);
  });

  it('starts GRAB claims from the first player', () => {
    const seed = seedWithFirstPlayer(3, (i) => i !== 0);
    const state = newGame({ territoryAllocation: 'GRAB' }, 3, seed).getFullState();

    expect(state.phase).toBe('SETUP_ALLOCATION');
    expect(state.activePlayerIndex).toBe(state.firstPlayerIndex);
  });

  it('starts the capital choice from the first player', () => {
    const seed = seedWithFirstPlayer(3, (i) => i !== 0);
    const state = newGame({ victoryCondition: 'CAPITAL' }, 3, seed).getFullState();

    expect(state.phase).toBe('SETUP_CAPITAL');
    expect(state.activePlayerIndex).toBe(state.firstPlayerIndex);
  });

  it('starts the manual deployment from the first player', () => {
    const seed = seedWithFirstPlayer(3, (i) => i !== 0);
    const state = newGame({ initialDeployment: 'MANUAL' }, 3, seed).getFullState();

    expect(state.phase).toBe('SETUP_DEPLOYMENT');
    expect(state.activePlayerIndex).toBe(state.firstPlayerIndex);
  });

  it('deals RANDOM territories in turn order, from the first player', () => {
    const seed = seedWithFirstPlayer(4, (i) => i >= 2);
    const state = newGame({ territoryAllocation: 'RANDOM' }, 4, seed).getFullState();
    const order = [0, 1, 2, 3].map((step) => state.players[(state.firstPlayerIndex + step) % 4]);

    expect(order.map((p) => ownedBy(state, p.id).length)).toEqual([11, 11, 10, 10]);
  });

  it('counts a new turn when play steps onto the first player', () => {
    const passTurn = (from: FullGameState): FullGameState => {
      const engine = new RiskEngine({ ...from, phase: 'FORTIFY' });
      engine.dispatch({ type: 'END_TURN', playerId: from.players[from.activePlayerIndex].id });

      return engine.getFullState();
    };
    const start = { ...newGame({}, 3).getFullState(), firstPlayerIndex: 1, activePlayerIndex: 1 };

    const toP3 = passTurn(start);
    const toP1 = passTurn(toP3);
    const toP2 = passTurn(toP1);

    expect([toP3.activePlayerIndex, toP3.turnNumber]).toEqual([2, 1]);
    expect([toP1.activePlayerIndex, toP1.turnNumber]).toEqual([0, 1]);
    expect([toP2.activePlayerIndex, toP2.turnNumber]).toEqual([1, 2]);
  });

  it('loads an old save without firstPlayerIndex as player 0', () => {
    const state = newGame({}).getFullState() as Partial<FullGameState>;
    delete state.firstPlayerIndex;
    delete state.setupPlacedThisTurn;

    const loaded = new RiskEngine(state as FullGameState).getFullState();
    expect(loaded.firstPlayerIndex).toBe(0);
    expect(loaded.setupPlacedThisTurn).toBe(0);
  });
});

describe('initialDeployment ROUND_ROBIN_3 (D4)', () => {
  function roundRobin(count = 2): RiskEngine {
    return newGame({ initialDeployment: 'ROUND_ROBIN_3' }, count);
  }

  function deployOnFirstOwned(engine: RiskEngine, armies: number) {
    const id = activeId(engine);

    return engine.dispatch({
      type: 'DEPLOY_ARMIES',
      playerId: id,
      territoryId: ownedBy(engine.getFullState(), id)[0],
      armies,
    });
  }

  it('starts from the first player in SETUP_DEPLOYMENT', () => {
    const state = roundRobin().getFullState();

    expect(state.phase).toBe('SETUP_DEPLOYMENT');
    expect(state.activePlayerIndex).toBe(state.firstPlayerIndex);
    expect(state.setupPlacedThisTurn).toBe(0);
  });

  it('caps each step at 3 armies, then passes to the next player', () => {
    const engine = roundRobin(3);
    const first = activeId(engine);
    const pool = engine.getFullState().players.find((p) => p.id === first)!.reinforcementsAvailable;

    expect(deployOnFirstOwned(engine, 10).success).toBe(true);

    const state = engine.getFullState();
    expect(state.players.find((p) => p.id === first)!.reinforcementsAvailable).toBe(pool - 3);
    expect(state.activePlayerIndex).toBe((state.firstPlayerIndex + 1) % 3);
    expect(state.setupPlacedThisTurn).toBe(0);
  });

  it('lets a player split the 3 armies over several commands', () => {
    const engine = roundRobin();
    const first = activeId(engine);

    deployOnFirstOwned(engine, 2);
    expect(activeId(engine)).toBe(first);
    expect(engine.getFullState().setupPlacedThisTurn).toBe(2);

    deployOnFirstOwned(engine, 5);
    expect(activeId(engine)).not.toBe(first);
  });

  it('ends the setup with a shorter last step and starts from the first player', () => {
    const engine = roundRobin();
    const start = engine.getFullState();
    const pools = start.players.map((p) => p.reinforcementsAvailable);
    expect(pools.every((pool) => pool % 3 !== 0)).toBe(true);

    const placed: number[] = [];
    for (let i = 0; i < 100 && engine.getFullState().phase === 'SETUP_DEPLOYMENT'; i++) {
      const before = engine.getFullState();
      const id = activeId(engine);
      const left = before.players.find((p) => p.id === id)!.reinforcementsAvailable;
      deployOnFirstOwned(engine, 3);
      const after = engine.getFullState().players.find((p) => p.id === id)!;
      placed.push(left - after.reinforcementsAvailable);
    }

    const state = engine.getFullState();
    expect(state.phase).toBe('DEPLOY');
    expect(state.activePlayerIndex).toBe(state.firstPlayerIndex);
    expect(placed.every((n) => n >= 1 && n <= 3)).toBe(true);
    expect(placed.filter((n) => n < 3)).toHaveLength(2);
    expect(placed.reduce((a, b) => a + b, 0)).toBe(pools[0] + pools[1]);
  });
});
