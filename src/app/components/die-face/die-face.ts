import { Component, computed, input } from '@angular/core';
import { TranslatePipe } from '@app/i18n/translate.pipe';

/** Pip centers on a 32 unit face: a 3 by 3 grid. */
const GRID = [9, 16, 23];

/** Grid cells (row-major, 0-8) lit for each value. */
const PIPS: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

@Component({
  imports: [TranslatePipe],
  selector: 'app-die-face',
  templateUrl: './die-face.html',
  styleUrl: './die-face.scss',
})
/** A six-sided die drawn in SVG; it tumbles in when it enters the page. */
export class DieFaceComponent {
  readonly value = input.required<number>();
  readonly side = input.required<'attacker' | 'defender'>();
  /** This die won its duel. */
  readonly win = input(false);
  /** This die had no opposing die to duel. */
  readonly unused = input(false);

  readonly pips = computed(() =>
    (PIPS[this.value()] ?? []).map((cell) => ({
      x: GRID[cell % 3],
      y: GRID[Math.floor(cell / 3)],
    })),
  );
}
