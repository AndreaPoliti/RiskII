// src/engine/models/rule-presets.ts
import { MapVariant } from '@engine/map/map.models';
import { DEFAULT_GAME_SETTINGS, GameSettings } from './game.models';

/** A named set of rules the lobby can apply in one step. */
export interface RulePreset {
  mapVariant: MapVariant;
  settings: GameSettings;
}

/** Preset ids, or CUSTOM when the lobby values match no preset. */
export type RulePresetId = 'RISIKO_CLASSIC' | 'HOUSE';
export type RulePresetMatch = RulePresetId | 'CUSTOM';

/**
 * Lobby presets (RISIKO-ALIGNMENT.md, D1). RISIKO_CLASSIC follows the original board game.
 * HOUSE keeps the defaults that older saves load with.
 */
export const RULE_PRESETS: Readonly<Record<RulePresetId, RulePreset>> = {
  RISIKO_CLASSIC: {
    mapVariant: 'CLASSIC_42',
    settings: {
      territoryAllocation: 'RANDOM',
      initialDeployment: 'ROUND_ROBIN_3',
      deployCap: 'NONE',
      cardTradeMode: 'FIXED_SET',
      victoryCondition: 'MISSION',
    },
  },
  HOUSE: {
    mapVariant: 'RISK_II_48',
    settings: DEFAULT_GAME_SETTINGS,
  },
};

/** The preset whose map and settings all equal the given ones, or CUSTOM. */
export function matchPreset(mapVariant: MapVariant, settings: GameSettings): RulePresetMatch {
  const keys = Object.keys(DEFAULT_GAME_SETTINGS) as (keyof GameSettings)[];
  const ids = Object.keys(RULE_PRESETS) as RulePresetId[];
  const match = ids.find((id) => {
    const preset = RULE_PRESETS[id];

    return (
      preset.mapVariant === mapVariant && keys.every((key) => preset.settings[key] === settings[key])
    );
  });

  return match ?? 'CUSTOM';
}
