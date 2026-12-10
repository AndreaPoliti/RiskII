import { buildMapGraph } from '@engine/map/map-graph.helper';
import { TerritoryId } from '@engine/map/map.models';
import { FullGameState, MissionCard } from '@engine/models/game.models';
import { RiskEngine } from '@engine/risk-engine';
import {
  findWinner,
  getDominationThreshold,
  getRequiredEnemyCapitals,
  hasCapitalVictory,
  isMissionAccomplished,
} from './victory.helper';

const graph = buildMapGraph('CLASSIC_42');
const ids = graph.territoryList.map((t) => t.id);

/** A CLASSIC_42 state where p1 owns the first `ownedByP1` territories and p2 the rest. */
function stateWith(ownedByP1: number, armies = 1, players = 2): FullGameState {
  const state = RiskEngine.createNewGame({
    mapVariant: 'CLASSIC_42',
    players: Array.from({ length: players }, (_, i) => ({
      id: `p${i + 1}`,
      name: `P${i + 1}`,
      color: '#ef4444',
      isAi: false,
    })),
    seed: 3,
  }).getFullState();
  ids.forEach((id, idx) => {
    state.territories[id] = { id, ownerId: idx < ownedByP1 ? 'p1' : 'p2', armies };
  });
  return state;
}

function continentIds(continentId: string): TerritoryId[] {
  return graph.territoryList.filter((t) => t.continentId === continentId).map((t) => t.id);
}

describe('getDominationThreshold (SPEC 4.1 table)', () => {
  it('uses the SPEC territory counts', () => {
    expect(getDominationThreshold('DOMINATION_80', 'CLASSIC_42')).toBe(34);
    expect(getDominationThreshold('DOMINATION_80', 'RISK_II_48')).toBe(38);
    expect(getDominationThreshold('DOMINATION_60', 'CLASSIC_42')).toBe(25);
    expect(getDominationThreshold('DOMINATION_60', 'RISK_II_48')).toBe(33);
    expect(getDominationThreshold('DOMINATION_100', 'RISK_II_48')).toBe(48);
  });

  it('has no threshold for mission and capital games', () => {
    expect(getDominationThreshold('MISSION', 'CLASSIC_42')).toBeNull();
    expect(getDominationThreshold('CAPITAL', 'CLASSIC_42')).toBeNull();
  });
});

describe('capital victory', () => {
  it.each([
    [2, 1],
    [3, 2],
    [4, 2],
    [5, 3],
    [6, 3],
    [7, 4],
    [8, 4],
  ])('with %i players needs %i enemy capitals', (players, needed) => {
    expect(getRequiredEnemyCapitals(players)).toBe(needed);
  });

  it('needs the own capital plus the required enemy capitals', () => {
    const state = stateWith(10, 1, 4);
    state.capitals = { p1: ids[0], p2: ids[1], p3: ids[20], p4: ids[30] };
    expect(hasCapitalVictory(state, 'p1')).toBe(false);

    state.territories[ids[20]].ownerId = 'p1';
    expect(hasCapitalVictory(state, 'p1')).toBe(true);

    state.territories[ids[0]].ownerId = 'p2';
    expect(hasCapitalVictory(state, 'p1')).toBe(false);
  });
});

