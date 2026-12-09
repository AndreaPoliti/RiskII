import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TerritoryId } from '@engine/map/map.models';
import { DEFAULT_GAME_SETTINGS, GameSettings } from '@engine/models/game.models';
import { LocalSessionGateway } from '@services/gateway/local-session.gateway';
import { GameStorageService } from '@services/storage/game-storage.service';
import { FakeGameStorage } from '@services/storage/fake-game-storage';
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
    gateway.startNewGame('CLASSIC_42', [
      { id: 'p1', name: 'Uno', color: '#ef4444', isAi: false },
      { id: 'p2', name: 'Due', color: '#3b82f6', isAi: true, aiGeneralId: 'NAPOLEON' },
    ]);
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
  });

  it('marks the own pending capital', async () => {
    const { gateway, fixture, element } = await startWith({ victoryCondition: 'CAPITAL' });
    const own = Object.values(gateway.state().territories).find((t) => t.ownerId === 'p1')!;

    gateway.dispatch({ type: 'CHOOSE_CAPITAL', playerId: 'p1', territoryId: own.id });
    await fixture.whenStable();

    const node = element.querySelector(`[data-part="territory-node"][data-territory="${own.id}"]`)!;
    expect(node.querySelector('[data-part="capital-mark"]')).not.toBeNull();
  });
});
