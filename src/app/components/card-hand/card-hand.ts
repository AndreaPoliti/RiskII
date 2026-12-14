import { Component, computed, input, linkedSignal, output } from '@angular/core';
import { buildMapGraph } from '@engine/map/map-graph.helper';
import { PlayerViewState, TerritoryCard } from '@engine/models/game.models';
import { getCardTradeBonus, isValidCardSet } from '@engine/rules/cards.helper';
import { TranslatePipe } from '@app/i18n/translate.pipe';
import { isCompactScreen } from '@services/ui/compact-screen';
import { TerritoryCardComponent } from '../territory-card/territory-card';

/** Cards in a trade set. */
const SET_SIZE = 3;

type CardTriple = [TerritoryCard, TerritoryCard, TerritoryCard];

@Component({
  imports: [TerritoryCardComponent, TranslatePipe],
  selector: 'app-card-hand',
  templateUrl: './card-hand.html',
  styleUrl: './card-hand.scss',
})
/** The viewer's hand: pick three cards, see the set's value, trade it. */
export class CardHandComponent {
  readonly state = input.required<PlayerViewState>();
  /** Whose hand is shown: the local viewer. */
  readonly viewerId = input.required<string>();
  /** DEPLOY on the viewer's own turn, with no set traded yet this turn (D7). */
  readonly canTrade = input(false);

  readonly trade = output<[string, string, string]>();

  /** Folded on a phone so the map stays in view; the player opens it from its title. */
  readonly startsOpen = !isCompactScreen();

  readonly graph = computed(() => buildMapGraph(this.state().mapVariant));

  readonly cards = computed(
    () => this.state().players.find((p) => p.id === this.viewerId())?.cards ?? [],
  );

  /** Ids of the picked cards, in click order; cards that leave the hand drop out. */
  readonly selection = linkedSignal<TerritoryCard[], string[]>({
    source: this.cards,
    computation: (cards, previous) =>
      (previous?.value ?? []).filter((id) => cards.some((c) => c.id === id)),
  });

  readonly selectedCards = computed(() =>
    this.selection()
      .map((id) => this.cards().find((c) => c.id === id))
      .filter((c): c is TerritoryCard => !!c),
  );

  readonly isValidSet = computed(() => {
    const picked = this.selectedCards();

    return (
      picked.length === SET_SIZE &&
      isValidCardSet(picked as CardTriple, this.state().settings.cardTradeMode)
    );
  });

  /** Armies the picked set is worth, once it is a valid set. */
  readonly setValue = computed(() =>
    this.isValidSet()
      ? getCardTradeBonus(
          this.state().settings.cardTradeMode,
          this.state().cardTradesCount,
          this.selectedCards(),
        )
      : null,
  );

  isSelected(cardId: string): boolean {
    return this.selection().includes(cardId);
  }

  isOwned(card: TerritoryCard): boolean {
    return (
      !!card.territoryId && this.state().territories[card.territoryId]?.ownerId === this.viewerId()
    );
  }

  nameOf(card: TerritoryCard): string | null {
    return card.territoryId ? (this.graph().territories[card.territoryId]?.name ?? null) : null;
  }

  toggle(cardId: string): void {
    const current = this.selection();

    if (current.includes(cardId)) {
      this.selection.set(current.filter((id) => id !== cardId));
    } else if (current.length < SET_SIZE) {
      this.selection.set([...current, cardId]);
    }
  }

  confirmTrade(): void {
    const [a, b, c] = this.selection();

    if (!this.canTrade() || !this.isValidSet()) {
      return;
    }

    this.trade.emit([a, b, c]);
    this.selection.set([]);
  }
}
