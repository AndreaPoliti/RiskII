import { ComponentFixture, TestBed } from '@angular/core/testing';
import { RULE_PRESETS } from '@engine/models/rule-presets';
import { LocalSessionGateway } from '@services/gateway/local-session.gateway';
import { GameStorageService } from '@services/storage/game-storage.service';
import { FakeGameStorage } from '@services/storage/fake-game-storage';
import { translate } from '@app/i18n/translate';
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
    expect(element.querySelectorAll('[data-part="settings"] select').length).toBe(5);
  });

  it('accepts up to 8 seats', async () => {
    const fixture = TestBed.createComponent(GameLobbyComponent);
    await fixture.whenStable();
    for (let i = 0; i < 6; i++) fixture.componentInstance.addPlayerSlot(true);

    expect(fixture.componentInstance.gateway.lobbySlots().length).toBe(8);
  });
});

describe('GameLobbyComponent rule presets', () => {
  beforeEach(async () => {
    window.matchMedia ??= () => ({ matches: false }) as MediaQueryList;
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [GameLobbyComponent],
      providers: [{ provide: GameStorageService, useClass: FakeGameStorage }],
    }).compileComponents();
  });

  async function render() {
    const fixture = TestBed.createComponent(GameLobbyComponent);
    await fixture.whenStable();

    return { fixture, element: fixture.nativeElement as HTMLElement };
  }

  const checkedPreset = (element: HTMLElement) =>
    element.querySelector<HTMLInputElement>('input[name="rulePreset"]:checked')?.value;

  it('starts from RISIKO_CLASSIC (D19)', async () => {
    const { fixture, element } = await render();
    const gateway = fixture.componentInstance.gateway;

    expect(gateway.lobbyMapVariant()).toBe(RULE_PRESETS.RISIKO_CLASSIC.mapVariant);
    expect(gateway.lobbySettings()).toEqual(RULE_PRESETS.RISIKO_CLASSIC.settings);
    expect(checkedPreset(element)).toBe('RISIKO_CLASSIC');
  });

  it('applies the house preset in one step', async () => {
    const { fixture, element } = await render();
    const house = element.querySelector<HTMLInputElement>('input[name="rulePreset"][value="HOUSE"]')!;

    house.click();
    await fixture.whenStable();

    const gateway = fixture.componentInstance.gateway;
    expect(gateway.lobbyMapVariant()).toBe(RULE_PRESETS.HOUSE.mapVariant);
    expect(gateway.lobbySettings()).toEqual(RULE_PRESETS.HOUSE.settings);
    expect(checkedPreset(element)).toBe('HOUSE');
  });

  it('shows a read-only Custom state when the values match no preset', async () => {
    const { fixture, element } = await render();

    fixture.componentInstance.setSetting('deployCap', 'FRIENDLY_NEIGHBORS');
    await fixture.whenStable();

    const custom = element.querySelector<HTMLInputElement>('input[name="rulePreset"][value="CUSTOM"]')!;
    expect(checkedPreset(element)).toBe('CUSTOM');
    expect(custom.disabled).toBe(true);
  });

  it('keeps map and settings in the advanced panel', async () => {
    const { element } = await render();
    const advanced = element.querySelector('details[data-part="advanced"]')!;

    expect(advanced.querySelector('summary')).not.toBeNull();
    expect(advanced.querySelectorAll('[data-part="variant-option"]').length).toBe(2);
    for (const name of [
      'territoryAllocation',
      'initialDeployment',
      'deployCap',
      'cardTradeMode',
      'victoryCondition',
    ]) {
      expect(advanced.querySelector(`select[name="${name}"]`)).not.toBeNull();
    }
  });

  it('notes a player count the original game does not allow', async () => {
    const { fixture, element } = await render();
    const component = fixture.componentInstance;
    const note = () => element.querySelector('[data-part="preset-note"]');

    component.gateway.lobbySlots.set(component.gateway.lobbySlots().slice(0, 3));
    await fixture.whenStable();
    expect(note()).toBeNull();

    component.removePlayerSlot(2);
    await fixture.whenStable();
    expect(note()?.textContent?.trim()).toBe(
      translate('lobby.presets.playerCountNote', { min: 3, max: 6 }),
    );

    component.applyPreset('HOUSE');
    await fixture.whenStable();
    expect(note()).toBeNull();
  });

  it('shows the presets read-only to guests', async () => {
    const { fixture, element } = await render();

    TestBed.inject(LocalSessionGateway).networkMode.set('GUEST');
    await fixture.whenStable();

    expect(element.querySelector<HTMLFieldSetElement>('fieldset[data-part="presets"]')!.disabled).toBe(
      true,
    );
  });
});

describe('GameLobbyComponent text', () => {
  beforeEach(async () => {
    window.matchMedia ??= () => ({ matches: false }) as MediaQueryList;
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [GameLobbyComponent],
      providers: [{ provide: GameStorageService, useClass: FakeGameStorage }],
    }).compileComponents();
  });

  it('reads its headings, preset names and option labels from the catalog', async () => {
    const fixture = TestBed.createComponent(GameLobbyComponent);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const presetLabel = (id: string) =>
      element.querySelector(`label[for="preset-${id}"]`)!.textContent!.trim();
    const victoryOptions = [
      ...element.querySelectorAll<HTMLOptionElement>('select[name="victoryCondition"] option'),
    ].map((option) => option.textContent!.trim());

    expect(element.querySelector('h2')!.textContent!.trim()).toBe(translate('lobby.title'));
    expect(presetLabel('RISIKO_CLASSIC')).toBe(translate('lobby.presets.RISIKO_CLASSIC'));
    expect(presetLabel('HOUSE')).toBe(translate('lobby.presets.HOUSE'));
    expect(presetLabel('CUSTOM')).toBe(translate('lobby.presets.CUSTOM'));
    expect(victoryOptions).toContain(translate('settings.victoryCondition.MISSION'));
    expect(element.querySelector('details summary')!.textContent!.trim()).toBe(
      translate('lobby.advanced'),
    );
  });

  it('names new human seats from the catalog', async () => {
    const fixture = TestBed.createComponent(GameLobbyComponent);
    await fixture.whenStable();
    const gateway = fixture.componentInstance.gateway;

    gateway.lobbySlots.set(gateway.lobbySlots().slice(0, 2));
    fixture.componentInstance.addPlayerSlot(false);

    expect(gateway.lobbySlots()[2].name).toBe(translate('players.numbered', { number: 3 }));
  });
});
