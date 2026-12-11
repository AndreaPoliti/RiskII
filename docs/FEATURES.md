# Features

This page describes version 0.3.0. Each feature has a scope table and a list of behaviors.
The "Out of scope" row names what the feature does not do today, including items that [SPEC.md](SPEC.md) plans.
Exact rule formulas are in [GAME-RULES.md](GAME-RULES.md). Engine signatures are in [ENGINE-API.md](ENGINE-API.md).

## 1. Game setup

| Aspect       | Detail                                                                                                                                                                                                                                                                     |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| In scope     | New Classic match for 2 to 8 players, on the 42 or 48 territory map, with the `GameSettings` of SPEC 4.1: RANDOM, GRAB or ELECTION allocation, AUTOMATIC, MANUAL or ROUND_ROBIN_3 deployment, a deploy cap or none, ASCENDING or FIXED_SET trades, and five victory goals. |
| Out of scope | Same-Time mode (`gameMode`), a custom choice of the six extra islands.                                                                                                                                                                                                     |
| Entry points | `RiskEngine.createNewGame`, `LocalSessionGateway.startNewGame`, lobby button "Avvia Nuova Partita".                                                                                                                                                                        |
| Files        | `src/engine/risk-engine.ts`, `src/engine/rules/setup.helper.ts`, `src/engine/rules/starting-armies.helper.ts`, `src/services/gateway/local-session.gateway.ts`, `components/election-auction/`.                                                                            |

- Each player starts with the SPEC 4.2 pool for the player count and map. The armies placed on claimed territories come from it.
- RANDOM: territories are shuffled with the seeded PRNG and dealt round-robin, one army each.
- GRAB: players claim one free territory each, in turn order, in phase `SETUP_ALLOCATION`. The UI claims on click.
- ELECTION: an open auction, one lot at a time. The host gateway runs the clock and sends `CLOSE_AUCTION_LOT`.
- A player who ends the allocation with no territory is eliminated before the first turn.
- CAPITAL victory adds `SETUP_CAPITAL`: each player picks a secret capital, revealed once all have chosen.
- AUTOMATIC deployment drops remaining armies one by one on random owned territories.
  MANUAL deployment adds `SETUP_DEPLOYMENT`: each player places the whole remaining pool in turn, with no per-territory cap.
  ROUND_ROBIN_3 also uses `SETUP_DEPLOYMENT`, but each player places up to 3 armies, then the next player with armies left places.
- The first player is drawn from the seed in a separate PRNG stream and stored in `firstPlayerIndex`.
  GRAB claims, the capital choice, setup deployment and turn 1 start from this player.
- MISSION victory deals one secret mission per player at creation.
- The deck is created and shuffled, and the first player gets reinforcements for turn 1.
- The game id is `risik2-<seed>`. The gateway draws the seed from `crypto.getRandomValues`.

## 2. Map and territory graph

| Aspect       | Detail                                                                                                                          |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| In scope     | 6 continents, 42 base territories and 6 Risk II islands, adjacency lists, continent bonuses, SVG centroids.                     |
| Out of scope | Per-island selection, custom continent bonus modes. Territory shapes live in the UI, not in the engine (`svgPath` stays empty). |
| Files        | `src/engine/map/`.                                                                                                              |

- `buildMapGraph('CLASSIC_42')` drops the six `isRisk2Exclusive` territories and prunes their edges.
- `validateGraphSymmetry` reports one-way edges. A test checks that both variants have none.

## 3. Reinforcement phase (`DEPLOY`)

| Aspect       | Detail                                                                                                                      |
| ------------ | --------------------------------------------------------------------------------------------------------------------------- |
| In scope     | Army count at turn start, deploy on own territories, optional per-territory turn cap.                                       |
| Out of scope | Hidden simultaneous placement (Same-Time mode).                                                                             |
| UI           | Click an own territory, pick an amount with the slider, press "Piazza" or "Max". Under the cap, badges show `deployed/max`. |
| Files        | `rules/reinforcements.helper.ts`, `risk-engine.ts` (`handleDeploy`), `map-board.ts`.                                        |

