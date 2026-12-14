import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MapVariant, TerritoryId } from '@engine/map/map.models';
import { DEFAULT_GAME_SETTINGS, PlayerViewState } from '@engine/models/game.models';
import { RiskEngine } from '@engine/risk-engine';
import { MapCanvasComponent } from './map-canvas';

function viewOf(mapVariant: MapVariant): PlayerViewState {
  return RiskEngine.createNewGame({
    mapVariant,
    players: [
      { id: 'p1', name: 'Uno', color: '#ef4444', isAi: false },
      { id: 'p2', name: 'Due', color: '#3b82f6', isAi: true, aiGeneralId: 'NAPOLEON' },
    ],
    seed: 5,
    settings: DEFAULT_GAME_SETTINGS,
  }).getPlayerView('p1');
}

describe('MapCanvasComponent', () => {
  let fixture: ComponentFixture<MapCanvasComponent>;
  let element: HTMLElement;

  async function render(state: PlayerViewState, inputs: Record<string, unknown> = {}) {
    fixture = TestBed.createComponent(MapCanvasComponent);
    fixture.componentRef.setInput('state', state);
    for (const [name, value] of Object.entries(inputs)) fixture.componentRef.setInput(name, value);
    await fixture.whenStable();
    element = fixture.nativeElement as HTMLElement;
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [MapCanvasComponent] }).compileComponents();
  });

  it('draws one interactive shape per territory of the variant', async () => {
    await render(viewOf('RISK_II_48'));
    expect(element.querySelectorAll('[data-part="territory-node"] path').length).toBe(48);

    await render(viewOf('CLASSIC_42'));
    expect(element.querySelectorAll('[data-part="territory-node"] path').length).toBe(42);
    expect(element.querySelector('[data-part="inert-land"]')!.getAttribute('d')).toMatch(/^M/);
  });

  it('keys each shape with its owner and continent, without inline colors', async () => {
    const state = viewOf('CLASSIC_42');
    await render(state);
    const node = element.querySelector('[data-part="territory-node"][data-territory="brazil"]')!;
    expect(node.getAttribute('data-player')).toBe(state.territories.brazil.ownerId);
    expect(node.getAttribute('data-continent')).toBe('south_america');
    expect(element.querySelectorAll('[fill], [style]').length).toBe(0);
  });

  it('shows the armies on a badge at the anchor', async () => {
    const state = viewOf('CLASSIC_42');
    await render(state);
    const badge = element.querySelector(
      '[data-part="territory-seal"][data-territory="egypt"] [data-part="army-count"]',
    )!;
    expect(badge.textContent!.trim()).toBe(String(state.territories.egypt.armies));
  });

  it('draws sea routes only between neighbors that share no border', async () => {
    await render(viewOf('CLASSIC_42'));
    const routes = [...element.querySelectorAll('[data-part="route-line"]')].map((r) =>
      r.getAttribute('data-route'),
    );
    expect(routes).toContain('brazil--north_africa');
    expect(routes).not.toContain('eastern_united_states--western_united_states');
    expect(
      element.querySelectorAll('[data-route="alaska--kamchatka"][data-wrap-around]').length,
    ).toBe(2);
  });

  it('marks selection and valid targets, and emits clicks', async () => {
    const clicked: TerritoryId[] = [];
    await render(viewOf('CLASSIC_42'), {
      sourceId: 'brazil',
      targetId: 'peru',
      validTargets: new Set<TerritoryId>(['peru', 'venezuela']),
    });
    fixture.componentInstance.territorySelect.subscribe((id) => clicked.push(id));
    const node = (id: string) =>
      element.querySelector(`[data-part="territory-node"][data-territory="${id}"]`)!;

    expect(node('brazil').hasAttribute('data-source')).toBe(true);
    expect(node('peru').hasAttribute('data-target')).toBe(true);
    expect(node('venezuela').hasAttribute('data-valid-target')).toBe(true);
    expect(node('argentina').hasAttribute('data-valid-target')).toBe(false);

    node('argentina').dispatchEvent(new MouseEvent('click'));
    expect(clicked).toEqual(['argentina']);
  });

  it('rings small islands so they stay visible and clickable', async () => {
    await render(viewOf('RISK_II_48'));
    const hawaii = element.querySelector('[data-part="territory-node"][data-territory="hawaii"]')!;
    expect(hawaii.querySelector('[data-part="island-halo"]')).not.toBeNull();
    const brazil = element.querySelector('[data-part="territory-node"][data-territory="brazil"]')!;
    expect(brazil.querySelector('[data-part="island-halo"]')).toBeNull();
  });

  it('tags the svg with the view and each territory with its paint level', async () => {
    const state = viewOf('CLASSIC_42');
    await render(state, { view: 'TROOP_STRENGTH', viewerId: 'p1' });
    expect(element.querySelector('svg')!.getAttribute('data-view')).toBe('TROOP_STRENGTH');
    const levels = [...element.querySelectorAll('[data-part="territory-node"]')].map((n) =>
      n.getAttribute('data-level'),
    );
    expect(levels.every((l) => l !== null && Number(l) >= 0 && Number(l) <= 5)).toBe(true);
  });

  it('shows the continent legend with bonuses in the CONTINENTS view only', async () => {
    await render(viewOf('CLASSIC_42'), { view: 'CONTINENTS' });
    const items = element.querySelectorAll('[data-part="legend"] [data-continent]');
    expect(items.length).toBe(6);
    expect(element.querySelector('[data-part="legend"]')!.textContent).toContain('+7');

    await render(viewOf('CLASSIC_42'), { view: 'POLITICAL' });
    expect(element.querySelector('[data-part="legend"]')).toBeNull();
  });

  it('highlights the cards held by the viewer', async () => {
    const state = viewOf('CLASSIC_42');
    state.players[0].cards = [{ id: 'c1', territoryId: 'egypt', symbol: 'CAVALRY' }];
    await render(state, { view: 'CARDS_HELD', viewerId: 'p1' });
    const egypt = element.querySelector('[data-part="territory-node"][data-territory="egypt"]')!;
    expect(egypt.hasAttribute('data-highlight')).toBe(true);
    expect(element.querySelectorAll('[data-part="territory-node"][data-highlight]').length).toBe(1);
  });

  it('draws a curved arrow from source to target, split in two across the Pacific', async () => {
    await render(viewOf('CLASSIC_42'), { sourceId: 'brazil', targetId: 'north_africa' });
    let arrows = element.querySelectorAll('[data-part="attack-arrow"]');
    expect(arrows.length).toBe(1);
    expect(arrows[0].getAttribute('d')).toContain('Q');
    expect(arrows[0].hasAttribute('data-head')).toBe(true);

    await render(viewOf('CLASSIC_42'), { sourceId: 'alaska', targetId: 'kamchatka' });
    arrows = element.querySelectorAll('[data-part="attack-arrow"]');
    expect(arrows.length).toBe(2);
    expect(element.querySelectorAll('[data-part="attack-arrow"][data-head]').length).toBe(1);
  });

  it('draws no arrow without both ends', async () => {
    await render(viewOf('CLASSIC_42'), { sourceId: 'brazil' });
    expect(element.querySelector('[data-part="attack-arrow"]')).toBeNull();
  });

  describe('zoom and pan', () => {
    const svg = () => element.querySelector('svg')!;
    const viewBox = () => svg().getAttribute('viewBox')!.split(' ').map(Number);
    const zoomButton = (which: 'in' | 'out' | 'reset') =>
      element.querySelector<HTMLButtonElement>(
        `[data-part="zoom-controls"] [data-zoom="${which}"]`,
      )!;
    const node = (id: string) =>
      element.querySelector(`[data-part="territory-node"][data-territory="${id}"]`)!;

    /** A pointer event that bubbles to the svg; jsdom may lack PointerEvent. */
    function pointer(type: string, x: number, y: number, id = 1): Event {
      const event = new MouseEvent(type, { bubbles: true, clientX: x, clientY: y });
      Object.defineProperty(event, 'pointerId', { value: id });

      return event;
    }

    async function renderSized() {
      await render(viewOf('CLASSIC_42'));
      // Half scale on screen: one pixel is two map units
      svg().getBoundingClientRect = () =>
        ({ left: 0, top: 0, width: 600, height: 316, right: 600, bottom: 316 }) as DOMRect;
    }

    async function settle() {
      fixture.detectChanges();
      await fixture.whenStable();
    }

    it('starts on the whole map, with zoom out and reset disabled', async () => {
      await renderSized();
      expect(viewBox()).toEqual([0, 0, 1200, 632]);
      expect(zoomButton('out').disabled).toBe(true);
      expect(zoomButton('reset').disabled).toBe(true);
      expect(zoomButton('in').getAttribute('aria-label')).toBeTruthy();
    });

    it('zooms in on the center with the button and resets to the whole map', async () => {
      await renderSized();
      zoomButton('in').click();
      await settle();
      const [x, y, width, height] = viewBox();
      expect(width).toBeLessThan(1200);
      expect(x + width / 2).toBeCloseTo(600);
      expect(y + height / 2).toBeCloseTo(316);
      expect(zoomButton('reset').disabled).toBe(false);

      zoomButton('reset').click();
      await settle();
      expect(viewBox()).toEqual([0, 0, 1200, 632]);
    });

    it('zooms with the wheel around the cursor', async () => {
      await renderSized();
      const wheel = new WheelEvent('wheel', {
        bubbles: true,
        cancelable: true,
        deltaY: -100,
        clientX: 0,
        clientY: 0,
      });
      svg().dispatchEvent(wheel);
      await settle();
      expect(wheel.defaultPrevented).toBe(true);
      const [x, y, width] = viewBox();
      expect(width).toBeLessThan(1200);
      expect([x, y]).toEqual([0, 0]);
    });

    it('pans with a drag, and the drag does not select a territory', async () => {
      const clicked: TerritoryId[] = [];
      await renderSized();
      fixture.componentInstance.territorySelect.subscribe((id) => clicked.push(id));
      zoomButton('in').click();
      await settle();
      const [x0, y0] = viewBox();

      node('brazil').dispatchEvent(pointer('pointerdown', 300, 150));
      node('brazil').dispatchEvent(pointer('pointermove', 250, 140));
      node('brazil').dispatchEvent(pointer('pointerup', 250, 140));
      node('brazil').dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await settle();

      const [x1, y1] = viewBox();
      expect(x1).toBeGreaterThan(x0);
      expect(y1).toBeGreaterThan(y0);
      expect(clicked).toEqual([]);

      // A plain tap still selects
      node('brazil').dispatchEvent(pointer('pointerdown', 250, 140));
      node('brazil').dispatchEvent(pointer('pointerup', 250, 140));
      node('brazil').dispatchEvent(new MouseEvent('click', { bubbles: true }));
      expect(clicked).toEqual(['brazil']);
    });

    it('zooms with a two-finger pinch', async () => {
      await renderSized();
      svg().dispatchEvent(pointer('pointerdown', 200, 150, 1));
      svg().dispatchEvent(pointer('pointerdown', 400, 150, 2));
      svg().dispatchEvent(pointer('pointermove', 500, 150, 2));
      svg().dispatchEvent(pointer('pointerup', 500, 150, 2));
      svg().dispatchEvent(pointer('pointerup', 200, 150, 1));
      await settle();
      expect(viewBox()[2]).toBeCloseTo(800);
    });
  });
});
