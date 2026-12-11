import { TestBed } from '@angular/core/testing';
import { DieFaceComponent } from './die-face';

describe('DieFaceComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [DieFaceComponent] }).compileComponents();
  });

  async function render(inputs: Record<string, unknown>) {
    const fixture = TestBed.createComponent(DieFaceComponent);
    for (const [name, value] of Object.entries(inputs)) fixture.componentRef.setInput(name, value);
    await fixture.whenStable();

    return fixture.nativeElement as HTMLElement;
  }

  it.each([1, 2, 3, 4, 5, 6])('draws %i pips', async (value) => {
    const element = await render({ value, side: 'attacker' });
    expect(element.querySelectorAll('[data-part="pip"]').length).toBe(value);
    expect(element.querySelector('svg')!.getAttribute('aria-label')).toContain(String(value));
  });

  it('tags side, win and unused for the stylesheet', async () => {
    const element = await render({ value: 6, side: 'defender', win: true, unused: true });
    const svg = element.querySelector('svg')!;
    expect(svg.getAttribute('data-side')).toBe('defender');
    expect(svg.hasAttribute('data-win')).toBe(true);
    expect(svg.hasAttribute('data-unused')).toBe(true);
  });
});