- The turn total is `max(1, floor(owned / 3))` plus full continents.
- With `deployCap: 'NONE'` the whole pool can go on one territory in one command.
- With `deployCap: 'FRIENDLY_NEIGHBORS'` each territory accepts at most `1 + friendly neighbors` armies per turn.
  If every owned territory is capped while armies remain, the cap is lifted.
- When the pool reaches zero, the phase moves to `ATTACK` automatically.
- Holding many cards never blocks a deploy: there is no forced trade.

## 4. Card trading

| Aspect       | Detail                                                                                                                                             |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| In scope     | 1 card per map territory plus 2 jokers, sets of three, `ASCENDING` or `FIXED_SET` values, +2 bonus on each owned card territory, one set per turn. |
| Out of scope | None.                                                                                                                                              |
| Files        | `rules/cards.helper.ts`, `risk-engine.ts` (`handleTradeCards`), `components/card-hand/`, `components/territory-card/`.                             |

- A valid set is three equal symbols or three different symbols. `ASCENDING` also accepts any set with a joker.
  `FIXED_SET` accepts only one joker with two equal cards.
- `FIXED_SET` pays artillery 4, infantry 6, cavalry 8, one of each 10, joker and two equal 12.
- Trading is allowed only in `DEPLOY`, once per turn, and adds armies to the reinforcement pool.
  After a set the trade button stays disabled until the next turn.
- Traded cards go to the discard pile, which is reshuffled when the deck runs out.
- The player picks three cards in the hand. The trade button turns on only for a valid set (`isValidCardSet`)
  and shows its value (`getCardTradeBonus`). Each card shows the territory silhouette, its symbol and a +2
  badge when the viewer owns the territory.
- The HUD shows the value of the next trade.

## 5. Attack (`ATTACK`)

| Aspect       | Detail                                                                                                                                                                                           |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| In scope     | Attack an adjacent enemy territory from an owned one with 2 or more armies, single roll or blitz.                                                                                                |
| Out of scope | Alliances, retreat as a command, Same-Time orders and d12 dice.                                                                                                                                  |
| UI           | Select source, then target: a curved arrow inks itself from one to the other. The battle modal shows both generals, SVG dice that tumble in, the duels, and offers roll again, blitz or retreat. |
| Files        | `risk-engine.ts` (`handleAttack`), `components/battle-modal/`, `components/die-face/`, `map-art/arrow-path.ts`.                                                                                  |

- SINGLE rolls one round. The UI always requests 3 dice, capped by available armies.
- BLITZ repeats rounds until the defender is wiped out or the attacker has 1 army left.
- Every attack produces a `CombatReport` with rolls, duels, losses and rounds fought.
- On conquest the territory changes owner and the minimum occupying force moves in.

## 6. Occupation (`OCCUPY`)

| Aspect       | Detail                                                                  |
| ------------ | ----------------------------------------------------------------------- |
| In scope     | Choose extra armies to move after a conquest.                           |
| Out of scope | Nothing planned.                                                        |
| Files        | `risk-engine.ts` (`handleOccupy`), occupation panel in `battle-modal/`. |

- If more armies than the minimum could move, the phase becomes `OCCUPY`.
- `OCCUPY_TERRITORY` moves 0 to `maxArmies` extra armies, then the phase returns to `ATTACK`, whatever the hand size.
- The AI moves 70 percent of the maximum if the source still borders an enemy, otherwise all.

## 7. Tactical move (`FORTIFY`)

| Aspect       | Detail                                                                                     |
| ------------ | ------------------------------------------------------------------------------------------ |
| In scope     | After attacks, move armies from one source to one or more adjacent owned territories.      |
| Out of scope | Moves along chains of territories, a second source in the same turn.                       |
| Files        | `risk-engine.ts` (`handleFortify`), `map-board.ts` (`onTerritoryClick`, `executeFortify`). |

- The first move locks the source in `fortifySourceId` for the rest of the turn.
- Further moves must start from the locked source and leave at least 1 army there.

## 8. End of turn and card draw

