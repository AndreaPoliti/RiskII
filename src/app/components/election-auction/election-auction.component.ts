// src/app/components/election-auction/election-auction.component.ts
import { Component, computed, inject } from '@angular/core';
import { buildMapGraph } from '@engine/map/map-graph.helper';
import { GAME_SESSION_GATEWAY } from '@services/gateway/game-session.gateway';
import { TranslatePipe } from '@app/i18n/translate.pipe';

@Component({
  imports: [TranslatePipe],
  selector: 'app-election-auction',
  styleUrl: './election-auction.component.scss',
  templateUrl: './election-auction.component.html',
})
/**
 * ELECTION allocation: the open auction of one territory at a time.
 * Everyone sees the high bid; each human raises by 5 or 10 points.
 */
export class ElectionAuctionComponent {
  readonly gateway = inject(GAME_SESSION_GATEWAY);

  readonly auction = computed(() => this.gateway.state().auction);
  readonly players = computed(() => this.gateway.state().players.filter((p) => !p.isEliminated));

  readonly lotName = computed(() => {
    const lot = this.auction()?.currentTerritoryId;

    return lot
      ? (buildMapGraph(this.gateway.state().mapVariant).territories[lot]?.name ?? lot)
      : '';
  });

  readonly highBidder = computed(() => {
    const bidderId = this.auction()?.highBidderId;

    return this.players().find((p) => p.id === bidderId) ?? null;
  });

  /** Who bids from this screen: every human offline, else the local seat only. */
  readonly localBidders = computed(() => {
    const humans = this.players().filter((p) => !p.isAi);

    if (this.gateway.networkMode() === 'OFFLINE') {
      return humans;
    }

    return humans.filter((p) => p.id === this.gateway.localPlayerId());
  });

  budgetOf(playerId: string): number {
    return this.auction()?.budgets[playerId] ?? 0;
  }

  canRaise(playerId: string, raise: 5 | 10): boolean {
    const auction = this.auction();

    return (
      auction !== null &&
      auction.highBidderId !== playerId &&
      auction.highBid + raise <= this.budgetOf(playerId)
    );
  }

  raise(playerId: string, raise: 5 | 10): void {
    this.gateway.dispatch({ type: 'PLACE_BID', playerId, raise });
  }
}
