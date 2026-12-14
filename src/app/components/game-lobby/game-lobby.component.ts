// src/app/components/game-lobby/game-lobby.component.ts
import { Component, computed, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AI_GENERALS } from '@engine/ai/ai-bot';
import { MapVariant } from '@engine/map/map.models';
import { AiGeneralId, GameSettings, MAX_PLAYERS } from '@engine/models/game.models';
import { matchPreset, RULE_PRESETS, RulePresetId } from '@engine/models/rule-presets';
import { GAME_SESSION_GATEWAY } from '@services/gateway/game-session.gateway';
import { SavedGameRecord } from '@services/storage/game-storage.service';
import { LobbySlotInfo } from '@services/network/p2p.models';
import { PwaInstallerService } from '@services/pwa/pwa-installer.service';
import { MessageKey, translate } from '@app/i18n/translate';
import { TranslatePipe } from '@app/i18n/translate.pipe';

/** Seat colors, in order: red, blue, green, yellow, purple, orange, pink, teal. */
const PALETTE = [
  '#ef4444',
  '#3b82f6',
  '#22c55e',
  '#eab308',
  '#a855f7',
  '#f97316',
  '#ec4899',
  '#14b8a6',
];

/** Lobby choices for each GameSettings field (SPEC 4.1), labeled by catalog key. */
const SETTING_OPTIONS = {
  territoryAllocation: [
    { value: 'RANDOM', label: 'settings.territoryAllocation.RANDOM' },
    { value: 'GRAB', label: 'settings.territoryAllocation.GRAB' },
    { value: 'ELECTION', label: 'settings.territoryAllocation.ELECTION' },
  ],
  initialDeployment: [
    { value: 'AUTOMATIC', label: 'settings.initialDeployment.AUTOMATIC' },
    { value: 'MANUAL', label: 'settings.initialDeployment.MANUAL' },
    { value: 'ROUND_ROBIN_3', label: 'settings.initialDeployment.ROUND_ROBIN_3' },
  ],
  deployCap: [
    { value: 'NONE', label: 'settings.deployCap.NONE' },
    { value: 'FRIENDLY_NEIGHBORS', label: 'settings.deployCap.FRIENDLY_NEIGHBORS' },
  ],
  cardTradeMode: [
    { value: 'ASCENDING', label: 'settings.cardTradeMode.ASCENDING' },
    { value: 'FIXED_SET', label: 'settings.cardTradeMode.FIXED_SET' },
  ],
  victoryCondition: [
    { value: 'DOMINATION_100', label: 'settings.victoryCondition.DOMINATION_100' },
    { value: 'DOMINATION_80', label: 'settings.victoryCondition.DOMINATION_80' },
    { value: 'DOMINATION_60', label: 'settings.victoryCondition.DOMINATION_60' },
    { value: 'MISSION', label: 'settings.victoryCondition.MISSION' },
    { value: 'CAPITAL', label: 'settings.victoryCondition.CAPITAL' },
  ],
} as const satisfies {
  [K in keyof GameSettings]: readonly { value: GameSettings[K]; label: MessageKey }[];
};

/** Short map name shown on each save. */
const SAVE_MAP_LABELS: Record<MapVariant, MessageKey> = {
  RISK_II_48: 'lobby.saves.map.RISK_II_48',
  CLASSIC_42: 'lobby.saves.map.CLASSIC_42',
};

/** Player counts of the original board game. */
const ORIGINAL_MIN_PLAYERS = 3;
const ORIGINAL_MAX_PLAYERS = 6;

@Component({
  imports: [CommonModule, FormsModule, TranslatePipe],
  selector: 'app-game-lobby',
  styleUrls: ['./game-lobby.component.scss', './game-lobby-compact.scss'],
  templateUrl: './game-lobby.component.html',
})
/** Lobby: rule presets, match settings, player seats, P2P room and saves. */
export class GameLobbyComponent {
  readonly gateway = inject(GAME_SESSION_GATEWAY);
  readonly pwa = inject(PwaInstallerService);
  readonly generalsList = Object.values(AI_GENERALS);
  readonly maxPlayers = MAX_PLAYERS;
  readonly settingOptions = SETTING_OPTIONS;
  readonly saveMapLabels = SAVE_MAP_LABELS;
  readonly originalPlayerCount = { min: ORIGINAL_MIN_PLAYERS, max: ORIGINAL_MAX_PLAYERS };

