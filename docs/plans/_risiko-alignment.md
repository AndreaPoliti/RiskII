# Risiko! alignment: presets and rule changes

Status: `done`

Source: the decision log D1 to D20 of [RISIKO-ALIGNMENT.md](../RISIKO-ALIGNMENT.md).
Each engine change starts with a failing Vitest test. The engine stays pure and deterministic.
Frontend tasks go through rule-mcp first: zero CSS classes, zero inline styles, semantic HTML.
Out of scope: Time Attack and the +1 reinforcement (D17), dice choices (D11), the tactical move (D12).

## Decisions

- Presets are lobby data, not an engine field. A preset fills `mapVariant` and `GameSettings`.
  The lobby shows "Custom" when the values match no preset. The engine reads only the single settings.
- `RISIKO_CLASSIC`: 42 territories, `RANDOM`, `ROUND_ROBIN_3`, `deployCap: 'NONE'`, `FIXED_SET`, `MISSION`.
- House preset: 48 territories, `RANDOM`, `AUTOMATIC`, `deployCap: 'FRIENDLY_NEIGHBORS'`, `ASCENDING`, `DOMINATION_100`.
- The lobby starts from `RISIKO_CLASSIC` (D19). `DEFAULT_GAME_SETTINGS` keeps the house values, so old saves keep their rules.
- These changes apply to every preset and to old saves.
  - Reinforcements are max(1, floor(territories / 3)) plus continent bonuses (D2).
  - One card set per turn (D7) and no forced trade (D8).
  - Inherited cards wait for the next turn (D14).
  - The PRNG picks the first player (D9).
  - Every goal ends the game as soon as it is met (D15).
- `FIXED_SET` takes the original table: cannons 4, infantry 6, cavalry 8, mixed 10, joker and two equal 12 (D5).
  A joker with two different cards is invalid in `FIXED_SET`. `ASCENDING` keeps any set with a joker.
- The first player comes from a separate PRNG stream derived from the seed.
  The main stream is not consumed, so existing dice sequences stay the same.
- `CLAIM_MISSION_VICTORY` is removed: the engine detects every victory itself.
- The SPEC 3.3 adjacencies stay unchanged (D20).

## WS1 Settings model and presets

- [x] WS1-T1 Add `deployCap: 'NONE' | 'FRIENDLY_NEIGHBORS'` to `GameSettings` and `'ROUND_ROBIN_3'` to `InitialDeployment`.
  `DEFAULT_GAME_SETTINGS` uses `FRIENDLY_NEIGHBORS` and `AUTOMATIC`. Test: a save without `deployCap` loads with `FRIENDLY_NEIGHBORS`.
- [x] WS1-T2 Add `RULE_PRESETS` in `src/engine/models/rule-presets.ts`: `RISIKO_CLASSIC` and `HOUSE`, each with `mapVariant` and settings.
  Add `matchPreset(mapVariant, settings)`, which returns the preset id or `CUSTOM`. Test both presets and a mixed case.

## WS2 Reinforcements and deploy cap

- [x] WS2-T1 Replace `calculateRisk2Reinforcements` with `calculateReinforcements`: max(1, floor(owned / 3)) plus continent bonuses (D2).
  Drop `largestConnectedEmpire` from `ReinforcementBreakdown` and remove `getLargestConnectedEmpireSize`, which has no other caller.
  Tests in a new `reinforcements.helper.spec.ts`: 1, 2, 3, 14 and 42 territories, with and without continents.
- [x] WS2-T2 Apply `getTerritoryDeployQuota` only when `deployCap` is `FRIENDLY_NEIGHBORS` (D3).
  Test: with `NONE`, the whole pool goes on one territory in one `DEPLOY_ARMIES`.

## WS3 Cards and elimination

- [x] WS3-T1 `FIXED_SET` values and validity (D5). `isValidCardSet` and `findValidCardSetInHand` take the `CardTradeMode`.
  Tests in `cards.helper.spec.ts`: each of the five values, and a joker with two different cards refused in `FIXED_SET` only.
- [x] WS3-T2 One set per turn (D7): add `setTradedThisTurn` to `FullGameState`, reset at each turn start, `false` for old saves.
  `handleTradeCards` refuses a second set. Test in `risk-engine.spec.ts`.
- [x] WS3-T3 Remove the forced trade (D8): `handleDeploy` no longer refuses at 5 cards. Test: deploy with 6 cards in hand.
- [x] WS3-T4 Inherited cards (D14): `resumeAttackAfterConquest` always returns to `ATTACK`.
  Test: an elimination that brings the hand to 7 cards keeps the phase `ATTACK`. Update the SPEC 5.2.4 test.

## WS4 Setup: first player and placement 3 at a time

- [x] WS4-T1 First player (D9): add `firstPlayerIndex` to `FullGameState`, drawn from `new SeededRng(seed ^ constant)`, `0` for old saves.
  GRAB claims, the capital choice, setup deployment and the first `DEPLOY` turn start from it.
  `turnNumber` grows when play steps onto `firstPlayerIndex`. Tests: same seed, same first player; turn counting from a first player other than 0.
- [x] WS4-T2 `ROUND_ROBIN_3` (D4): add `setupPlacedThisTurn` to `FullGameState`.
  `handleSetupDeploy` caps each command at 3 minus the armies placed, then passes to the next player with a pool.
  The last round may place fewer than 3. Tests in `risk-engine.settings.spec.ts`: the rotation, the cap and the end of setup.

