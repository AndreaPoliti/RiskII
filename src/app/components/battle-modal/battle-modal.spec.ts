import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CombatReport, DEFAULT_GAME_SETTINGS, PlayerViewState } from '@engine/models/game.models';
import { RiskEngine } from '@engine/risk-engine';
import { BattleModalComponent } from './battle-modal';

const REPORT: CombatReport = {
  id: 7,
  fromId: 'brazil',
  toId: 'north_africa',
  attackerPlayerId: 'p1',
  defenderPlayerId: 'p2',
  attackerRolls: [6, 4, 1],
  defenderRolls: [5, 4],
  diceDuels: [
    { attackerRoll: 6, defenderRoll: 5, attackerWon: true },
    { attackerRoll: 4, defenderRoll: 4, attackerWon: false },
  ],
  attackerLosses: 1,
  defenderLosses: 1,
  attackerRemainingArmies: 5,
  defenderRemainingArmies: 2,
  conquered: false,
  roundsFought: 1,
};

function view(patch: (s: PlayerViewState) => void = () => {}): PlayerViewState {
  const state = RiskEngine.createNewGame({
    mapVariant: 'CLASSIC_42',
    players: [
      { id: 'p1', name: 'Uno', color: '#ef4444', isAi: false },
      { id: 'p2', name: 'Due', color: '#3b82f6', isAi: false },
    ],
    seed: 5,
    settings: DEFAULT_GAME_SETTINGS,
  }).getPlayerView('p1');
  state.phase = 'ATTACK';
  state.territories.brazil = { id: 'brazil', ownerId: 'p1', armies: 5 };
  patch(state);

  return state;
}

describe('BattleModalComponent', () => {
  let fixture: ComponentFixture<BattleModalComponent>;
  let element: HTMLElement;

  async function render(report: CombatReport, state: PlayerViewState, canAct = true) {
    fixture = TestBed.createComponent(BattleModalComponent);
    fixture.componentRef.setInput('report', report);
    fixture.componentRef.setInput('state', state);
    fixture.componentRef.setInput('canAct', canAct);
    await fixture.whenStable();
    element = fixture.nativeElement as HTMLElement;
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [BattleModalComponent] }).compileComponents();
  });

  it('shows both generals and one die per roll, marking winners and unused dice', async () => {
    await render(REPORT, view());
    expect(element.querySelector('[data-role="attacker"]')!.textContent).toContain('Brasile');
    expect(element.querySelector('[data-role="defender"]')!.textContent).toContain('Nord Africa');

    const attackDice = element.querySelectorAll('app-die-face[data-side="attacker"]');
    const defenseDice = element.querySelectorAll('app-die-face[data-side="defender"]');
    expect(attackDice.length).toBe(3);
    expect(defenseDice.length).toBe(2);
    expect(element.querySelectorAll('svg[data-win]').length).toBe(2);
    expect(element.querySelectorAll('svg[data-unused]').length).toBe(1);
  });

  it('offers roll, blitz and retreat while the fight is open', async () => {
    await render(REPORT, view());
    const actions: string[] = [];
    fixture.componentInstance.continueAttack.subscribe((mode) => actions.push(mode));
    fixture.componentInstance.dismiss.subscribe(() => actions.push('dismiss'));

    for (const variant of ['combat', 'blitz', 'secondary']) {
      element.querySelector<HTMLButtonElement>(`footer button[data-variant="${variant}"]`)!.click();
    }
    expect(actions).toEqual(['SINGLE', 'BLITZ', 'dismiss']);
  });

  it('asks how many armies follow a conquest and emits the amount', async () => {
    const state = view((s) => {
      s.phase = 'OCCUPY';
      s.pendingOccupation = { fromId: 'brazil', toId: 'north_africa', minArmies: 3, maxArmies: 4 };
    });
    await render({ ...REPORT, conquered: true }, state);
    const moved: number[] = [];
    fixture.componentInstance.occupy.subscribe((n) => moved.push(n));

    expect(element.querySelector('[data-part="conquered-banner"]')).not.toBeNull();
    element.querySelector<HTMLButtonElement>('footer button[data-variant="action"]')!.click();
    expect(moved).toEqual([4]);
  });

  it('hides the actions from players who cannot act', async () => {
    await render(REPORT, view(), false);
    expect(element.querySelector('footer')).toBeNull();
  });
});
