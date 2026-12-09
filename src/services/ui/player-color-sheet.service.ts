// src/services/ui/player-color-sheet.service.ts
import { DOCUMENT, Injectable, effect, inject } from '@angular/core';
import { GAME_SESSION_GATEWAY } from '@services/gateway/game-session.gateway';

/** One colored participant: a player in the match or a slot in the lobby. */
export interface PlayerColorEntry {
  id: string;
  color: string;
}

const SAFE_ID = /^[\w-]+$/;
const HEX_COLOR = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

/**
 * Builds one `[attribute="id"] { --player-color: ... }` rule per entry.
 * Colors and ids reach the host from P2P peers, so anything that is not a
 * plain id and a hex color is dropped instead of being written into CSS.
 */
export function buildPlayerColorRules(
  attribute: 'data-player' | 'data-slot',
  entries: readonly PlayerColorEntry[],
): string {
  return entries
    .filter((entry) => SAFE_ID.test(entry.id) && HEX_COLOR.test(entry.color))
    .map((entry) => `[${attribute}="${entry.id}"] { --player-color: ${entry.color}; }`)
    .join('\n');
}

/**
 * Publishes player colors as CSS custom properties through a constructable
 * stylesheet, so templates tag elements with `data-player` / `data-slot`
 * and never bind inline styles.
 */
@Injectable({ providedIn: 'root' })
export class PlayerColorSheetService {
  private readonly document = inject(DOCUMENT);
  private readonly gateway = inject(GAME_SESSION_GATEWAY);

  constructor() {
    if (!('adoptedStyleSheets' in this.document)) {
      return;
    }

    const sheet = new CSSStyleSheet();

    this.document.adoptedStyleSheets = [...this.document.adoptedStyleSheets, sheet];
    effect(() => {
      const players = this.gateway.state()?.players ?? [];
      const slots = this.gateway.lobbySlots();

      sheet.replaceSync(
        `${buildPlayerColorRules('data-player', players)}\n${buildPlayerColorRules('data-slot', slots)}`,
      );
    });
  }
}
