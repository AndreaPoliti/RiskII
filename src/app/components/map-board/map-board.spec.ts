import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TerritoryId } from '@engine/map/map.models';
import { DEFAULT_GAME_SETTINGS, FullGameState, GameSettings } from '@engine/models/game.models';
import { RiskEngine } from '@engine/risk-engine';
import { LocalSessionGateway } from '@services/gateway/local-session.gateway';
import { GameStorageService } from '@services/storage/game-storage.service';
import { FakeGameStorage } from '@services/storage/fake-game-storage';
import { translate } from '@app/i18n/translate';
import { MapBoardComponent } from './map-board';

/** Class tokens written by templates; Angular Forms adds its own ng-* status classes. */
function authoredClasses(root: HTMLElement): string[] {
  return [...root.querySelectorAll('[class]')]
    .flatMap((el) => [...el.classList])
    .filter((token) => !token.startsWith('ng-'));
}

describe('MapBoardComponent', () => {
  let component: MapBoardComponent;
  let fixture: ComponentFixture<MapBoardComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MapBoardComponent],
      providers: [{ provide: GameStorageService, useClass: FakeGameStorage }],
    }).compileComponents();

    fixture = TestBed.createComponent(MapBoardComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('renders no class or style attributes', () => {
    const element = fixture.nativeElement as HTMLElement;
    expect(authoredClasses(element)).toEqual([]);
    expect(element.querySelectorAll('[style]').length).toBe(0);
  });

  it('tags player chips with the player id that keys their color', () => {
    const element = fixture.nativeElement as HTMLElement;
    const chips = element.querySelectorAll('[data-part="player-chip"]');
    expect(chips.length).toBe(component.gameState().players.length);
    expect(chips[0].getAttribute('data-player')).toBe(component.gameState().players[0].id);
  });
});

describe('MapBoardComponent setup and goals', () => {
  const FIRST_PLAYER_P1_SEED = 5;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [MapBoardComponent],
      providers: [{ provide: GameStorageService, useClass: FakeGameStorage }],
    }).compileComponents();
  });

  async function startWith(settings: Partial<GameSettings>) {
    const gateway = TestBed.inject(LocalSessionGateway);
    gateway.lobbySettings.set({ ...DEFAULT_GAME_SETTINGS, ...settings });
    // A fixed seed whose first player is p1, so the human acts first in every setup step.
    const seedSpy = vi.spyOn(crypto, 'getRandomValues').mockImplementation((array) => {
      (array as Uint32Array)[0] = FIRST_PLAYER_P1_SEED;
      return array;
    });
    gateway.startNewGame('CLASSIC_42', [
      { id: 'p1', name: 'Uno', color: '#ef4444', isAi: false },
      { id: 'p2', name: 'Due', color: '#3b82f6', isAi: true, aiGeneralId: 'NAPOLEON' },
    ]);
    seedSpy.mockRestore();
    expect(gateway.state().firstPlayerIndex).toBe(0);
    const fixture = TestBed.createComponent(MapBoardComponent);
    await fixture.whenStable();
    return { gateway, fixture, element: fixture.nativeElement as HTMLElement };
  }

  it('claims a free territory on click during GRAB', async () => {
    const { gateway, fixture, element } = await startWith({ territoryAllocation: 'GRAB' });
    const node = element.querySelector<SVGGElement>('[data-part="territory-node"]')!;
    const id = node.getAttribute('data-territory') as TerritoryId;

    node.dispatchEvent(new MouseEvent('click'));
    await fixture.whenStable();

    expect(gateway.state().territories[id].ownerId).toBe('p1');
  });

  it('shows the viewer mission', async () => {
    const { element } = await startWith({ victoryCondition: 'MISSION' });
    expect(element.querySelector('[data-part="mission"]')?.textContent?.trim()).toBeTruthy();
    expect(element.querySelector('details[data-part="mission"] > summary')).not.toBeNull();
  });

  it('marks the own pending capital', async () => {
    const { gateway, fixture, element } = await startWith({ victoryCondition: 'CAPITAL' });
    const own = Object.values(gateway.state().territories).find((t) => t.ownerId === 'p1')!;

    gateway.dispatch({ type: 'CHOOSE_CAPITAL', playerId: 'p1', territoryId: own.id });
    await fixture.whenStable();

    const node = element.querySelector(`[data-part="territory-seal"][data-territory="${own.id}"]`)!;
    expect(node.querySelector('[data-part="capital-mark"]')).not.toBeNull();
  });
});

