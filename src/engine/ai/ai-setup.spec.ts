import { DEFAULT_GAME_SETTINGS, GameSettings, PlayerConfig } from '@engine/models/game.models';
import { RiskEngine } from '@engine/risk-engine';
import { computeNextAiCommand } from './ai-bot';
import { computeAiBid } from './ai-setup';

const AI_PLAYERS: PlayerConfig[] = ['p1', 'p2', 'p3', 'p4'].map((id) => ({
  id,
  name: id,
  color: '#ef4444',
  isAi: true,
  aiGeneralId: 'MARLBOROUGH',
}));

function newGame(settings: Partial<GameSettings>): RiskEngine {
  return RiskEngine.createNewGame({
    mapVariant: 'RISK_II_48',
    players: AI_PLAYERS,
    seed: 21,
    settings: { ...DEFAULT_GAME_SETTINGS, ...settings },
  });
}

/** Lets the active AI act until the setup is over; every command must be accepted. */
function playSetup(engine: RiskEngine, maxSteps = 500): void {
  for (let i = 0; i < maxSteps && engine.getFullState().phase.startsWith('SETUP_'); i++) {
    const state = engine.getFullState();
    const active = state.players[state.activePlayerIndex].id;
    const command = computeNextAiCommand(engine.getPlayerView(active), engine.getMapGraph());
    const result = engine.dispatch(command);
    expect(result.error).toBeUndefined();
  }
}

describe('AI setup moves', () => {
  it('places at most the armies left in the 3-army step under ROUND_ROBIN_3 (D4)', () => {
    const engine = newGame({ initialDeployment: 'ROUND_ROBIN_3' });

    for (let i = 0; i < 500 && engine.getFullState().phase === 'SETUP_DEPLOYMENT'; i++) {
      const state = engine.getFullState();
      const active = state.players[state.activePlayerIndex];
      const command = computeNextAiCommand(engine.getPlayerView(active.id), engine.getMapGraph());

      expect(command.type).toBe('DEPLOY_ARMIES');
      if (command.type === 'DEPLOY_ARMIES') {
        expect(command.armies).toBeLessThanOrEqual(3 - state.setupPlacedThisTurn);
        expect(command.armies).toBeLessThanOrEqual(active.reinforcementsAvailable);
      }
      expect(engine.dispatch(command).error).toBeUndefined();
    }

    expect(engine.getFullState().phase).toBe('DEPLOY');
  });

  it('grabs territories, places the manual pool and picks capitals', () => {
    const engine = newGame({
      territoryAllocation: 'GRAB',
      initialDeployment: 'MANUAL',
      victoryCondition: 'CAPITAL',
    });

    playSetup(engine);

    const state = engine.getFullState();
    expect(state.phase).toBe('DEPLOY');
    expect(Object.keys(state.capitals)).toHaveLength(4);
  });

  it('bids in the open auction within its budget until the map is allocated', () => {
    const engine = newGame({ territoryAllocation: 'ELECTION' });

    for (let i = 0; i < 2000 && engine.getFullState().phase === 'SETUP_ALLOCATION'; i++) {
      const bids = AI_PLAYERS.map((p) =>
        computeAiBid(engine.getPlayerView(p.id), engine.getMapGraph(), p.id),
      ).filter((b) => b !== null);
      const bid = bids[0];
      if (bid) {
        expect(engine.dispatch(bid).error).toBeUndefined();
      } else {
        engine.dispatch({ type: 'CLOSE_AUCTION_LOT', playerId: 'p1' });
      }
    }

    const state = engine.getFullState();
    expect(state.phase).toBe('DEPLOY');
    const owners = new Set(Object.values(state.territories).map((t) => t.ownerId));
    expect(owners.size).toBeGreaterThan(1);
  });
});
