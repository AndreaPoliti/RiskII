import { ComponentFixture, TestBed } from '@angular/core/testing';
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
