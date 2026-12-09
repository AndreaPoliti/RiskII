import { ComponentFixture, TestBed } from '@angular/core/testing';
import { GameStorageService } from '@services/storage/game-storage.service';
import { FakeGameStorage } from '@services/storage/fake-game-storage';
import { GameLobbyComponent } from './game-lobby.component';

/** Class tokens written by templates; Angular Forms adds its own ng-* status classes. */
function authoredClasses(root: HTMLElement): string[] {
  return [...root.querySelectorAll('[class]')]
    .flatMap((el) => [...el.classList])
    .filter((token) => !token.startsWith('ng-'));
}

describe('GameLobbyComponent', () => {
  let component: GameLobbyComponent;
  let fixture: ComponentFixture<GameLobbyComponent>;

  beforeEach(async () => {
    // jsdom has no matchMedia; PwaInstallerService reads it on construction.
    window.matchMedia ??= () => ({ matches: false }) as MediaQueryList;
    await TestBed.configureTestingModule({
      imports: [GameLobbyComponent],
      providers: [{ provide: GameStorageService, useClass: FakeGameStorage }],
    }).compileComponents();

    fixture = TestBed.createComponent(GameLobbyComponent);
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

  it('marks the selected map variant with aria-pressed', () => {
    const element = fixture.nativeElement as HTMLElement;
    const pressed = element.querySelectorAll('[data-part="variant-option"][aria-pressed="true"]');
    expect(pressed.length).toBe(1);
  });
});

describe('GameLobbyComponent settings', () => {
  beforeEach(async () => {
    window.matchMedia ??= () => ({ matches: false }) as MediaQueryList;
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [GameLobbyComponent],
      providers: [{ provide: GameStorageService, useClass: FakeGameStorage }],
    }).compileComponents();
  });

  it('edits the game settings', async () => {
    const fixture = TestBed.createComponent(GameLobbyComponent);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const select = element.querySelector<HTMLSelectElement>('select[name="victoryCondition"]')!;

    select.value = 'MISSION';
    select.dispatchEvent(new Event('change'));
    await fixture.whenStable();

    expect(fixture.componentInstance.gateway.lobbySettings().victoryCondition).toBe('MISSION');
    expect(element.querySelectorAll('[data-part="settings"] select').length).toBe(4);
  });

  it('accepts up to 8 seats', async () => {
    const fixture = TestBed.createComponent(GameLobbyComponent);
    await fixture.whenStable();
    for (let i = 0; i < 6; i++) fixture.componentInstance.addPlayerSlot(true);

    expect(fixture.componentInstance.gateway.lobbySlots().length).toBe(8);
  });
});
