import { computeNextAiCommand } from './ai/ai-bot';
import { TerritoryId } from './map/map.models';
import { FullGameState, PlayerConfig, TerritoryCard } from './models/game.models';
import { RiskEngine } from './risk-engine';

const THREE_PLAYERS: PlayerConfig[] = [
  { id: 'p1', name: 'Uno', color: '#ef4444', isAi: false },
  { id: 'p2', name: 'Due', color: '#3b82f6', isAi: false },
  { id: 'p3', name: 'Tre', color: '#22c55e', isAi: false },
];

function card(id: string, territoryId: TerritoryId | null, symbol: TerritoryCard['symbol']) {
  return { id, territoryId, symbol } satisfies TerritoryCard;
}

/**
 * Builds a CLASSIC_42 state where p2 owns every territory with 1 army,
 * then applies the overrides, for scripted rule scenarios.
 */
function craftState(
  ownership: Partial<Record<TerritoryId, { ownerId: string; armies: number }>>,
  patch: (state: FullGameState) => void,
): RiskEngine {
  const state = RiskEngine.createNewGame({
    mapVariant: 'CLASSIC_42',
    players: THREE_PLAYERS,
    seed: 1,
  }).getFullState();

  for (const territory of Object.values(state.territories)) {
    territory.ownerId = 'p2';
    territory.armies = 1;
  }
  for (const [id, value] of Object.entries(ownership)) {
    state.territories[id as TerritoryId] = { id: id as TerritoryId, ...value! };
  }
  state.activePlayerIndex = 0;
  state.players.forEach((p) => {
    p.cards = [];
    p.reinforcementsAvailable = 0;
  });
  patch(state);
  return new RiskEngine(state);
}

describe('RiskEngine determinism', () => {
  const players: PlayerConfig[] = [
    { id: 'p1', name: 'Uno', color: '#ef4444', isAi: true, aiGeneralId: 'NAPOLEON' },
    { id: 'p2', name: 'Due', color: '#3b82f6', isAi: true, aiGeneralId: 'NAPOLEON' },
  ];

  function playAiCommands(engine: RiskEngine, count: number): void {
    for (let i = 0; i < count; i++) {
      const state = engine.getFullState();
      if (state.phase === 'GAME_OVER') return;
      const active = state.players[state.activePlayerIndex];
      const cmd = computeNextAiCommand(engine.getPlayerView(active.id), engine.getMapGraph());
      if (!engine.dispatch(cmd).success) {
        engine.dispatch({ type: 'END_TURN', playerId: active.id });
      }
    }
  }

  it('requires a seed to create a game', () => {
    // @ts-expect-error seed is mandatory: the engine must not fall back to the clock.
    expect(() => RiskEngine.createNewGame({ mapVariant: 'CLASSIC_42', players })).toBeDefined();
  });

  it('reaches the same state for the same seed and commands, whatever the clock says', () => {
    const nowSpy = vi.spyOn(Date, 'now');
    nowSpy.mockReturnValue(1_000);
    const a = RiskEngine.createNewGame({ mapVariant: 'CLASSIC_42', players, seed: 77 });
    playAiCommands(a, 300);

    nowSpy.mockReturnValue(9_999_999);
    const b = RiskEngine.createNewGame({ mapVariant: 'CLASSIC_42', players, seed: 77 });
    playAiCommands(b, 300);
    nowSpy.mockRestore();

    expect(b.getFullState()).toEqual(a.getFullState());
  });

  it('never reads the clock while resolving commands', () => {
    const nowSpy = vi.spyOn(Date, 'now');
    const engine = RiskEngine.createNewGame({ mapVariant: 'CLASSIC_42', players, seed: 3 });
    playAiCommands(engine, 300);
    expect(nowSpy).not.toHaveBeenCalled();
    nowSpy.mockRestore();
  });

  it('numbers combat reports with an increasing counter', () => {
    const engine = craftState(
      { alaska: { ownerId: 'p1', armies: 10 }, northwest_territory: { ownerId: 'p3', armies: 5 } },
      (s) => (s.phase = 'ATTACK'),
    );
    const attack = {
      type: 'ATTACK',
      playerId: 'p1',
      fromId: 'alaska',
      toId: 'northwest_territory',
      mode: 'SINGLE',
      attackerDice: 1,
    } as const;

    const first = engine.dispatch(attack).state.lastCombat?.id;
    const second = engine.dispatch(attack).state.lastCombat?.id;

    expect(first).toBe(1);
    expect(second).toBe(2);
  });
});