describe('isMissionAccomplished', () => {
  it('CONTINENTS needs the listed continents plus the extra ones', () => {
    const state = stateWith(0);
    const mission: MissionCard = {
      id: 'm',
      kind: 'CONTINENTS',
      continentIds: ['south_america', 'oceania'],
      extraContinents: 1,
    };
    state.missions = { p1: mission };
    for (const id of [...continentIds('south_america'), ...continentIds('oceania')]) {
      state.territories[id].ownerId = 'p1';
    }
    expect(isMissionAccomplished(state, graph, 'p1')).toBe(false);

    for (const id of continentIds('africa')) state.territories[id].ownerId = 'p1';
    expect(isMissionAccomplished(state, graph, 'p1')).toBe(true);
  });

  it('TERRITORIES counts only territories with enough armies', () => {
    const state = stateWith(18, 1);
    state.missions = { p1: { id: 'm', kind: 'TERRITORIES', count: 18, minArmies: 2 } };
    expect(isMissionAccomplished(state, graph, 'p1')).toBe(false);

    ids.slice(0, 18).forEach((id) => (state.territories[id].armies = 2));
    expect(isMissionAccomplished(state, graph, 'p1')).toBe(true);
  });

  it('ELIMINATE succeeds when the holder eliminates the target', () => {
    const state = stateWith(42);
    state.missions = {
      p1: { id: 'm', kind: 'ELIMINATE', targetPlayerId: 'p2', fallbackCount: 25 },
    };
    state.players[1].isEliminated = true;
    state.players[1].eliminatedBy = 'p1';
    expect(isMissionAccomplished(state, graph, 'p1')).toBe(true);
  });

  it('ELIMINATE falls back to the territory count when someone else eliminates the target', () => {
    const state = stateWith(24, 1, 3);
    state.missions = {
      p1: { id: 'm', kind: 'ELIMINATE', targetPlayerId: 'p3', fallbackCount: 25 },
    };
    state.players[2].isEliminated = true;
    state.players[2].eliminatedBy = 'p2';
    expect(isMissionAccomplished(state, graph, 'p1')).toBe(false);

    state.territories[ids[24]].ownerId = 'p1';
    expect(isMissionAccomplished(state, graph, 'p1')).toBe(true);
  });

  it('ELIMINATE against the holder is the territory count', () => {
    const state = stateWith(25);
    state.missions = {
      p1: { id: 'm', kind: 'ELIMINATE', targetPlayerId: 'p1', fallbackCount: 25 },
    };
    expect(isMissionAccomplished(state, graph, 'p1')).toBe(true);
  });
});

describe('findWinner (D15)', () => {
  it('finds a domination winner at the threshold only', () => {
    const below = stateWith(24);
    below.settings.victoryCondition = 'DOMINATION_60';
    expect(findWinner(below, graph)).toBeNull();

    const at = stateWith(25);
    at.settings.victoryCondition = 'DOMINATION_60';
    expect(findWinner(at, graph)).toBe('p1');
  });

  it('finds a capital winner', () => {
    const state = stateWith(10);
    state.settings.victoryCondition = 'CAPITAL';
    state.capitals = { p1: ids[0], p2: ids[20] };
    expect(findWinner(state, graph)).toBeNull();

    state.territories[ids[20]].ownerId = 'p1';
    expect(findWinner(state, graph)).toBe('p1');
  });

  it('finds a mission winner', () => {
    const state = stateWith(18);
    state.settings.victoryCondition = 'MISSION';
    state.missions = {
      p1: { id: 'm1', kind: 'TERRITORIES', count: 18, minArmies: 1 },
      p2: { id: 'm2', kind: 'TERRITORIES', count: 30, minArmies: 1 },
    };
    expect(findWinner(state, graph)).toBe('p1');

    state.territories[ids[0]].ownerId = 'p2';
    expect(findWinner(state, graph)).toBeNull();
  });

  it('checks the active player first', () => {
    const state = stateWith(21);
    state.settings.victoryCondition = 'MISSION';
    state.missions = {
      p1: { id: 'm1', kind: 'TERRITORIES', count: 21, minArmies: 1 },
      p2: { id: 'm2', kind: 'TERRITORIES', count: 21, minArmies: 1 },
    };

    state.activePlayerIndex = 1;
    expect(findWinner(state, graph)).toBe('p2');

    state.activePlayerIndex = 0;
    expect(findWinner(state, graph)).toBe('p1');
  });

  it('skips eliminated players', () => {
    const state = stateWith(25, 1, 3);
    state.settings.victoryCondition = 'DOMINATION_60';
    state.players[0].isEliminated = true;

    expect(findWinner(state, graph)).toBeNull();
  });
});
