import { Component, computed, inject, model } from '@angular/core';
import { findValidCardSetInHand, getCardTradeBonus } from '@engine/rules/cards.helper';
import { GAME_SESSION_GATEWAY } from '@services/gateway/game-session.gateway';
import { TranslatePipe } from '@app/i18n/translate.pipe';
import { MAP_VIEWS, MapView } from '@app/map-art/map-view-paint';
import { MAP_VIEW_LABELS, PHASE_LABELS, VICTORY_LABELS } from './hud-labels';

@Component({
  imports: [TranslatePipe],
  selector: 'app-hud',
  templateUrl: './hud.html',
  styleUrl: './hud.scss',
})
/** Top bar: turn, phase, next trade, victory goal, players, map view switch and the lobby button. */
export class HudComponent {
  readonly gateway = inject(GAME_SESSION_GATEWAY);
  readonly gameState = this.gateway.state;
  readonly phaseLabels = PHASE_LABELS;
  readonly mapViews = MAP_VIEWS;
  readonly mapViewLabels = MAP_VIEW_LABELS;

  /** The map view, bound two-way by the board. */
  readonly mapView = model<MapView>('POLITICAL');

  readonly victoryLabel = computed(
    () => VICTORY_LABELS[this.gameState().settings.victoryCondition],
  );

  /** Armies of the next trade; FIXED_SET values the set the active player holds. */
  readonly nextTradeBonus = computed(() => {
    const s = this.gameState();
    const set = findValidCardSetInHand(this.gateway.activePlayer().cards, s.settings.cardTradeMode);

    return getCardTradeBonus(s.settings.cardTradeMode, s.cardTradesCount, set ?? []);
  });

  /** Territories owned per player id. */
  readonly ownedCounts = computed(() => {
    const counts = new Map<string, number>();

    for (const t of Object.values(this.gameState().territories)) {
      if (t.ownerId) counts.set(t.ownerId, (counts.get(t.ownerId) ?? 0) + 1);
    }

    return counts;
  });
}
