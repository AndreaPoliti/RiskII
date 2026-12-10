# Alignment with the original Risiko! rules

This page compares every game feature with the rules of the Italian board game Risiko!.
It covers the house rules of [ADR 006](adr/006-apply-risk-ii-house-rules-for-reinforcements-and-tactical-moves.md)
and [ADR 007](adr/007-write-the-risk-ii-house-rules-and-the-per-card-2-bonus-into-spec.md).
It also covers the Risk II extras of [SPEC.md](SPEC.md).
Each gap lists options, pros and cons, and a recommendation. The decision log records the choice taken.
Nothing here changes SPEC or code. The decisions will drive a separate plan.

## Sources

| Source | Use |
| --- | --- |
| Official Risiko! rulebook, 2017 print (Editrice Giochi, Spin Master Italia). | Reference for every "Original rule" block. |
| Official Risiko! rulebook, earlier print (2011 file). | Cross-check. Differences are noted where they matter. |
| Code at version 0.2.0, branch `dev`. | Every "Code" block cites the file it describes. |
| [GAME-RULES.md](GAME-RULES.md), [FEATURES.md](FEATURES.md) | Current behavior in prose. |

Rules are paraphrased. No rulebook text, art or branding is reproduced.
The rulebook does not print the text of the objective cards or the board adjacencies.
Those points are listed under [Open points to verify](#open-points-to-verify).

## Legend

| Origin | Meaning |
| --- | --- |
| `RISIKO` | Rule of the original board game. |
| `RISK_II` | Rule of SPEC.md, taken from the Risk II PC game. |
| `HOUSE` | House rule of ADR 006 and ADR 007. |
| `EXT` | Our own extension, such as more players or a digital convenience. |

| Gap | Meaning |
| --- | --- |
| none | The code already follows the original rule. |
| minor | Small difference in feel or interface. The balance does not change much. |
| major | The game plays differently from the original. |

## Summary matrix

| # | Feature | Original | Code | Origin of the code rule | Gap |
| --- | --- | --- | --- | --- | --- |
| F1 | Player count | 3 to 6 | 2 to 8 | `EXT` | minor. |
| F2 | Starting armies | 35, 30, 25, 20 for 3 to 6 players. | Same for 3 to 6 on 42 territories; extra rows for 2, 7, 8 players and 48 territories. | `RISIKO` + `EXT` | none. |
| F3 | Turn order | Dice roll, then clockwise | Lobby slot order | `EXT` | minor. |
| F4 | Territory allocation | Random deal, 1 army each | `RANDOM` matches; `GRAB` and `ELECTION` exist | `RISIKO` + `RISK_II` | none. |
| F5 | Initial placement | In turn, 3 armies at a time | `AUTOMATIC` (random) or `MANUAL` (whole pool at once). | `RISK_II` | major. |
| F6 | Reinforcement base | territories / 3, no minimum | max(3, (territories + largest empire) / 3) | `HOUSE` + `RISK_II` | major. |
| F7 | Continent bonus | NA 5, SA 2, EU 5, AF 3, AS 7, OC 2. | Same | `RISIKO` | none. |
| F8 | Placement limit per territory | None | 1 + friendly neighbors per turn | `HOUSE` | major. |
| F9 | Card deck | 42 territory cards + 2 jokers | One card per map territory + 2 jokers. | `RISIKO` | none. |
| F10 | Set values | Fixed table, 4 to 12 | `ASCENDING` by default; `FIXED_SET` with different values | `RISK_II` | major. |
| F11 | Territory card bonus | +2 per owned card territory, placed freely | +2 placed on that territory | `HOUSE` | minor. |
| F12 | Sets per turn | One set in the reinforcement phase | Unlimited during `DEPLOY` | `RISK_II` | major. |
| F13 | Forced trade | None | Forced at 5 cards | `RISK_II` | major. |
| F14 | Attacker dice | 1 to 3 by choice | Engine supports 1 to 3; UI always asks for 3. | `EXT` (UI) | minor. |
| F15 | Defender dice | Up to 3, chosen before the attacker rolls. | Always the maximum, automatic | `EXT` | minor. |
| F16 | Dice comparison and ties | Pairwise, ties to the defender | Same | `RISIKO` | none. |
| F17 | Blitz | Not in the board game | Present | `EXT` | none. |
| F18 | Occupation after conquest | Armies of the last roll, plus any extra. | Same | `RISIKO` | none. |
| F19 | Tactical move | One move to one adjacent territory | One locked source to several neighbors | `HOUSE` | major. |
| F20 | Card draw | 1 card at turn end after a conquest. | Same | `RISIKO` | none. |
| F21 | Empty deck | Discard pile reshuffled | Same, with the seeded PRNG | `RISIKO` | none. |
| F22 | Elimination | Conqueror takes the cards; not before the end of turn 4. | Takes the cards; forced trade at 6+; no turn guard. | `RISK_II` | major. |
| F23 | Victory goal | Secret objectives, always | 5 goals, default total domination | `RISK_II` | major. |
| F24 | Objective deck | 14 cards; "destroy" fallback is 24 territories | Same kinds; 60% fallback | `RISK_II` | major. |
| F25 | Time Attack ending | Optional rule | Missing | `RISIKO` | missing. |
| F26 | +1 reinforcement | Optional rule | Missing | `RISIKO` | missing. |
| F27 | Map | 42 territories, sea routes | 42 or 48 territories | `RISIKO` + `RISK_II` | to verify. |

The Risk II features with no original counterpart are in [Risk II and extension features](#risk-ii-and-extension-features).

## Cross-cutting option: rule presets

Many gaps share one choice: replace the current rule, or keep it as an option.
One way to handle them together is a ruleset preset in `GameSettings`.

| Option | Pros | Cons |
| --- | --- | --- |
| A. Replace current rules with the original. | One rule set, less code, simple tests | Loses the house rules and Risk II features that players like. |
| B. Preset `RISIKO_CLASSIC` plus `RISK_II_HOUSE`, each rule a toggle. | Players choose. Old saves keep their rules. | More settings, more test combinations, a larger lobby. |
| C. Keep current rules, add originals only where they are missing. | Least work | The game does not feel like Risiko! by default. |

Recommendation: B. The lobby offers two presets and an "advanced" panel with the single toggles.
Old saves without the new settings load with the current rules, as the `GameSettings` defaults do today.

Decided: option B (D1).

## Setup

### F1 Player count

- **Original rule:** 3 to 6 players. No 2-player variant.
- **SPEC:** 2 to 8 players (4.1, 4.2).
- **Code:** 2 to 8 players. `getStartingArmies` in `src/engine/rules/starting-armies.helper.ts` refuses other counts.
- **Gap:** minor. The extra counts do not change the rules for 3 to 6 players.
- **Options:** keep 2 to 8; or limit the `RISIKO_CLASSIC` preset to 3 to 6.
- **Recommendation:** keep 2 to 8. In the `RISIKO_CLASSIC` preset, show a note that 2, 7 and 8 players are not original.
- **Decision:** decided (D10). Keep 2 to 8 players. The `RISIKO_CLASSIC` preset shows a note for 2, 7 and 8 players.

### F2 Starting armies

- **Original rule:** 35 armies for 3 players, 30 for 4, 25 for 5, 20 for 6.
- **SPEC:** the same values on 42 territories, plus 2, 7 and 8 players and the 48-territory map (4.2).
- **Code:** follows SPEC 4.2 (`starting-armies.helper.ts`).
- **Gap:** none.
- **Decision:** no change needed.

### F3 Turn order

- **Original rule:** every player rolls a die. The highest roll plays first, then play goes clockwise.
- **Code:** the lobby slot order. Slot `p1` always plays first.
- **Gap:** minor. The host always has the first-turn advantage.
- **Options:** keep the slot order; or pick the first player with the match PRNG, then follow the slot order.
- **Recommendation:** pick the first player with the PRNG. It is deterministic and cheap.
- **Decision:** decided (D9). The match PRNG picks the first player.

### F4 Territory allocation

- **Original rule:** the territory cards, without jokers, are dealt one at a time. Each player puts 1 army on every territory dealt.
- **Code:** `RANDOM` deals round-robin with the PRNG, 1 army each (`src/engine/rules/setup.helper.ts`). It matches.
  `GRAB` and `ELECTION` are Risk II extras.
- **Gap:** none.
- **Decision:** no change needed. `RANDOM` is the `RISIKO_CLASSIC` default.

### F5 Initial placement

- **Original rule:** after the deal, players take turns. Each turn places 3 armies from the starting pool, split freely.
  The last round may place fewer. The earlier print only says each player reinforces their territories.
- **SPEC:** `AUTOMATIC` (random placement) or `MANUAL` (each player places the whole pool in one turn) (4.1).
- **Code:** both SPEC modes. `MANUAL` uses `SETUP_DEPLOYMENT` with no per-territory cap (`risk-engine.ts`, `handleSetupDeploy`).
- **Gap:** major. Placing 3 at a time lets players react to each other. It is a core part of the opening.
- **Options:**
  1. Add a mode `ROUND_ROBIN_3`: in `SETUP_DEPLOYMENT`, the turn passes after 3 armies or an empty pool.
  2. Change `MANUAL` to work this way.
- **Recommendation:** option 1, as the `RISIKO_CLASSIC` default. `MANUAL` stays for Risk II.
- **Decision:** decided (D4). Add `ROUND_ROBIN_3`, the `RISIKO_CLASSIC` default.

## Reinforcements

### F6 Reinforcement base

- **Original rule:** owned territories divided by 3, rounded down. There is no minimum.
  A player with fewer than 3 territories gets 0 armies, plus any continent bonus.
- **SPEC and ADR 006:** max(3, floor((owned + largest connected empire) / 3)) plus continent bonuses (5.1).
- **Code:** `calculateRisk2Reinforcements` in `src/engine/rules/reinforcements.helper.ts`.
- **Gap:** major. The house formula gives about twice the armies to a connected empire. The minimum of 3 keeps weak players alive longer.
- **Options:**
  1. Setting `reinforcementFormula`: `CLASSIC` (original) or `CONNECTED_EMPIRE` (ADR 006).
  2. Replace the formula with the original.
- **Pros of the house rule:** rewards compact empires, speeds up the game. **Cons:** more armies on the board, longer battles, a different strategy.
- **Implementation note:** with no minimum, a pool can be 0. Today `DEPLOY` ends only when a deploy brings the pool to 0.
  The engine must skip `DEPLOY` when the pool starts at 0 and no set can be traded.
- **Recommendation:** option 1, `CLASSIC` in the `RISIKO_CLASSIC` preset.
- **Decision:** decided (D2). Every preset uses max(1, floor(territories / 3)) plus continent bonuses. The connected-empire formula is removed. A pool is never 0, so the implementation note no longer applies.

### F7 Continent bonus

- **Original rule:** Oceania 2, South America 2, Africa 3, Europe 5, North America 5, Asia 7.
- **Code:** same values in `src/engine/map/risk2-map.data.ts`.
- **Gap:** none on 42 territories. The 48-territory map keeps the same bonuses for larger continents (see F27).
- **Decision:** no change needed.

### F8 Placement limit per territory

- **Original rule:** no limit. All reinforcements can go on one territory.
  They must all be placed before the first attack.
- **ADR 006:** at most 1 + friendly neighbors per territory per turn, lifted when every territory is capped.
- **Code:** `getTerritoryDeployQuota` in `reinforcements.helper.ts`, enforced by `handleDeploy` in `risk-engine.ts`.
- **Gap:** major. The original allows a single large stack for a breakthrough. The cap prevents it.
- **Options:** setting `deployCap: 'NONE' | 'FRIENDLY_NEIGHBORS'`; or drop the cap.
- **Recommendation:** setting, `NONE` in the `RISIKO_CLASSIC` preset.
- **Decision:** decided (D3). Setting `deployCap`, `NONE` in the `RISIKO_CLASSIC` preset.

## Cards

### F9 Card deck

- **Original rule:** 42 territory cards, each with one symbol (infantry, cavalry, cannon), and 2 jokers. 44 cards in all.
- **Code:** one card per map territory, symbols cycled in map order, and 2 jokers (`createShuffledDeck` in `src/engine/rules/cards.helper.ts`).
  On 42 territories there are 14 cards of each symbol. On 48 there are 16 of each.
- **Gap:** none on 42 territories. The symbol of each card may differ from the printed deck. The balance is the same.
- **Decision:** no change needed.

### F10 Set values

- **Original rule:** a fixed table. Three cannons 4, three infantry 6, three cavalry 8, one of each 10, a joker and two equal cards 12.
  A joker with two different cards is not a valid set.
- **SPEC:** `ASCENDING` (4, 6, 8, 10, 12, 15, then +5) or `FIXED_SET` (infantry 4, cavalry 6, artillery 8, mixed or joker 10) (4.1).
- **Code:** `isValidCardSet` accepts any set with a joker. `getCardTradeBonus` follows SPEC (`cards.helper.ts`). The lobby default is `ASCENDING`.
- **Gap:** major. Three points differ:
  1. In `FIXED_SET`, infantry and artillery have swapped values.
  2. There is no value 12 for a joker and two equal cards.
  3. A joker with two different cards is accepted.
- **Options:**
  1. Add a mode `RISIKO` with the original table and validity. Keep `ASCENDING` and `FIXED_SET`.
  2. Correct `FIXED_SET` to the original values.
- **Recommendation:** option 1. `FIXED_SET` stays as SPEC describes it, so Risk II saves do not change.
  `RISIKO` is the `RISIKO_CLASSIC` default.
- **Decision:** decided (D5). Correct `FIXED_SET` to the original table and validity. No new mode. `ASCENDING` keeps its values and validity.

### F11 Territory card bonus

- **Original rule:** +2 armies for each card in the set whose territory the player owns.
  The 2017 print adds them to the reinforcements, placed freely before the attacks.
- **ADR 007:** +2 on each owned card territory, placed directly on that territory, outside the pool and the cap.
- **Code:** `handleTradeCards` in `risk-engine.ts` adds the +2 to the territory.
- **Gap:** minor. The amount is the same. Only the placement differs.
- **Options:** add the +2 to the pool; or keep it on the territory.
- **Recommendation:** add it to the pool in the `RISIKO_CLASSIC` preset. Keep the current behavior for the house preset.
- **Decision:** decided (D6). Keep +2 on the territory in every preset.

### F12 Sets per turn

- **Original rule:** in the reinforcement phase the player may play one set, before any attack.
  The earlier print is less explicit. It says the player tries to form "some combination".
- **Code:** `handleTradeCards` accepts any number of sets while the phase is `DEPLOY`.
- **Gap:** major. With 6 or more cards a player can trade twice in one turn.
- **Options:** setting `maxSetsPerTurn: 1 | unlimited`; or always 1.
- **Recommendation:** setting, 1 in the `RISIKO_CLASSIC` preset. The inherited-card case is in F22.
- **Decision:** decided (D7). One set per turn in every preset.

### F13 Forced trade and hand limit

- **Original rule:** no forced trade and no hand limit. The Time Attack ending sets a limit of 7 cards (F25).
- **SPEC:** a trade is forced at 5 cards (5.1).
- **Code:** `handleDeploy` refuses to deploy with 5 or more cards in hand.
- **Gap:** major. The original lets a player hold cards for a better set or a later turn.
- **Options:** setting `forcedTradeAt: 5 | none`; or drop the rule.
- **Pros of the forced trade:** stops hoarding with ascending values. **Cons:** not needed with fixed values, where hoarding gives no gain.
- **Recommendation:** setting, `none` in the `RISIKO_CLASSIC` preset. A hand limit of 7 comes with Time Attack only.
- **Decision:** decided (D8). Remove the forced trade in every preset.

## Combat

### F14 Attacker dice

- **Original rule:** the attacker rolls 1, 2 or 3 dice, one per army committed. The source must keep at least 1 army.
- **Code:** the engine accepts `attackerDice` 1 to 3 and caps it at `armies - 1` (`handleAttack`).
  The UI always sends 3 (`map-board.html`, `executeAttack('SINGLE', 3)`). The AI always uses blitz.
- **Gap:** minor, in the interface only.
- **Options:** add a 1, 2, 3 dice choice to the attack panel and the combat modal.
- **Recommendation:** add the choice. No engine change is needed.
- **Decision:** decided (D11). Keep the current behavior: the UI sends 3 dice.

### F15 Defender dice

- **Original rule:** the defender rolls up to 3 dice. The defender declares the number before the attacker rolls.
- **SPEC and ADR 006:** the defender rolls min(3, armies), automatically.
- **Code:** `handleAttack` always rolls the maximum for the defender.
- **Gap:** minor. Rolling fewer dice is rarely better, but it is a real choice.
- **Options:**
  1. Keep the automatic maximum.
  2. Add a per-player defense policy in the lobby, such as "always maximum" or "keep 1 army in reserve".
  3. Prompt the defender before each roll. Online and HotSeat play would wait for the defender.
- **Recommendation:** option 1 now. Option 2 is a cheap later step. Option 3 slows every attack and does not suit blitz.
- **Decision:** decided (D11). Keep the automatic maximum.

### F16 Dice comparison and ties

- **Original rule:** dice are sorted and compared highest to highest. Each lost pair removes 1 army. Ties go to the defender.
- **Code:** same (`handleAttack`).
- **Gap:** none.
- **Decision:** no change needed.

### F17 Blitz

- **Original rule:** none. The attacker repeats rolls by hand until they stop.
- **Code:** `BLITZ` repeats rounds until the defender has 0 armies or the attacker has 1.
- **Gap:** none. Blitz is a shortcut for repeated maximum rolls, which the original allows.
- **Recommendation:** keep it. Optionally add "blitz until N armies remain" later.
- **Decision:** no change needed.

### F18 Occupation after conquest

- **Original rule:** the armies of the last roll move into the conquered territory. More may follow from the source.
  The new territory can attack at once.
- **Code:** the minimum is the dice of the last round. `OCCUPY` offers the extra armies (`handleAttack`, `handleOccupy`).
- **Gap:** none.
- **Decision:** no change needed.

## End of turn

### F19 Tactical move

- **Original rule:** one move per turn, from one owned territory to one adjacent owned territory.
  At least 1 army stays behind. The move ends the turn. It is allowed with or without attacks.
- **ADR 006:** one locked source may send armies to several adjacent territories.
- **Code:** `handleFortify` in `risk-engine.ts` locks the source in `fortifySourceId`.
- **Gap:** major. The house rule redistributes a stack to several fronts in one turn.
- **Options:** setting `tacticalMove: 'SINGLE' | 'ONE_SOURCE_MANY_TARGETS'`; or only the original.
- **Recommendation:** setting, `SINGLE` in the `RISIKO_CLASSIC` preset. With `SINGLE`, the move can end the turn at once.
- **Decision:** decided (D12). Keep one source to many targets in every preset.

### F20 Card draw

- **Original rule:** one card, and only one, at the end of a turn with at least one conquest.
- **Code:** `handleEndTurn` and `drawCardForPlayer` in `risk-engine.ts`.
- **Gap:** none.
- **Decision:** no change needed.

### F21 Empty deck

- **Original rule:** traded cards go to a discard pile. When the deck runs out, the discard pile is shuffled into a new deck.
- **Code:** same, with the seeded PRNG (`drawCardForPlayer`).
- **Gap:** none. Time Attack (F25) counts these reshuffles.
- **Decision:** no change needed.

### F22 Elimination

- **Original rule:** the player who takes the last territory of an opponent takes all their cards.
  The earlier print adds that the winner may trade them for armies at once.
  No player can be eliminated before the end of the fourth turn.
- **SPEC:** the conqueror takes the cards and must trade down to fewer than 5 at 6 or more (5.2.4).
- **Code:** `checkPlayerElimination` moves the cards. `resumeAttackAfterConquest` returns to `DEPLOY` at 6 or more cards.
  There is no turn guard.
- **Gap:** major, for two reasons:
  1. The turn-4 guard is missing.
  2. The original allows an immediate trade but never forces it.
- **Options for the guard:** refuse an attack on the last territory of a player while `turnNumber` is 4 or lower.
  An open question is whether "the fourth turn" means the fourth round of all players. The 2017 print does not say.
- **Options for inherited cards:**
  1. Keep the forced trade at 6 or more.
  2. After an elimination, offer an optional trade step that returns to `ATTACK`. It does not count toward F12.
- **Recommendation:** add the guard, counted in rounds. Use option 2 in the `RISIKO_CLASSIC` preset.
- **Decision:** decided (D13, D14). No turn guard. Inherited cards join the hand for the next turn. No immediate trade and no return to `DEPLOY`.

## Victory

### F23 Victory goal

- **Original rule:** every player gets a secret objective. The game ends as soon as a player meets it.
  The traditional ending has no other goal.
- **SPEC:** five goals: `DOMINATION_100`, `DOMINATION_80`, `DOMINATION_60`, `MISSION`, `CAPITAL` (4.1).
- **Code:** the lobby default is `DOMINATION_100`. Under `MISSION` a human must press "Rivendica vittoria".
  The AI claims at once (`handleClaimMissionVictory`, `src/engine/rules/victory.helper.ts`).
- **Gap:** major. The default goal is not the original one, and a human can miss a met objective.
- **Options:**
  1. Make `MISSION` the `RISIKO_CLASSIC` default and end the game automatically when an objective is met.
     The engine checks after each conquest, each deploy and each turn end.
  2. Keep the claim button and highlight it when the objective is met.
- **Recommendation:** option 1. The claim command can stay for saves and tests.
- **Decision:** decided (D15). Every goal ends the game as soon as it is met. Domination thresholds are checked after each conquest, not at `END_TURN`. `MISSION` ends without the claim button. The `RISIKO_CLASSIC` default goal is `MISSION` (D18).

### F24 Objective deck

- **Original rule:** the earlier print lists 14 objective cards. The list below gives the printed cards as commonly known.
  - 4 cards with two continents: North America and Africa; North America and Oceania; Asia and South America; Asia and Africa.
  - 2 cards with two continents and one more of choice: Europe and South America; Europe and Oceania.
  - 2 territory cards: 24 territories; 18 territories with at least 2 armies each.
  - 6 cards "destroy the armies of color X". If X is the holder's color, is not in play, or falls to another player,
    the objective becomes 24 territories.
- **Code:** `createMissionDeck` in `src/engine/rules/missions.helper.ts` builds the same continent and territory cards.
  It adds one "eliminate" card per player in the match, not per color.
  The fallback is the 60% threshold: 25 of 42 or 33 of 48 (`fallbackCount`).
- **Gap:** major for the fallback: 25 instead of 24 territories. Minor for the deck: absent colors are not in the deck.
- **Options:**
  1. Set the fallback to 24 territories, scaled to 27 on 48 territories like the territory cards.
  2. Build 6 "destroy" cards, one per color, also for absent colors, to keep the original odds.
- **Recommendation:** both, in the `RISIKO_CLASSIC` preset. With 7 or 8 players, build one card per player.
- **Decision:** decided (D16). Keep one "destroy" card per player and the 60% fallback.

## Missing original features

### F25 Time Attack ending

- **Original rule:** an optional ending, chosen before the game. It is the 2017 print's addition.
  - The game ends at a time limit, or after the deck has been reshuffled a chosen number of times. The rulebook suggests 2.
  - At the time limit, the round is completed so every player has the same number of turns.
  - After the last reshuffle, play continues to the end of the turn of the player who drew the last card.
  - Each territory has a victory point value printed on the board. The highest total wins.
    Ties go to the most armies, then to an extra round among the tied players.
  - After the first reshuffle, any elimination ends the game at once, with a point count if no objective is met.
  - The hand limit is 7 cards.
  - A met objective still ends the game.
- **Code:** missing.
- **Options:** add a setting `gameEnd: 'TRADITIONAL' | 'TIME_ATTACK_RESHUFFLES' | 'TIME_ATTACK_CLOCK'`.
  The reshuffle variant is deterministic and fits the engine. The clock variant needs the host clock, like the auction.
- **Recommendation:** worth adding. It shortens online games between friends. Start with the reshuffle variant.
  The point values must be transcribed from the board for the 42 territories, and chosen for the 6 islands.
- **Decision:** decided (D17). Not planned.

### F26 +1 reinforcement

- **Original rule:** an optional rule adds 1 army to every reinforcement, also when the player would get 0.
- **Code:** missing.
- **Options:** setting `bonusArmyPerTurn: boolean`.
- **Recommendation:** add it. It is one line in the reinforcement calculation and one lobby toggle.
- **Decision:** decided (D17). Not planned.

### F27 Map

- **Original rule:** 42 territories in 6 continents. Dashed lines mark sea routes. Alaska and Kamchatka connect across the map edge.
- **Code:** 42 territories, plus 6 Risk II islands on the 48-territory map (`src/engine/map/risk2-map.data.ts`).
  The adjacency lists follow SPEC 3.3. Territory names are mostly the Italian board names.
- **Gap:** to verify. The rulebook does not list adjacencies.
  The board shows the continent membership, the routes and names such as "Cita" for Irkutsk.
- **Recommendation:** compare every SPEC 3.3 edge with the board before any change.
  The 48-territory map stays a Risk II option, with the 42-territory map as the `RISIKO_CLASSIC` default.
- **Decision:** decided (D10, D20). The 42-territory map is the `RISIKO_CLASSIC` default. The SPEC 3.3 adjacencies stay as they are.

## Risk II and extension features

These features have no counterpart in the original. The question is only whether each one stays, and as what.

| Feature | Origin | Recommendation |
| --- | --- | --- |
| 48-territory map with 6 islands | `RISK_II` | Keep as an option. |
| `GRAB` allocation | `RISK_II` | Keep as an option. |
| `ELECTION` open auction ([ADR 010](adr/010-run-the-election-setup-as-an-open-auction-clocked-by-the-host.md)) | `RISK_II` | Keep as an option. |
| `AUTOMATIC` and `MANUAL` initial placement | `RISK_II` | Keep, next to the new mode of F5. |
| `ASCENDING` and `FIXED_SET` card values | `RISK_II` | Keep. `FIXED_SET` takes the original values (D5). |
| `DOMINATION_100`, `DOMINATION_80`, `DOMINATION_60` | `RISK_II` | Keep. Total domination is also a common board game variant. |
| `CAPITAL` goal | `RISK_II` | Keep as an option. |
| Connected empire, deploy cap, multi-target move, +2 on the territory. | `HOUSE` | The formula goes (D2). The cap becomes a toggle (D3). Move and +2 stay everywhere (D6, D12). |
| 2, 7 and 8 players | `EXT` | Keep (F1). |
| Blitz | `EXT` | Keep (F17). |
| Same-Time mode, d12 dice, I-COM alliances | `RISK_II`, not built | Separate roadmap (SPEC Epic 3). It does not change the classic rules. |
| 16 AI generals, tournament | `RISK_II`, partly built | Separate roadmap (SPEC Epic 5). The AI must follow every new setting. |
| HotSeat, P2P, saves, PWA | Platform | Not a rule. New settings must travel in `LOBBY_SYNC` and load with defaults from old saves. |

## Agreed presets

The decision log fixes two presets. Rules decided "in every preset" are no longer toggles.

| Setting | `RISIKO_CLASSIC` | House preset (today's defaults) | Toggle |
| --- | --- | --- | --- |
| Map | 42 territories | 48 territories | yes, exists. |
| Player count | 2 to 8, note outside 3 to 6. | 2 to 8 | no. |
| First player | PRNG | PRNG | no, changes everywhere. |
| Allocation | `RANDOM` | `RANDOM` | yes, exists. |
| Initial placement | `ROUND_ROBIN_3` | `AUTOMATIC` | yes, new mode. |
| Reinforcement formula | max(1, floor(territories / 3)) | max(1, floor(territories / 3)) | no, changes everywhere. |
| Deploy cap | none | 1 + friendly neighbors | yes, new. |
| Card values | `FIXED_SET`, corrected to the original | `ASCENDING` | yes, exists. |
| Territory card bonus | +2 on the territory | +2 on the territory | no. |
| Sets per turn | 1 | 1 | no, changes everywhere. |
| Forced trade | none | none | no, removed everywhere. |
| Attacker and defender dice | UI sends 3, defender maximum | same | no. |
| Tactical move | one source, many targets | one source, many targets | no. |
| Elimination | no guard, cards kept for the next turn. | same | no. |
| Victory | `MISSION`, immediate end | `DOMINATION_100`, immediate end | yes, exists. |
| "Destroy" objectives | one per player, 60% fallback | same | no. |

## Decision log

Decisions taken on 2026-12-10 by the project owner.

| ID | Feature | Decision |
| --- | --- | --- |
| D1 | Presets | Two presets: `RISIKO_CLASSIC` and the house preset. An advanced panel adds single toggles. Old saves keep their rules. |
| D2 | F6 Reinforcement base | Every preset uses max(1, floor(territories / 3)) plus continent bonuses. The connected-empire formula is removed. |
| D3 | F8 Deploy cap | Setting `deployCap`. `NONE` in `RISIKO_CLASSIC`, `FRIENDLY_NEIGHBORS` in the house preset. |
| D4 | F5 Initial placement | New mode `ROUND_ROBIN_3`, default in `RISIKO_CLASSIC`. `AUTOMATIC` and `MANUAL` stay. |
| D5 | F10 Set values | `FIXED_SET` takes the original table. Cannons 4, infantry 6, cavalry 8, mixed 10, joker and two equal 12. A joker with two different cards is invalid in this mode. |
| D6 | F11 Card territory bonus | +2 stays on the card territory in every preset. |
| D7 | F12 Sets per turn | One set per turn in every preset. |
| D8 | F13 Forced trade | Removed in every preset. No hand limit. |
| D9 | F3 Turn order | The match PRNG picks the first player. |
| D10 | F1, F27 Map and players | `RISIKO_CLASSIC` uses the 42-territory map and allows 2 to 8 players with a note. |
| D11 | F14, F15 Dice | No change. The UI sends 3 dice and the defender rolls the maximum. |
| D12 | F19 Tactical move | No change. One source to many targets in every preset. |
| D13 | F22 Elimination guard | No guard. |
| D14 | F22 Inherited cards | Cards join the conqueror's hand for the next turn. No forced or immediate trade. |
| D15 | F23 Victory | Every goal ends the game as soon as it is met, without a claim. |
| D16 | F24 Objectives | No change. One "destroy" card per player and the 60% fallback. |
| D17 | F25, F26 | Time Attack and the +1 reinforcement are not planned. |
| D18 | F23 Preset goal | `MISSION` is the `RISIKO_CLASSIC` default goal. |
| D19 | D1 Lobby default | New games start from `RISIKO_CLASSIC`. Old saves keep the house settings. |
| D20 | F27 Adjacencies | No check against the board. The SPEC 3.3 adjacencies stay. |

### Consequences for SPEC and code

The implementation plan is [plans/_risiko-alignment.md](plans/_risiko-alignment.md).

## Open points to verify

None. D18 to D20 closed the last ones.
