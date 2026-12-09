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
    expect(engine.getFullState().players[0].reinforcementsAvailable).toBe(6);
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

  it('accepts a claim only when the mission is fulfilled', () => {
    const state = newGame({ victoryCondition: 'MISSION' }).getFullState();
    state.missions = { p1: { id: 'm', kind: 'TERRITORIES', count: 30, minArmies: 1 } };
    const engine = new RiskEngine(state);
    expect(engine.dispatch({ type: 'CLAIM_MISSION_VICTORY', playerId: 'p1' }).success).toBe(false);

    const won = engine.getFullState();
    Object.values(won.territories).forEach((t, idx) => (t.ownerId = idx < 30 ? 'p1' : 'p2'));
    const winning = new RiskEngine(won);
    expect(winning.dispatch({ type: 'CLAIM_MISSION_VICTORY', playerId: 'p1' }).success).toBe(true);
    expect(winning.getFullState().winnerId).toBe('p1');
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