  /** The preset the lobby values match, or CUSTOM. */
  readonly activePreset = computed(() =>
    matchPreset(this.gateway.lobbyMapVariant(), this.gateway.lobbySettings()),
  );

  /** Whether RISIKO_CLASSIC runs with a player count the original game does not allow. */
  readonly isPlayerCountUnoriginal = computed(() => {
    const count = this.gateway.lobbySlots().length;

    return (
      this.activePreset() === 'RISIKO_CLASSIC' &&
      (count < ORIGINAL_MIN_PLAYERS || count > ORIGINAL_MAX_PLAYERS)
    );
  });

  myPlayerName = translate('players.commander');
  joinCodeInput = '';
  manualSaveTitle = '';

  /** Sets the map and every setting of a preset in one step. */
  applyPreset(id: RulePresetId): void {
    const preset = RULE_PRESETS[id];

    this.gateway.lobbyMapVariant.set(preset.mapVariant);
    this.gateway.lobbySettings.set({ ...preset.settings });
    this.gateway.broadcastLobbyFromHost();
  }

  setVariant(v: MapVariant): void {
    this.gateway.lobbyMapVariant.set(v);
    this.gateway.broadcastLobbyFromHost();
  }

  addPlayerSlot(isAi: boolean): void {
    const current = this.gateway.lobbySlots();

    if (current.length >= MAX_PLAYERS) {
      return;
    }

    const idx = current.length;
    const color = PALETTE[idx % PALETTE.length];
    const newSlot: LobbySlotInfo = isAi
      ? {
          id: `p${idx + 1}`,
          name: translate('players.ai.CAMPBELL'),
          color,
          isAi: true,
          aiGeneralId: 'CAMPBELL',
        }
      : {
          id: `p${idx + 1}`,
          name: translate('players.numbered', { number: idx + 1 }),
          color,
          isAi: false,
        };

    this.gateway.lobbySlots.set([...current, newSlot]);
    this.gateway.broadcastLobbyFromHost();
  }

  removePlayerSlot(index: number): void {
    const current = this.gateway.lobbySlots();

    if (current.length <= 2) {
      return;
    }

    const filtered = current
      .filter((_, idx) => idx !== index)
      .map((s, idx) => ({ ...s, id: `p${idx + 1}` }));

    this.gateway.lobbySlots.set(filtered);
    this.gateway.broadcastLobbyFromHost();
  }

  onSlotTypeChange(slot: LobbySlotInfo, value: string): void {
    if (value === 'HUMAN') {
      slot.isAi = false;
      delete slot.aiGeneralId;
    } else {
      slot.isAi = true;
      slot.aiGeneralId = value as AiGeneralId;
      slot.assignedClientSecretId = undefined;
      slot.isOnlineConnected = false;
      const gen = AI_GENERALS[slot.aiGeneralId];

      if (gen) {
        slot.name = gen.title.split(' (')[0];
      }
    }

    this.gateway.broadcastLobbyFromHost();
  }

  setSetting<K extends keyof GameSettings>(key: K, value: GameSettings[K]): void {
    this.gateway.lobbySettings.update((settings) => ({ ...settings, [key]: value }));
    this.gateway.broadcastLobbyFromHost();
  }

  /** Replaces the slot list so the color stylesheet sees the new color. */
  setSlotColor(index: number, color: string): void {
    this.gateway.lobbySlots.update((slots) =>
      slots.map((slot, idx) => (idx === index ? { ...slot, color } : slot)),
    );
    this.gateway.broadcastLobbyFromHost();
  }

  onHostLobbyEdited(): void {
    this.gateway.broadcastLobbyFromHost();
  }

  startConfiguredGame(): void {
    const cleanSlots: LobbySlotInfo[] = this.gateway.lobbySlots().map((p, idx) => ({
      ...p,
      id: `p${idx + 1}`,
      name: p.name.trim() || translate('players.numbered', { number: idx + 1 }),
    }));

    this.gateway.lobbySlots.set(cleanSlots);
    this.gateway.broadcastLobbyFromHost();
    this.gateway.startNewGame(this.gateway.lobbyMapVariant(), cleanSlots);
  }

  async saveCurrent(): Promise<void> {
    await this.gateway.saveManualGame(this.manualSaveTitle);
    this.manualSaveTitle = '';
  }
}
