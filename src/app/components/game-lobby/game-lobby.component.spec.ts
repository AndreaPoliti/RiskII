import { ComponentFixture, TestBed } from '@angular/core/testing';
import { GameStorageService } from '@services/storage/game-storage.service';
import { FakeGameStorage } from '@services/storage/fake-game-storage';
import { GameLobbyComponent } from './game-lobby.component';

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
});
