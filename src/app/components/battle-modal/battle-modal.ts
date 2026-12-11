import { Component, computed, input, linkedSignal, output } from '@angular/core';
import { buildMapGraph } from '@engine/map/map-graph.helper';
import { TerritoryId } from '@engine/map/map.models';
import { CombatReport, PlayerViewState } from '@engine/models/game.models';
import { TranslatePipe } from '@app/i18n/translate.pipe';
import { DieFaceComponent } from '../die-face/die-face';

@Component({
  imports: [DieFaceComponent, TranslatePipe],
  selector: 'app-battle-modal',
  templateUrl: './battle-modal.html',
  styleUrls: ['./battle-modal.scss', './battle-modal-dice.scss'],
})
/** Battle report: the two generals, the dice duel by duel, and the next move. */
export class BattleModalComponent {
  readonly report = input.required<CombatReport>();
  readonly state = input.required<PlayerViewState>();
  /** The local player is the one acting now. */
  readonly canAct = input(false);

  readonly continueAttack = output<'SINGLE' | 'BLITZ'>();
  readonly occupy = output<number>();
  readonly dismiss = output<void>();

  readonly graph = computed(() => buildMapGraph(this.state().mapVariant));

  /** The pending occupation after a conquest, while the phase asks for it. */
  readonly occupation = computed(() => {
    const s = this.state();

    return s.phase === 'OCCUPY' ? (s.pendingOccupation ?? null) : null;
  });

  /** Extra armies that follow the conquest; starts at the most allowed. */
  readonly occupyAmount = linkedSignal(() => this.occupation()?.maxArmies ?? 0);

  /** The fight is still open: ATTACK phase, no conquest, and armies left to roll. */
  readonly canKeepAttacking = computed(() => {
    const s = this.state();
    const r = this.report();

    return s.phase === 'ATTACK' && !r.conquered && (s.territories[r.fromId]?.armies ?? 0) >= 2;
  });

  territoryName(id: TerritoryId): string {
    return this.graph().territories[id]?.name ?? id;
  }

  playerName(playerId: string): string {
    return this.state().players.find((p) => p.id === playerId)?.name ?? playerId;
  }

  /** Whether die i of this side won its duel. */
  duelWon(i: number, side: 'attacker' | 'defender'): boolean {
    const duel = this.report().diceDuels[i];

    return !!duel && duel.attackerWon === (side === 'attacker');
  }

  onOccupyInput(event: Event): void {
    const max = this.occupation()?.maxArmies ?? 0;
    const value = Math.floor(Number((event.target as HTMLInputElement).value) || 0);

    this.occupyAmount.set(Math.max(0, Math.min(value, max)));
  }
}