describe('RiskEngine card trades', () => {
  function engineWithTwoSets(): RiskEngine {
    return craftState({ alaska: { ownerId: 'p1', armies: 3 } }, (s) => {
      s.phase = 'DEPLOY';
      s.players[0].reinforcementsAvailable = 3;
      s.players[0].cards = [
        card('i1', null, 'INFANTRY'),
        card('i2', null, 'INFANTRY'),
        card('i3', null, 'INFANTRY'),
        card('k1', null, 'CAVALRY'),
        card('k2', null, 'CAVALRY'),
        card('k3', null, 'CAVALRY'),
      ];
    });
  }

  it('refuses a second set in the same turn (D7)', () => {
    const engine = engineWithTwoSets();

    const first = engine.dispatch({ type: 'TRADE_CARDS', playerId: 'p1', cardIds: ['i1', 'i2', 'i3'] });
    expect(first.success).toBe(true);
    expect(first.state.setTradedThisTurn).toBe(true);

    const second = engine.dispatch({
      type: 'TRADE_CARDS',
      playerId: 'p1',
      cardIds: ['k1', 'k2', 'k3'],
    });
    expect(second.success).toBe(false);
    expect(second.state.players[0].cards).toHaveLength(3);
  });

  it('allows a new set on the next turn of the same player (D7)', () => {
    const engine = engineWithTwoSets();
    engine.dispatch({ type: 'TRADE_CARDS', playerId: 'p1', cardIds: ['i1', 'i2', 'i3'] });

    const state = engine.getFullState();
    state.phase = 'FORTIFY';
    const next = new RiskEngine(state);
    next.dispatch({ type: 'END_TURN', playerId: 'p1' });
    expect(next.getFullState().setTradedThisTurn).toBe(false);
  });

  it('loads an old save without setTradedThisTurn as false', () => {
    const state = engineWithTwoSets().getFullState() as Partial<FullGameState>;
    delete state.setTradedThisTurn;

    expect(new RiskEngine(state as FullGameState).getFullState().setTradedThisTurn).toBe(false);
  });

  it('lets a player deploy with 6 cards in hand (D8)', () => {
    const res = engineWithTwoSets().dispatch({
      type: 'DEPLOY_ARMIES',
      playerId: 'p1',
      territoryId: 'alaska',
      armies: 1,
    });

    expect(res.success).toBe(true);
    expect(res.state.players[0].cards).toHaveLength(6);
  });

  it('adds +2 armies on every traded card whose territory the player owns', () => {
    const engine = craftState(
      {
        alaska: { ownerId: 'p1', armies: 3 },
        northwest_territory: { ownerId: 'p1', armies: 4 },
      },
      (s) => {
        s.phase = 'DEPLOY';
        s.players[0].cards = [
          card('c1', 'alaska', 'INFANTRY'),
          card('c2', 'northwest_territory', 'INFANTRY'),
          card('c3', 'greenland', 'INFANTRY'),
        ];
      },
    );

    const res = engine.dispatch({
      type: 'TRADE_CARDS',
      playerId: 'p1',
      cardIds: ['c1', 'c2', 'c3'],
    });

    expect(res.success).toBe(true);
    expect(res.state.territories.alaska.armies).toBe(5);
    expect(res.state.territories.northwest_territory.armies).toBe(6);
    expect(res.state.territories.greenland.armies).toBe(1);
  });
});

