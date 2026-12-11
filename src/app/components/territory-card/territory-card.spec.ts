import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TerritoryCard } from '@engine/models/game.models';
import { TerritoryCardComponent } from './territory-card';

describe('TerritoryCardComponent', () => {
  let fixture: ComponentFixture<TerritoryCardComponent>;
  let element: HTMLElement;

  async function render(card: TerritoryCard, inputs: Record<string, unknown> = {}) {
    fixture = TestBed.createComponent(TerritoryCardComponent);
    fixture.componentRef.setInput('card', card);
    for (const [name, value] of Object.entries(inputs)) fixture.componentRef.setInput(name, value);
    await fixture.whenStable();
    element = fixture.nativeElement as HTMLElement;
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [TerritoryCardComponent] }).compileComponents();
  });

  it('shows the territory silhouette, its name and the symbol', async () => {
    await render({ id: 'c1', territoryId: 'brazil', symbol: 'CAVALRY' }, { name: 'Brasile' });
    const button = element.querySelector('button[data-part="territory-card"]')!;
    expect(button.getAttribute('data-symbol')).toBe('CAVALRY');
    expect(element.querySelector('[data-part="silhouette"] path')!.getAttribute('d')).toMatch(/^M/);
    expect(element.querySelector('[data-part="card-symbol"]')).not.toBeNull();
    expect(button.textContent).toContain('Brasile');
  });

  it('draws a joker without a silhouette', async () => {
    await render({ id: 'w1', territoryId: null, symbol: 'WILD' });
    expect(element.querySelector('[data-part="silhouette"]')).toBeNull();
    expect(element.querySelector('button')!.getAttribute('data-symbol')).toBe('WILD');
  });

  it('reflects selection with aria-pressed and the +2 badge when owned', async () => {
    await render(
      { id: 'c1', territoryId: 'egypt', symbol: 'INFANTRY' },
      { name: 'Egitto', selected: true, owned: true },
    );
    expect(element.querySelector('button')!.getAttribute('aria-pressed')).toBe('true');
    expect(element.querySelector('[data-part="owned-badge"]')!.textContent).toContain('+2');
  });

  it('emits toggle on click', async () => {
    await render({ id: 'c1', territoryId: 'egypt', symbol: 'INFANTRY' });
    let toggled = 0;
    fixture.componentInstance.toggle.subscribe(() => toggled++);
    element.querySelector('button')!.click();
    expect(toggled).toBe(1);
  });
});
