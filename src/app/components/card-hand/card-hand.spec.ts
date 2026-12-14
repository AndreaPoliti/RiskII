import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DEFAULT_GAME_SETTINGS, PlayerViewState, TerritoryCard } from '@engine/models/game.models';
import { RiskEngine } from '@engine/risk-engine';
import { CardHandComponent } from './card-hand';

function viewWithHand(cards: TerritoryCard[]): PlayerViewState {
  const state = RiskEngine.createNewGame({
    mapVariant: 'CLASSIC_42',
    players: [
      { id: 'p1', name: 'Uno', color: '#ef4444', isAi: false },
      { id: 'p2', name: 'Due', color: '#3b82f6', isAi: false },
    ],
    seed: 5,
    settings: DEFAULT_GAME_SETTINGS,
  }).getPlayerView('p1');
  state.players[0].cards = cards;

  return state;
}

const HAND: TerritoryCard[] = [
  { id: 'a', territoryId: 'brazil', symbol: 'INFANTRY' },
  { id: 'b', territoryId: 'peru', symbol: 'INFANTRY' },
  { id: 'c', territoryId: 'egypt', symbol: 'CAVALRY' },
  { id: 'd', territoryId: 'siam', symbol: 'INFANTRY' },
];

describe('CardHandComponent', () => {
  let fixture: ComponentFixture<CardHandComponent>;
  let element: HTMLElement;
  let traded: [string, string, string][];

  async function render(canTrade = true, cards = HAND) {
    fixture = TestBed.createComponent(CardHandComponent);
    fixture.componentRef.setInput('state', viewWithHand(cards));
    fixture.componentRef.setInput('viewerId', 'p1');
    fixture.componentRef.setInput('canTrade', canTrade);
    traded = [];
    fixture.componentInstance.trade.subscribe((ids) => traded.push(ids));
    await fixture.whenStable();
    element = fixture.nativeElement as HTMLElement;
  }

  const card = (id: string) =>
    element.querySelector<HTMLButtonElement>(`[data-card="${id}"] button`)!;
  const tradeButton = () => element.querySelector<HTMLButtonElement>('[data-part="trade-set"]')!;
  const click = async (...ids: string[]) => {
    for (const id of ids) card(id).click();
    await fixture.whenStable();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [CardHandComponent] }).compileComponents();
  });

  it('lays out one card per card in the hand', async () => {
    await render();
    expect(element.querySelectorAll('[data-part="territory-card"]').length).toBe(4);
  });

  it('caps the selection at three cards and toggles on a second click', async () => {
    await render();
    await click('a', 'b', 'c', 'd');
    expect(fixture.componentInstance.selection()).toEqual(['a', 'b', 'c']);
    await click('b');
    expect(fixture.componentInstance.selection()).toEqual(['a', 'c']);
  });

  it('enables the trade only for a valid set and shows its value', async () => {
    await render();
    await click('a', 'b', 'c');
    expect(tradeButton().disabled).toBe(true);

    await click('c', 'd');
    expect(tradeButton().disabled).toBe(false);
    expect(tradeButton().textContent).toContain('+4');
  });

  it('emits the chosen ids and clears the selection', async () => {
    await render();
    await click('a', 'b', 'd');
    tradeButton().click();
    await fixture.whenStable();
    expect(traded).toEqual([['a', 'b', 'd']]);
    expect(fixture.componentInstance.selection()).toEqual([]);
  });

  it('keeps the trade disabled when trading is not allowed now', async () => {
    await render(false);
    await click('a', 'b', 'd');
    expect(tradeButton().disabled).toBe(true);
  });

  describe('collapsible tray', () => {
    const tray = () => element.querySelector<HTMLDetailsElement>('details[data-part="card-hand"]')!;
    const original = window.matchMedia;

    afterEach(() => {
      window.matchMedia = original;
    });

    it('starts open on a wide screen, titled in its summary', async () => {
      window.matchMedia = (() => ({ matches: false })) as unknown as typeof window.matchMedia;
      await render();
      expect(tray().open).toBe(true);
      expect(tray().querySelector('summary')!.textContent).toContain('4');
    });

    it('starts closed on a compact screen, so the map stays visible', async () => {
      window.matchMedia = (() => ({ matches: true })) as unknown as typeof window.matchMedia;
      await render();
      expect(tray().open).toBe(false);
    });
  });
});
