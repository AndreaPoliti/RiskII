import { PlayerConfig } from '@engine/models/game.models';
import { RULE_PRESETS, RulePresetId } from '@engine/models/rule-presets';
import { RiskEngine } from '@engine/risk-engine';
import { computeNextAiCommand } from './ai-bot';

const AI_PLAYERS: PlayerConfig[] = [
  { id: 'p1', name: 'Uno', color: '#ef4444', isAi: true, aiGeneralId: 'NAPOLEON' },
  { id: 'p2', name: 'Due', color: '#3b82f6', isAi: true, aiGeneralId: 'CAMPBELL' },
  { id: 'p3', name: 'Tre', color: '#22c55e', isAi: true, aiGeneralId: 'MARLBOROUGH' },
];

function presetGame(id: RulePresetId, seed: number): RiskEngine {
  const preset = RULE_PRESETS[id];

  return RiskEngine.createNewGame({
    mapVariant: preset.mapVariant,
    players: AI_PLAYERS,
    seed,
    settings: preset.settings,
  });
}

/** The AI command for the active player in the engine's current state. */
function nextCommand(engine: RiskEngine) {
  const state = engine.getFullState();
  const active = state.players[state.activePlayerIndex].id;

  return computeNextAiCommand(engine.getPlayerView(active), engine.getMapGraph());
}

/** Moves a started game to the active player's DEPLOY phase with a known pool. */
function deployingWith(id: RulePresetId, pool: number): RiskEngine {
  const state = presetGame(id, 7).getFullState();
  state.phase = 'DEPLOY';
  state.players.forEach((p) => (p.cards = []));
  state.players[state.activePlayerIndex].reinforcementsAvailable = pool;

  return new RiskEngine(state);
}

describe('AI deploy', () => {
  it('places the whole pool in one command when the deploy cap is NONE', () => {
    const command = nextCommand(deployingWith('RISIKO_CLASSIC', 9));

    expect(command.type).toBe('DEPLOY_ARMIES');
    expect(command.type === 'DEPLOY_ARMIES' && command.armies).toBe(9);
  });

  it('stays within the friendly-neighbors quota under the house cap', () => {
    const engine = deployingWith('HOUSE', 30);
    const command = nextCommand(engine);

    expect(command.type).toBe('DEPLOY_ARMIES');
    expect(command.type === 'DEPLOY_ARMIES' && command.armies).toBeLessThan(30);
    expect(engine.dispatch(command).success).toBe(true);
  });
});

describe('AI card trades', () => {
  it('trades at most one set per turn', () => {
    const state = presetGame('RISIKO_CLASSIC', 7).getFullState();
    const active = state.players[state.activePlayerIndex];
    state.phase = 'DEPLOY';
    active.cards = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => ({
      id,
      territoryId: null,
      symbol: 'CAVALRY' as const,
    }));
    const engine = new RiskEngine(state);

    const first = nextCommand(engine);
    expect(first.type).toBe('TRADE_CARDS');
    expect(engine.dispatch(first).success).toBe(true);

    expect(nextCommand(engine).type).toBe('DEPLOY_ARMIES');
  });
});

describe('AI-only matches', () => {
  it.each<RulePresetId>(['RISIKO_CLASSIC', 'HOUSE'])(
    'reach GAME_OVER under %s with every AI command accepted',
    (id) => {
      const engine = presetGame(id, 2026);
      let refused = 0;

      for (let i = 0; i < 60_000 && engine.getFullState().phase !== 'GAME_OVER'; i++) {
        const command = nextCommand(engine);
        if (!engine.dispatch(command).success) {
          refused++;
          engine.dispatch({ type: 'END_TURN', playerId: command.playerId });
        }
      }

      const final = engine.getFullState();
      expect(final.phase).toBe('GAME_OVER');
      expect(final.winnerId).not.toBeNull();
      expect(refused).toBe(0);
    },
  );
});