## WS5 Immediate victory

- [x] WS5-T1 Add `findWinner(state, graph)` in `victory.helper.ts`. It checks every living player, the active player first.
  It covers domination thresholds, capitals and missions. Tests in `victory.helper.spec.ts`: one case per goal, and the active-player priority.
- [x] WS5-T2 `RiskEngine.dispatch` calls `findWinner` after each successful command outside setup and declares the winner (D15).
  Remove the threshold check from `handleEndTurn` and the capital check from `handleAttack`.
  Tests: `DOMINATION_80` ends right after the conquest, and a mission met by a deploy ends the game.
- [x] WS5-T3 Remove `CLAIM_MISSION_VICTORY` from `GameCommand`, the engine, the gateway and the P2P command forwarding.
  The scripted Classic game test still reaches `GAME_OVER` through `dispatch` only.

## WS6 AI

- [x] WS6-T1 `ai-setup.ts`: under `ROUND_ROBIN_3`, place at most the armies left in the 3-army step. Test in `ai-setup.spec.ts`.
- [x] WS6-T2 `ai-bot.ts`: trade at most once per turn, pass the card mode to `findValidCardSetInHand`, and deploy without a cap under `NONE`.
  Remove the mission claim branch. Test: an AI-only match ends under both presets with a fixed seed.

## WS7 UI

- [x] WS7-T1 Lobby: a preset selector with `RISIKO_CLASSIC`, house and a read-only "Custom" state, using `matchPreset`.
  The advanced panel holds map, allocation, deployment, deploy cap, card mode and victory goal.
  The lobby starts from `RISIKO_CLASSIC`. With 2, 7 or 8 players under `RISIKO_CLASSIC`, a note says the count is not original.
  The new setting travels in `LOBBY_SYNC`. Guests see it read-only.
- [x] WS7-T2 Map board: remove the "Rivendica vittoria" button and `claimMission`.
  Disable the trade button after a set this turn. Show the `deployed/max` badge only under `FRIENDLY_NEIGHBORS`.
  The setup panel shows the 3-army step under `ROUND_ROBIN_3`. The reinforcement breakdown drops the empire term.
- [x] WS7-T3 Run `rule_tool_check` on every changed template and stylesheet, then the component tests.

## WS8 Documentation and records

- [x] WS8-T1 SPEC: 4.1 (`FIXED_SET`, `ROUND_ROBIN_3`, deploy cap, immediate victory, first player), 5.1 (formula, one set, no forced trade).
  Also 5.2.4 (inherited cards) and 8 (commands without `CLAIM_MISSION_VICTORY`, new state fields).
- [x] WS8-T2 GAME-RULES, FEATURES, ENGINE-API and SPEC-GAP-ANALYSIS describe the new behavior and both presets.
- [x] WS8-T3 One ADR through `rule_tool_process_adr` at handoff: rule presets and the D1 to D20 rule changes. It supersedes ADR 006 and ADR 007.

## WS9 Closing points

Decided on 2026-12-10 after the WS8 review.

- [x] WS9-T1 `RANDOM` deals the territories in turn order, starting from the first player (D9).
  The extra territories of an uneven split go to the first players of the turn. Test: the first player always gets the most territories.
- [x] WS9-T2 Two jokers stay invalid in `FIXED_SET` (D5). The existing test covers it, so no code changes.
- [x] WS9-T3 The manual games are replaced by the automated checks: AI-only matches under both presets in `ai-bot.spec.ts`
  and the `LOBBY_SYNC` test in `local-session.gateway.spec.ts`. No manual game was played.
- [x] WS9-T4 SPEC 4.1 and GAME-RULES describe the dealing order. The ADR is numbered, the plan closed, and the work committed with a PR to `dev`.

## Dependency graph

| From | To | Kind |
| --- | --- | --- |
| WS1 | WS2, WS4, WS7 | Depends on: the settings model and the presets. |
| WS2 | WS3 | Shared files: `handleDeploy` in `risk-engine.ts`. |
| WS3 | WS5 | Shared files: `handleAttack` and `resumeAttackAfterConquest` in `risk-engine.ts`. |
| WS4 | WS5 | Shared files: `handleEndTurn` and the turn counter in `risk-engine.ts`. |
| WS2, WS3, WS4, WS5 | WS6 | Depends on: the engine rules the AI follows. |
| WS2, WS3, WS4, WS5 | WS7 | Depends on: state fields and commands the UI reads. |
| WS6, WS7 | WS8 | Depends on: the final behavior to document. |

```text
WS1 settings model and presets
  -> WS2 reinforcements and deploy cap
       -> WS3 cards and elimination
            -> WS5 immediate victory
  -> WS4 first player and placement 3 at a time
       -> WS5 immediate victory
WS2, WS3, WS4, WS5
  -> WS6 AI
  -> WS7 UI (also after WS1)
WS6, WS7
  -> WS8 documentation and records
```

## Verification

- `pnpm test` after every task. Each new test fails before its change and passes after it.
- `pnpm build` after WS5 and WS7, because the `GameCommand` union and the templates change.
- After WS7: a full HotSeat game under `RISIKO_CLASSIC` and one under the house preset, with the network off.
- After WS7: a P2P game with a guest, to check `LOBBY_SYNC` and that the missing claim command does not break forwarding.
