import { buildPlayerColorRules } from './player-color-sheet.service';

describe('buildPlayerColorRules', () => {
  it('maps each player id to a --player-color custom property', () => {
    const css = buildPlayerColorRules('data-player', [
      { id: 'p1', color: '#ef4444' },
      { id: 'p2', color: '#3B82F6' },
    ]);

    expect(css).toBe(
      '[data-player="p1"] { --player-color: #ef4444; }\n' +
        '[data-player="p2"] { --player-color: #3B82F6; }',
    );
  });

  it('drops entries whose color or id could inject CSS', () => {
    const css = buildPlayerColorRules('data-slot', [
      { id: 'p1', color: 'red; } body { display: none' },
      { id: 'p2"] , body { x: y } [a="', color: '#22c55e' },
      { id: 'p3', color: '#abc' },
    ]);

    expect(css).toBe('[data-slot="p3"] { --player-color: #abc; }');
  });
});
