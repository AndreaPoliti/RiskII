# Features

Each feature has a scope table and a list of behaviors.
The "Out of scope" row names what the feature does not do today, including items that [SPEC.md](SPEC.md) plans.
Exact rule formulas are in [GAME-RULES.md](GAME-RULES.md). Engine signatures are in [ENGINE-API.md](ENGINE-API.md).

## 1. Game setup

| Aspect | Detail |
| --- | --- |
| In scope | New Classic match for 2 to 8 players, on the 42 or 48 territory map, with the `GameSettings` of SPEC 4.1: RANDOM, GRAB or ELECTION allocation, AUTOMATIC or MANUAL deployment, ASCENDING or FIXED_SET trades, and five victory goals. |
| Out of scope | Same-Time mode, per-island selection. |
| Entry points | `RiskEngine.createNewGame`, `LocalSessionGateway.startNewGame`, lobby button "Avvia Nuova Partita". |
| Files | `src/engine/risk-engine.ts`, `src/engine/rules/setup.helper.ts`, `src/services/gateway/local-session.gateway.ts`, `components/election-auction/`. |

- RANDOM: territories are shuffled with the seeded PRNG and dealt round-robin, one army each.
- GRAB: players claim one free territory each, in turn order, in phase `SETUP_ALLOCATION`.
- ELECTION: an open auction, one lot at a time. The host gateway runs the clock and sends `CLOSE_AUCTION_LOT`.
- CAPITAL victory adds `SETUP_CAPITAL`: each player picks a secret capital, revealed once all have chosen.
- AUTOMATIC deployment drops remaining armies one by one on random owned territories.
  MANUAL deployment adds `SETUP_DEPLOYMENT`: each player places the whole remaining pool in turn.
- The deck is created and shuffled, and player one gets reinforcements for turn 1.
- The game id is `risik2-<seed>`. The gateway draws the seed from `crypto.getRandomValues`.

## 2. Map and territory graph

| Aspect | Detail |
| --- | --- |
| In scope | 6 continents, 42 base territories and 6 Risk II islands, adjacency lists, continent bonuses, SVG centroids. |
| Out of scope | Per-island selection, custom continent bonus modes, real territory shapes (`svgPath` is never filled). |
| Files | `src/engine/map/`. |

- `buildMapGraph('CLASSIC_42')` drops the six `isRisk2Exclusive` territories and prunes their edges.
- `validateGraphSymmetry` reports one-way edges. No test calls it yet.
- `getLargestConnectedEmpireSize` finds the biggest connected group of owned territories with BFS.

## 3. Reinforcement phase (`DEPLOY`)

| Aspect | Detail |
| --- | --- |
| In scope | Army count at turn start, deploy on own territories, per-territory turn cap, breakdown display. |
| Out of scope | Placing armies on a capital, hidden simultaneous placement. |
| UI | Click an own territory, pick an amount with the slider, press "Piazza" or "Max". Badges show `deployed/max`. |
| Files | `rules/reinforcements.helper.ts`, `risk-engine.ts` (`handleDeploy`), `map-board.ts`. |

- The turn total uses owned territories, the largest connected empire and full continents.
- Each territory accepts at most `1 + friendly neighbors` armies per turn.
- If every owned territory is capped while armies remain, the cap is lifted.
- When the pool reaches zero, the phase moves to `ATTACK` automatically.
- A player with 5 or more cards cannot deploy until a set is traded.

## 4. Card trading

| Aspect | Detail |
| --- | --- |
| In scope | 1 card per map territory plus 2 jokers, sets of three, ascending value scale, +2 bonus on each owned card territory, forced trade after inheriting 6 or more cards. |
| Out of scope | FIXED_SET value mode, manual card choice in the UI. |
| Files | `rules/cards.helper.ts`, `risk-engine.ts` (`handleTradeCards`). |

- A valid set is three equal symbols, three different symbols, or any set with a joker.
- Trading is allowed only in `DEPLOY` and adds armies to the reinforcement pool.
- Traded cards go to the discard pile, which is reshuffled when the deck runs out.
- The UI offers the first valid set found in hand through the "Gioca Tris" button.

## 5. Attack (`ATTACK`)

| Aspect | Detail |
| --- | --- |
| In scope | Attack an adjacent enemy territory from an owned one with 2 or more armies, single roll or blitz. |
| Out of scope | Alliances, retreat as a command, Same-Time orders and d12 dice. |
| UI | Select source, then target. The combat modal shows the dice and offers roll again, blitz or close. |
| Files | `risk-engine.ts` (`handleAttack`), `map-board.html` (combat modal). |

- SINGLE rolls one round. The UI always requests 3 dice, capped by available armies.
- BLITZ repeats rounds until the defender is wiped out or the attacker has 1 army left.
- Every attack produces a `CombatReport` with rolls, duels, losses and rounds fought.
- On conquest the territory changes owner and the minimum occupying force moves in.

## 6. Occupation (`OCCUPY`)