| Aspect       | Detail                                                                                       |
| ------------ | -------------------------------------------------------------------------------------------- |
| In scope     | Card draw after at least one conquest, next living player, turn counter, new reinforcements. |
| Out of scope | Round-based simultaneous turns.                                                              |
| Files        | `risk-engine.ts` (`handleEndTurn`, `drawCardForPlayer`).                                     |

- `END_TURN` is refused during the setup phases, `DEPLOY` and `OCCUPY`. It is allowed from `ATTACK` and `FORTIFY`.
- The turn number increases when play steps back onto the first player (`firstPlayerIndex`).

## 9. Elimination and victory

| Aspect       | Detail                                                                                                                                                   |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| In scope     | Elimination on the loss of the last territory, card transfer, and the five SPEC 4.1 goals: 100, 80 and 60 percent domination, secret missions, capitals. |
| Out of scope | Tournament scoring and the hall of fame.                                                                                                                 |
| Files        | `risk-engine.ts` (`checkPlayerElimination`, `declareImmediateWinner`), `rules/victory.helper.ts` (`findWinner`), `rules/missions.helper.ts`.             |

- The conqueror receives all cards of the eliminated player for the next turn, and `eliminatedBy` records who took the last territory.
- When one player is left, `winnerId` is set and the phase becomes `GAME_OVER`, whatever the goal.
- Every goal ends the match as soon as it is met, after any successful command outside the setup.
  `findWinner` checks the active player first, then the others in seat order.
- MISSION: the mission panel shows the viewer's mission. There is no claim button: the engine detects the win.
- CAPITAL: a mark shows revealed capitals and the viewer's own pending choice.
- The HUD shows the victory goal. At `GAME_OVER` the bottom panel offers a button to start a new game.

## 10. AI generals

| Aspect       | Detail                                                                                                                              |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| In scope     | Four profiles (CAMPBELL, VAUBAN, MARLBOROUGH, NAPOLEON), one command per step, every Classic phase and setup step, auction bids.    |
| Out of scope | The 16 historical generals of SPEC, Web Worker execution, diplomacy, memory of grudges.                                             |
| Files        | `src/engine/ai/ai-bot.ts`, `src/engine/ai/ai-setup.ts`, `LocalSessionGateway.scheduleAiIfNeeded`, `LocalSessionGateway.placeAiBid`. |

- The gateway runs one AI command every 350 ms while an AI player is active. The AI reads only its own view.
- If an AI command fails, the gateway forces `END_TURN` for that AI.
- The AI trades at most one set per turn, deploys its whole pool at once without a cap,
  and places at most the armies left in the 3-army step under ROUND_ROBIN_3.
