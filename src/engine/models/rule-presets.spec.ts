import { DEFAULT_GAME_SETTINGS } from './game.models';
import { matchPreset, RULE_PRESETS } from './rule-presets';

describe('RULE_PRESETS', () => {
  it('defines RISIKO_CLASSIC with the original board game rules', () => {
    expect(RULE_PRESETS.RISIKO_CLASSIC).toEqual({
      mapVariant: 'CLASSIC_42',
      settings: {
        territoryAllocation: 'RANDOM',
        initialDeployment: 'ROUND_ROBIN_3',
        deployCap: 'NONE',
        cardTradeMode: 'FIXED_SET',
        victoryCondition: 'MISSION',
      },
    });
  });

  it('defines HOUSE with the defaults that older saves load with', () => {
    expect(RULE_PRESETS.HOUSE).toEqual({
      mapVariant: 'RISK_II_48',
      settings: DEFAULT_GAME_SETTINGS,
    });
  });
});

describe('matchPreset', () => {
  it('recognizes each preset', () => {
    expect(matchPreset('CLASSIC_42', RULE_PRESETS.RISIKO_CLASSIC.settings)).toBe('RISIKO_CLASSIC');
    expect(matchPreset('RISK_II_48', RULE_PRESETS.HOUSE.settings)).toBe('HOUSE');
  });

  it('returns CUSTOM when one value differs from every preset', () => {
    const settings = { ...RULE_PRESETS.RISIKO_CLASSIC.settings, deployCap: 'FRIENDLY_NEIGHBORS' as const };

    expect(matchPreset('CLASSIC_42', settings)).toBe('CUSTOM');
    expect(matchPreset('RISK_II_48', RULE_PRESETS.RISIKO_CLASSIC.settings)).toBe('CUSTOM');
  });
});