describe('MapBoardComponent rule options', () => {
  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [MapBoardComponent],
      providers: [{ provide: GameStorageService, useClass: FakeGameStorage }],
    }).compileComponents();
  });

  /** Loads a two-player CLASSIC_42 game where the human p1 is active, after the patch. */
  async function renderGame(settings: Partial<GameSettings>, patch = (_: FullGameState) => {}) {
    const fullState = RiskEngine.createNewGame({
      mapVariant: 'CLASSIC_42',
      players: [
        { id: 'p1', name: 'Uno', color: '#ef4444', isAi: false },
        { id: 'p2', name: 'Due', color: '#3b82f6', isAi: true, aiGeneralId: 'NAPOLEON' },
      ],
      seed: 5,
      settings: { ...DEFAULT_GAME_SETTINGS, ...settings },
    }).getFullState();
    fullState.activePlayerIndex = 0;
    patch(fullState);
    const gateway = TestBed.inject(LocalSessionGateway);
    gateway.loadSavedGame({
      id: 'test',
      title: 'test',
      updatedAt: 0,
      turnNumber: fullState.turnNumber,
      mapVariant: fullState.mapVariant,
      activePlayerName: 'Uno',
      playersCount: 2,
      fullState,
    });
    const fixture = TestBed.createComponent(MapBoardComponent);
    await fixture.whenStable();

    return { gateway, fixture, element: fixture.nativeElement as HTMLElement };
  }

  it('shows the deployed/max badge under FRIENDLY_NEIGHBORS only', async () => {
    const capped = await renderGame({ deployCap: 'FRIENDLY_NEIGHBORS' });
    expect(capped.element.querySelectorAll('[data-part="quota-pill-text"]').length).toBeGreaterThan(
      0,
    );

    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [MapBoardComponent],
      providers: [{ provide: GameStorageService, useClass: FakeGameStorage }],
    }).compileComponents();

    const free = await renderGame({ deployCap: 'NONE' });
    expect(free.element.querySelectorAll('[data-part="quota-pill-text"]').length).toBe(0);
  });

  it('disables the trade button once a set is traded this turn (D7)', async () => {
    const { fixture, element } = await renderGame({}, (s) => {
      s.phase = 'DEPLOY';
      s.players[0].cards = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => ({
        id,
        territoryId: null,
        symbol: 'CAVALRY' as const,
      }));
    });
    const tradeButton = () => element.querySelector<HTMLButtonElement>('[data-part="trade-set"]')!;
    const pickThree = async () => {
      for (const button of [
        ...element.querySelectorAll<HTMLButtonElement>('[data-part="territory-card"]'),
      ].slice(0, 3)) {
        button.click();
      }
      await fixture.whenStable();
    };

    await pickThree();
    expect(tradeButton().disabled).toBe(false);
    tradeButton().click();
    await fixture.whenStable();

    await pickThree();
    expect(tradeButton().disabled).toBe(true);
  });

  it('shows the 3-army step in the setup panel under ROUND_ROBIN_3 (D4)', async () => {
    const { fixture, element, gateway } = await renderGame({ initialDeployment: 'ROUND_ROBIN_3' });
    expect(gateway.state().phase).toBe('SETUP_DEPLOYMENT');
    expect(element.querySelector('[data-part="setup-step"]')?.textContent).toContain('3');

    const own = Object.values(gateway.state().territories).find((t) => t.ownerId === 'p1')!;
    element
      .querySelector(`[data-part="territory-node"][data-territory="${own.id}"]`)!
      .dispatchEvent(new MouseEvent('click'));
    await fixture.whenStable();

    const amount = element.querySelector<HTMLInputElement>('[data-part="num-input"]')!;
    expect(amount.max).toBe('3');
    expect(amount.getAttribute('aria-label')).toBe(translate('setup.amountLabel'));
  });
});

describe('MapBoardComponent text', () => {
  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [MapBoardComponent],
      providers: [{ provide: GameStorageService, useClass: FakeGameStorage }],
    }).compileComponents();
  });

  /** Loads a two-player CLASSIC_42 game in DEPLOY where the human p1 is active. */
  async function renderDeploy(settings: Partial<GameSettings>) {
    const fullState = RiskEngine.createNewGame({
      mapVariant: 'CLASSIC_42',
      players: [
        { id: 'p1', name: 'Uno', color: '#ef4444', isAi: false },
        { id: 'p2', name: 'Due', color: '#3b82f6', isAi: true, aiGeneralId: 'NAPOLEON' },
      ],
      seed: 5,
      settings: { ...DEFAULT_GAME_SETTINGS, ...settings },
    }).getFullState();
    fullState.activePlayerIndex = 0;
    fullState.phase = 'DEPLOY';
    fullState.players[0].reinforcementsAvailable = 3;
    TestBed.inject(LocalSessionGateway).loadSavedGame({
      id: 'test',
      title: 'test',
      updatedAt: 0,
      turnNumber: fullState.turnNumber,
      mapVariant: fullState.mapVariant,
      activePlayerName: 'Uno',
      playersCount: 2,
      fullState,
    });
    const fixture = TestBed.createComponent(MapBoardComponent);
    await fixture.whenStable();

    return { fixture, element: fixture.nativeElement as HTMLElement };
  }

  it('reads the phase, the victory goal and the lobby button from the catalog', async () => {
    const { element } = await renderDeploy({ victoryCondition: 'MISSION' });

    expect(element.querySelector('[data-part="phase-pill"]')!.textContent!.trim()).toBe(
      translate('phases.DEPLOY'),
    );
    expect(element.querySelector('[data-part="hud-top"]')!.textContent).toContain(
      translate('settings.victoryCondition.MISSION'),
    );
    expect(element.querySelector('[data-part="lobby-toggle"]')!.textContent!.trim()).toBe(
      translate('board.lobbyToggle'),
    );
  });

  it('reads the deploy panel from the catalog', async () => {
    const { element } = await renderDeploy({ deployCap: 'NONE' });
    const panel = element.querySelector('[data-part="hud-bottom"]')!;

    expect(panel.querySelector('h3')!.textContent).toContain(
      translate('deploy.title', { name: 'Uno' }),
    );
    expect(panel.querySelector('[data-part="formula-hint"]')!.textContent!.trim()).toBe(
      translate('deploy.noCapHint'),
    );
  });

  it('writes the viewer mission from the catalog', async () => {
    const { fixture, element } = await renderDeploy({ victoryCondition: 'MISSION' });
    const mission = fixture.componentInstance.myMission()!;
    const text = element.querySelector('[data-part="mission"] p')!.textContent!.trim();

    expect(text).toBe(fixture.componentInstance.missionText(mission));
    expect(text.length).toBeGreaterThan(0);
  });
});
