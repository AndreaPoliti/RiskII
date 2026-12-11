import { Component, computed, input, output } from '@angular/core';
import { TerritoryCard } from '@engine/models/game.models';
import { TranslatePipe } from '@app/i18n/translate.pipe';
import { TERRITORY_GEOMETRY } from '@app/map-art/territory-geometry.generated';

/** Margin around the silhouette inside its viewBox, in map units. */
const SILHOUETTE_MARGIN = 3;

@Component({
  imports: [TranslatePipe],
  selector: 'app-territory-card',
  templateUrl: './territory-card.html',
  styleUrl: './territory-card.scss',
})
/** One territory card on paper: silhouette, name, symbol, and the +2 badge when owned. */
export class TerritoryCardComponent {
  readonly card = input.required<TerritoryCard>();
  /** Territory name; null for a joker. */
  readonly name = input<string | null>(null);
  readonly selected = input(false);
  /** The viewer owns the territory: trading this card adds 2 armies there. */
  readonly owned = input(false);

  readonly toggle = output<void>();

  /** Silhouette path and its viewBox, fitted to the territory's bounding box. */
  readonly silhouette = computed(() => {
    const id = this.card().territoryId;

    if (!id) {
      return null;
    }

    const { d, bbox } = TERRITORY_GEOMETRY[id];
    const m = SILHOUETTE_MARGIN;

    return {
      d,
      viewBox: `${bbox.x - m} ${bbox.y - m} ${bbox.width + 2 * m} ${bbox.height + 2 * m}`,
    };
  });
}
