import { TestBed } from '@angular/core/testing';
import { PlayerConfig } from '@engine/models/game.models';
import { RiskEngine } from '@engine/risk-engine';
import { LocalSessionGateway } from '@services/gateway/local-session.gateway';
import { GameStorageService } from '@services/storage/game-storage.service';
import { FakeGameStorage } from '@services/storage/fake-game-storage';
import { translate } from '@app/i18n/translate';
import { HotSeatHandoffComponent } from './hot-seat-handoff.component';

const TWO_HUMANS: PlayerConfig[] = [
  { id: 'p1', name: 'Uno', color: '#ef4444', isAi: false },
  { id: 'p2', name: 'Due', color: '#3b82f6', isAi: false },
];

describe('HotSeatHandoffComponent', () => {
  beforeEach(async () => {
    localStorage.clear();
    // jsdom does not implement the modal dialog API.
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
      this.open = true;
    };
    HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
      this.open = false;
    };
    await TestBed.configureTestingModule({
      imports: [HotSeatHandoffComponent],
      providers: [{ provide: GameStorageService, useClass: FakeGameStorage }],
    }).compileComponents();
  });

  function startTwoHumanGame(): LocalSessionGateway {
    const gateway = TestBed.inject(LocalSessionGateway);
    const fullState = RiskEngine.createNewGame({
      mapVariant: 'CLASSIC_42',
      players: TWO_HUMANS,
      seed: 5,
    }).getFullState();

    gateway.loadSavedGame({
      id: 'test',
      title: 'test',
      updatedAt: 0,
      turnNumber: 1,
      mapVariant: 'CLASSIC_42',
      activePlayerName: 'Uno',
      playersCount: 2,
      fullState,
    });

    return gateway;
  }

  it('opens a modal dialog that names the next human', async () => {
    startTwoHumanGame();
    const fixture = TestBed.createComponent(HotSeatHandoffComponent);
    await fixture.whenStable();

    const dialog = (fixture.nativeElement as HTMLElement).querySelector('dialog')!;
    expect(dialog.open).toBe(true);
    expect(dialog.textContent).toContain('Uno');
  });

  it('closes after the player confirms', async () => {
    const gateway = startTwoHumanGame();
    const fixture = TestBed.createComponent(HotSeatHandoffComponent);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;

    element.querySelector('button')!.click();
    await fixture.whenStable();

    expect(gateway.hotSeatHandoffPlayer()).toBeNull();
    expect(element.querySelector('dialog')!.open).toBe(false);
  });

  it('reads its title, body and button from the catalog', async () => {
    startTwoHumanGame();
    const fixture = TestBed.createComponent(HotSeatHandoffComponent);
    await fixture.whenStable();
    const dialog = (fixture.nativeElement as HTMLElement).querySelector('dialog')!;

    expect(dialog.querySelector('h2')!.textContent!.trim()).toBe(
      translate('handoff.title', { name: 'Uno' }),
    );
    expect(dialog.querySelector('p')!.textContent!.trim()).toBe(
      translate('handoff.body', { name: 'Uno' }),
    );
    expect(dialog.querySelector('button')!.textContent!.trim()).toBe(
      translate('handoff.confirm', { name: 'Uno' }),
    );
  });
});
