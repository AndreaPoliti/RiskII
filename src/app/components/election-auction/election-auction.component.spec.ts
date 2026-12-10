import { TestBed } from '@angular/core/testing';
import { DEFAULT_GAME_SETTINGS, PlayerConfig } from '@engine/models/game.models';
import { LocalSessionGateway } from '@services/gateway/local-session.gateway';
import { GameStorageService } from '@services/storage/game-storage.service';
import { FakeGameStorage } from '@services/storage/fake-game-storage';
import { translate } from '@app/i18n/translate';
import { ElectionAuctionComponent } from './election-auction.component';

const TWO_HUMANS: PlayerConfig[] = [
  { id: 'p1', name: 'Uno', color: '#ef4444', isAi: false },
  { id: 'p2', name: 'Due', color: '#3b82f6', isAi: false },
];

describe('ElectionAuctionComponent', () => {
  beforeEach(async () => {
    localStorage.clear();
    vi.useFakeTimers();
    await TestBed.configureTestingModule({
      imports: [ElectionAuctionComponent],
      providers: [{ provide: GameStorageService, useClass: FakeGameStorage }],
    }).compileComponents();
  });
  afterEach(() => vi.useRealTimers());

  async function render() {
    const gateway = TestBed.inject(LocalSessionGateway);
    gateway.lobbySettings.set({ ...DEFAULT_GAME_SETTINGS, territoryAllocation: 'ELECTION' });
    gateway.startNewGame('CLASSIC_42', TWO_HUMANS);
    const fixture = TestBed.createComponent(ElectionAuctionComponent);
    fixture.detectChanges(); // fake timers hold the zoneless scheduler
    return { gateway, fixture, element: fixture.nativeElement as HTMLElement };
  }

  it('shows the lot on sale and one bid row per human at this screen', async () => {
    const { gateway, element } = await render();
    const lot = gateway.state().auction!.currentTerritoryId;

    expect(element.querySelector('[data-part="lot"]')!.getAttribute('data-territory')).toBe(lot);
    expect(element.querySelectorAll('[data-part="bidder"]').length).toBe(2);
  });

  it('raises the bid for the chosen player', async () => {
    const { gateway, fixture, element } = await render();
    const p2Raise = element.querySelector<HTMLButtonElement>(
      '[data-part="bidder"][data-player="p2"] button[data-raise="10"]',
    )!;

    p2Raise.click();
    fixture.detectChanges(); // fake timers hold the zoneless scheduler

    expect(gateway.state().auction!.highBid).toBe(10);
    expect(gateway.state().auction!.highBidderId).toBe('p2');
  });

  it('renders no class or style attributes', async () => {
    const { element } = await render();
    expect(element.querySelectorAll('[class]').length).toBe(0);
    expect(element.querySelectorAll('[style]').length).toBe(0);
  });

  it('reads its labels from the catalog', async () => {
    const { gateway, element } = await render();
    const auction = gateway.state().auction!;
    const budget = auction.budgets['p1'];

    expect(element.querySelector('h3')!.textContent!.trim()).toBe(translate('auction.title'));
    expect(element.querySelector('[data-part="lots-left"]')!.textContent!.trim()).toBe(
      translate('auction.lotsLeft', { count: auction.queue.length + 1 }),
    );
    expect(element.querySelector('[data-part="lot"]')!.textContent).toContain(
      translate('auction.noBids'),
    );
    expect(element.querySelector('[data-part="budget"]')!.textContent!.trim()).toBe(
      translate('auction.points', { count: budget }),
    );
    expect(element.querySelector('[data-part="budgets"]')!.getAttribute('aria-label')).toBe(
      translate('auction.budgetsLabel'),
    );
  });
});
