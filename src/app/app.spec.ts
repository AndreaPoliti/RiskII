import { TestBed } from '@angular/core/testing';
import { GameStorageService } from '@services/storage/game-storage.service';
import { FakeGameStorage } from '@services/storage/fake-game-storage';
import { App } from './app';

describe('App', () => {
  beforeEach(async () => {
    // jsdom has no matchMedia; PwaInstallerService reads it on construction.
    window.matchMedia ??= () => ({ matches: false }) as MediaQueryList;
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [{ provide: GameStorageService, useClass: FakeGameStorage }],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('should render the map board and the lobby on start', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('app-map-board')).not.toBeNull();
    expect(compiled.querySelector('app-game-lobby')).not.toBeNull();
  });
});