| Aspect | Detail |
| --- | --- |
| In scope | Choose extra armies to move after a conquest. |
| Out of scope | Nothing planned. |
| Files | `risk-engine.ts` (`handleOccupy`), combat modal and bottom panel in `map-board.html`. |

- If more armies than the minimum could move, the phase becomes `OCCUPY`.
- `OCCUPY_TERRITORY` moves 0 to `maxArmies` extra armies, then the phase returns to `ATTACK`.
- The AI moves 70 percent of the maximum if the source still borders an enemy, otherwise all.

## 7. Tactical move (`FORTIFY`)

| Aspect | Detail |
| --- | --- |
| In scope | After attacks, move armies from one source to one or more adjacent owned territories. |
| Out of scope | Moves along chains of territories, a second source in the same turn. |
| Files | `risk-engine.ts` (`handleFortify`), `map-board.ts` (`onTerritoryClick`, `executeFortify`). |

- The first move locks the source in `fortifySourceId` for the rest of the turn.
- Further moves must start from the locked source and leave at least 1 army there.

## 8. End of turn and card draw

| Aspect | Detail |
| --- | --- |
| In scope | Card draw after at least one conquest, next living player, turn counter, new reinforcements. |
| Out of scope | Round-based simultaneous turns. |
| Files | `risk-engine.ts` (`handleEndTurn`, `drawCardForPlayer`). |

- `END_TURN` is refused during `DEPLOY` and `OCCUPY`. It is allowed from `ATTACK` and `FORTIFY`.
- The turn number increases when play wraps back to player index 0.

## 9. Elimination and victory

| Aspect | Detail |
| --- | --- |
| In scope | Eliminate a player who loses the last territory, transfer of their cards, total domination victory. |
| Out of scope | 60 and 80 percent domination, missions, capitals. |
| Files | `risk-engine.ts` (`checkPlayerElimination`). |

- The conqueror receives all cards of the eliminated player.
- When one player is left, `winnerId` is set and the phase becomes `GAME_OVER`.
- The bottom panel then offers a button to start a new game.

## 10. AI generals

| Aspect | Detail |
| --- | --- |
| In scope | Four profiles (CAMPBELL, VAUBAN, MARLBOROUGH, NAPOLEON), one command per step, all Classic phases. |
| Out of scope | The 16 historical generals of SPEC, Web Worker execution, diplomacy, memory of grudges. |
| Files | `src/engine/ai/ai-bot.ts`, `LocalSessionGateway.scheduleAiIfNeeded`. |

- The gateway runs one AI command every 350 ms while an AI player is active.
- If an AI command fails, the gateway forces `END_TURN` for that AI.
- Heuristics per phase are documented in [ENGINE-API.md](ENGINE-API.md#ai).

## 11. Lobby

| Aspect | Detail |
| --- | --- |
| In scope | Map variant, game settings, 2 to 8 slots, human or AI type per slot, name and color editing, start, save and load. |
| Out of scope | Tournament mode, player profiles. |
| Files | `components/game-lobby/`, `LocalSessionGateway` lobby signals. |

- Default lobby: one human host and three AI generals on the 48 territory map.
- Slot ids are renumbered `p1..pN` on start and on removal.
- A guest sees the configuration read-only and can claim a free slot with "Prendi Posto".
- "Torna alla Mappa" closes the lobby and resumes the current match.

## 12. Online multiplayer (P2P)

| Aspect | Detail |
| --- | --- |
| In scope | Host a room with a short code, join as guest, slot claim, reconnection after reload, command forwarding, state sync. |
| Out of scope | TURN servers, room passwords, chat, Same-Time secret orders. |
| Details | [MULTIPLAYER.md](MULTIPLAYER.md), including known security issues. |

## 13. Saves

| Aspect | Detail |
| --- | --- |
| In scope | Autosave after each successful command and AI step, named manual saves, load, delete, list. |
| Out of scope | Save export or import, cloud sync, tournament and hall of fame records. |
| Details | [PERSISTENCE-AND-PWA.md](PERSISTENCE-AND-PWA.md). |

Guests cannot save or load. Their screen shows the host's state.

## 14. PWA and offline play

| Aspect | Detail |
| --- | --- |
| In scope | Web manifest, icons, Angular service worker with prefetch, install button, online indicator. |
| Out of scope | Tauri desktop packaging. |
| Details | [PERSISTENCE-AND-PWA.md](PERSISTENCE-AND-PWA.md). |

## 15. Map board UI

| Aspect | Detail |
| --- | --- |
| In scope | SVG board 1200 by 650, routes between centroids, wrap-around Pacific routes, phase HUD, card tray, error banner. |
| Out of scope | The five map views of SPEC section 10, real territory shapes, animated attack arrows. |
| Files | `components/map-board/`. |

- A route whose endpoints are more than 650 units apart is drawn as two half lines to the map edges.
- Valid targets for the selected source glow.
- The top HUD shows turn, phase, next trade value and each player's territory and card counts.
- The card tray shows the local viewer's cards, or the active player's cards offline.
- While another player or the AI acts, the panel shows whose turn it is and a "last battle" button.