describe('RiskEngine elimination', () => {
  function engineBeforeElimination(conquerorCards: TerritoryCard[]): RiskEngine {
    return craftState(
      {
        alaska: { ownerId: 'p1', armies: 30 },
        northwest_territory: { ownerId: 'p3', armies: 1 },
      },
      (s) => {
        s.phase = 'ATTACK';
        s.players[0].cards = conquerorCards;
        s.players[2].cards = [
          card('e1', 'peru', 'CAVALRY'),
          card('e2', 'brazil', 'CAVALRY'),
          card('e3', 'egypt', 'CAVALRY'),
        ];
      },
    );
  }

  function eliminateP3(engine: RiskEngine) {
    let res = engine.dispatch({
      type: 'ATTACK',
      playerId: 'p1',
      fromId: 'alaska',
      toId: 'northwest_territory',
      mode: 'BLITZ',
    });
    if (res.state.phase === 'OCCUPY') {
      res = engine.dispatch({ type: 'OCCUPY_TERRITORY', playerId: 'p1', armiesToMove: 0 });
    }
    return res;
  }

  const threeInfantry = [
    card('m1', 'alaska', 'INFANTRY'),
    card('m2', 'greenland', 'INFANTRY'),
    card('m3', 'quebec', 'INFANTRY'),
  ];

  it('keeps attacking when inherited cards bring the hand to 6 or more (D14)', () => {
    const e = engineBeforeElimination(threeInfantry);
    const res = eliminateP3(e);

    expect(res.state.players[2].isEliminated).toBe(true);
    expect(res.state.players[0].cards).toHaveLength(6);
    expect(res.state.phase).toBe('ATTACK');

    const trade = e.dispatch({ type: 'TRADE_CARDS', playerId: 'p1', cardIds: ['m1', 'm2', 'm3'] });
    expect(trade.success).toBe(false);
  });

  it('keeps attacking when an elimination brings the hand to 7 cards (D14)', () => {
    const res = eliminateP3(
      engineBeforeElimination([...threeInfantry, card('m4', 'peru', 'CAVALRY')]),
    );

    expect(res.state.players[0].cards).toHaveLength(7);
    expect(res.state.phase).toBe('ATTACK');
  });

  it('keeps attacking when the inherited hand stays under 6 cards', () => {
    const res = eliminateP3(engineBeforeElimination([card('m1', 'alaska', 'INFANTRY')]));

    expect(res.state.players[0].cards).toHaveLength(4);
    expect(res.state.phase).toBe('ATTACK');
  });
});

describe('RiskEngine hidden information', () => {
  function engineWithHands(): RiskEngine {
    return craftState({ alaska: { ownerId: 'p1', armies: 3 } }, (s) => {
      s.phase = 'DEPLOY';
      s.players[0].reinforcementsAvailable = 3;
      s.players[0].cards = [card('a', 'alaska', 'INFANTRY')];
      s.players[1].cards = [card('b', 'peru', 'CAVALRY')];
      s.players[2].cards = [card('c', 'egypt', 'ARTILLERY')];
    });
  }

  function isHidden(c: TerritoryCard): boolean {
    return c.territoryId === null && c.id.startsWith('hidden_');
  }

  it('shows only the viewer hand', () => {
    const view = engineWithHands().getPlayerView('p1');
    expect(view.players[0].cards).toEqual([card('a', 'alaska', 'INFANTRY')]);
    expect(view.players[1].cards.every(isHidden)).toBe(true);
    expect(view.players[2].cards.every(isHidden)).toBe(true);
  });

  it('hides every hand from a spectator', () => {
    const view = engineWithHands().getPlayerView(null);
    expect(view.players.flatMap((p) => p.cards).every(isHidden)).toBe(true);
    expect(view.players.map((p) => p.cards.length)).toEqual([1, 1, 1]);
  });

  it('returns the issuing player view from dispatch', () => {
    const res = engineWithHands().dispatch({
      type: 'DEPLOY_ARMIES',
      playerId: 'p1',
      territoryId: 'alaska',
      armies: 1,
    });
    expect(res.state.players[0].cards[0].territoryId).toBe('alaska');
    expect(res.state.players[1].cards.every(isHidden)).toBe(true);
  });
});

describe('RiskEngine scripted Classic game', () => {
  it('reaches GAME_OVER only through dispatch', () => {
    const players: PlayerConfig[] = [
      { id: 'p1', name: 'Uno', color: '#ef4444', isAi: true, aiGeneralId: 'NAPOLEON' },
      { id: 'p2', name: 'Due', color: '#3b82f6', isAi: true, aiGeneralId: 'CAMPBELL' },
    ];
    const engine = RiskEngine.createNewGame({ mapVariant: 'CLASSIC_42', players, seed: 2026 });

    let commands = 0;
    while (engine.getFullState().phase !== 'GAME_OVER' && commands < 50_000) {
      const state = engine.getFullState();
      const active = state.players[state.activePlayerIndex];
      const cmd = computeNextAiCommand(engine.getPlayerView(active.id), engine.getMapGraph());
      if (!engine.dispatch(cmd).success) {
        expect(engine.dispatch({ type: 'END_TURN', playerId: active.id }).success).toBe(true);
      }
      commands++;
    }

    const final = engine.getFullState();
    expect(final.phase).toBe('GAME_OVER');
    expect(final.winnerId).not.toBeNull();
    const winnerTerritories = Object.values(final.territories).filter(
      (t) => t.ownerId === final.winnerId,
    );
    expect(winnerTerritories).toHaveLength(42);
    expect(final.players.filter((p) => !p.isEliminated)).toHaveLength(1);
  });
});
