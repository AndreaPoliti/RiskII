# Pending: Offer Risiko! classic and house rule presets and align the shared rules with the original game

- **Date**: 2026-12-10
- **Status**: accepted
- **Supersedes**: [007]
- **Tags**: game-rules, spec, engine, schema
- **Author**: Andrea Politi <andreapoliti20@gmail.com>

## Context

RISIKO-ALIGNMENT.md compared every feature with the original Risiko! rulebook and recorded decisions D1 to D20. ADR 006 and ADR 007 had fixed house rules for every match: a connected-empire reinforcement term, a 1 + friendly neighbors deploy cap, a forced trade at 5 cards with a return to DEPLOY after inheriting 6, end-of-turn domination checks and a CLAIM_MISSION_VICTORY command. Players wanted to play the original game and keep the house variant.

## Decision

Rule presets are lobby data, not an engine field: RULE_PRESETS in src/engine/models/rule-presets.ts holds RISIKO_CLASSIC (CLASSIC_42, RANDOM, ROUND_ROBIN_3, deployCap NONE, FIXED_SET, MISSION) and HOUSE (RISK_II_48, DEFAULT_GAME_SETTINGS), and matchPreset returns CUSTOM otherwise. The lobby starts from RISIKO_CLASSIC; DEFAULT_GAME_SETTINGS keeps the house values so old saves keep their rules. New settings: deployCap NONE or FRIENDLY_NEIGHBORS, and initialDeployment ROUND_ROBIN_3 (3 armies per step, setupPlacedThisTurn). For every preset: reinforcements max(1, floor(owned / 3)) plus continents; FIXED_SET pays artillery 4, infantry 6, cavalry 8, mixed 10, joker with two equal 12, and refuses other joker sets; one set per turn (setTradedThisTurn); no forced trade; inherited cards wait for the next turn; the first player comes from a PRNG stream seeded with seed ^ 0x5f3759df, stored in firstPlayerIndex, so the main stream is untouched, and RANDOM deals the territories in turn order from that player; dispatch calls findWinner after every successful command outside the setup, active player first, and CLAIM_MISSION_VICTORY is removed. The single-source tactical move, defender up to 3 dice and the per-card +2 bonus of ADR 006 and 007 stay.

## Consequences

Positive: the original game and the house variant are both playable from one engine, each rule is a single setting, SPEC 4.1, 5.1 and 5.2.4 match the code, and AI-only matches reach GAME_OVER under both presets. Negative: old saves change behavior where the shared rules changed (formula, one set per turn, no forced trade, immediate victory); FullGameState gains three fields that older saves fill with defaults; tests that assumed player 0 moves first had to pin the seed.

## What would end this

Players need a rule to differ between presets that is now shared, such as the forced trade or end-of-turn domination, or a third preset needs engine-side behavior that settings cannot express.

## Alternatives Considered

1. Add a ruleset field to GameSettings that the engine switches on
1. Keep ADR 006 and 007 rules as the only rules
1. Make every shared change (formula, one set per turn, immediate victory) a separate setting