- During the ELECTION auction the AI generals bid +5 in rotating order, 1.2 s after the last bid.
- Heuristics per phase are documented in [ENGINE-API.md](ENGINE-API.md#ai).

## 11. Lobby

| Aspect       | Detail                                                                                                                            |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| In scope     | Rule presets, map variant, match settings, 2 to 8 slots, human or AI type per slot, name and color editing, start, save and load. |
| Out of scope | Tournament mode, player profiles.                                                                                                 |
| Files        | `components/game-lobby/`, `LocalSessionGateway` lobby signals.                                                                    |

- Default lobby: one human host and three AI generals, with the `RISIKO_CLASSIC` preset:
  42 territories, RANDOM, ROUND_ROBIN_3, no deploy cap, FIXED_SET and secret missions.
- The "Regolamento" group offers "Risiko! classico" and "Regole della casa". A preset sets the map and every setting at once.
  "Personalizzato" is selected, read-only, when the values match no preset.
- "Impostazioni avanzate" holds the map variant and the five settings.
- Under `RISIKO_CLASSIC` with 2, 7 or 8 players, a note says the original game is played by 3 to 6.
- New slots take the next of 8 palette colors. A new AI slot is Brigadier Campbell.
- Slot ids are renumbered `p1..pN` on start and on removal. At least 2 slots remain.
- A guest sees the presets, the configuration and the settings read-only and can claim a free slot with "Prendi Posto".
- "Torna alla Mappa" closes the lobby and resumes the current match.

## 12. Online multiplayer (P2P)

| Aspect       | Detail                                                                                                                                     |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| In scope     | Host a room with a short code, join as guest, slot claim, reconnection after reload, command forwarding, state and auction countdown sync. |
| Out of scope | TURN servers, room passwords, chat, Same-Time secret orders.                                                                               |
| Details      | [MULTIPLAYER.md](MULTIPLAYER.md), including known security issues.                                                                         |

## 13. HotSeat

| Aspect       | Detail                                                                          |
| ------------ | ------------------------------------------------------------------------------- |
| In scope     | Several humans sharing one screen offline, with a handoff screen between turns. |
| Out of scope | Nothing planned.                                                                |
| Files        | `components/hot-seat-handoff/`, `LocalSessionGateway.hotSeatHandoffPlayer`.     |

- With two or more humans offline, a modal dialog covers the board when a human's turn starts.
- Every hand stays hidden until that player presses the confirm button. Escape does not close the dialog.
- During the ELECTION auction there is no handoff: every human bids on the same screen and no hand is shown.

## 14. Saves

| Aspect       | Detail                                                                                      |
| ------------ | ------------------------------------------------------------------------------------------- |
| In scope     | Autosave after each successful command and AI step, named manual saves, load, delete, list. |
| Out of scope | Save export or import, cloud sync, tournament and hall of fame records.                     |
| Details      | [PERSISTENCE-AND-PWA.md](PERSISTENCE-AND-PWA.md).                                           |

Guests cannot save or load. Their screen shows the host's state.

## 15. PWA and offline play

| Aspect       | Detail                                                                                       |
| ------------ | -------------------------------------------------------------------------------------------- |
| In scope     | Web manifest, icons, Angular service worker with prefetch, install button, online indicator. |
| Out of scope | Tauri desktop packaging.                                                                     |
| Details      | [PERSISTENCE-AND-PWA.md](PERSISTENCE-AND-PWA.md).                                            |

## 16. Map board UI

| Aspect       | Detail                                                                                                                                                                                      |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| In scope     | Antique world map with real territory shapes, wax-seal army badges, sea routes, wrap-around Pacific routes, phase HUD, setup panels, auction panel, card hand, mission panel, error banner. |
| Out of scope | Same-Time battle views and d12 dice.                                                                                                                                                        |
| Files        | `components/map-board/`, `components/map-canvas/`, `components/hud/`, `map-art/`, `components/election-auction/`, `services/ui/player-color-sheet.service.ts`, `scripts/map/`.              |

- Territory shapes come from Natural Earth 50m, projected with Natural Earth 1 into a 1200 wide oval world map.
  `pnpm map:build` writes `map-art/territory-geometry.generated.ts`; edit `scripts/map/territory-regions.mjs`, never the output.
- Countries map to territories. A country shared by several territories is cut by the Voronoi cells of their seeds.
- Neighbors whose shapes share no border are joined by a dashed sea route; land neighbors touch on the map.
- On CLASSIC_42 the 6 Risk II islands are drawn as plain land that cannot be selected.
- Small islands get a dashed ring so they stay visible and clickable.
- A switch in the HUD picks one of the five map views of SPEC section 10; the choice is local to the screen.
  Political tints by owner, Continents by continent with a bonus legend, Border Threat rates the viewer's border
  territories by own over adjacent enemy armies, Troop Strength scales armies against the largest stack, and Cards
  Held highlights the viewer's hand, in gold where the viewer owns the territory (+2 on a trade).

- A route whose endpoints are more than half the map apart is drawn as two short stubs towards the map edges.
- Valid targets for the selected source get a marching dashed red border.
- The top HUD shows turn, phase, next trade value, victory goal and each player's territory and card counts.
- The card hand shows the local viewer's cards, or the active player's cards offline after the HotSeat handoff.
- While another player or the AI acts, the panel shows whose turn it is and a "last battle" button.
- Player colors come from a constructable stylesheet keyed by `data-player` and `data-slot`.
  Ids and colors that are not a plain id and a hex color are dropped.
