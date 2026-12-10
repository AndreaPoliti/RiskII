// src/app/components/hot-seat-handoff/hot-seat-handoff.component.ts
import { Component, ElementRef, effect, inject, viewChild } from '@angular/core';
import { GAME_SESSION_GATEWAY } from '@services/gateway/game-session.gateway';
import { TranslatePipe } from '@app/i18n/translate.pipe';

@Component({
  imports: [TranslatePipe],
  selector: 'app-hot-seat-handoff',
  styleUrl: './hot-seat-handoff.component.scss',
  templateUrl: './hot-seat-handoff.component.html',
})
/**
 * HotSeat handoff screen: a modal dialog that covers the board, with every hand
 * hidden, until the next human confirms that they hold the device.
 */
export class HotSeatHandoffComponent {
  readonly gateway = inject(GAME_SESSION_GATEWAY);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    effect(() => {
      const dialog = this.dialog().nativeElement;
      const player = this.gateway.hotSeatHandoffPlayer();

      if (player && !dialog.open) {
        dialog.showModal();
      } else if (!player && dialog.open) {
        dialog.close();
      }
    });
  }

  /** Keeps the dialog open on Escape: only the confirm button ends the handoff. */
  preventCancel(event: Event): void {
    event.preventDefault();
  }
}
