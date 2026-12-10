# Engine API

Reference for the pure TypeScript engine in `src/engine/`. Import it through the `@engine/*` alias.

## RiskEngine

Source: `src/engine/risk-engine.ts`.

| Member | Description |
| --- | --- |
| `static createNewGame({ mapVariant, players, seed, settings? })` | Builds a new match with `GameSettings` merged over `DEFAULT_GAME_SETTINGS`: runs the automatic setup steps and stops at the first `SETUP_*` phase that needs players, or at the first `DEPLOY` turn. Throws for fewer than 2 or more than 8 players. |
| `constructor(initialState: FullGameState)` | Restores a match from a saved state. Deep clones it and fills fields that older saves lack: `deployedThisTurn`, `setTradedThisTurn` (`false`), `firstPlayerIndex` (`0`), `setupPlacedThisTurn` (`0`), `fortifySourceId`, `combatSequence`, `settings` (`deployCap` defaults to `FRIENDLY_NEIGHBORS`), `auction`, `pendingCapitals`, `capitals`, `missions`, `lastCombat.id`. |
| `dispatch(command: GameCommand): ActionResult` | Validates and applies one command. |
| `getPlayerView(viewerId: string \| null): PlayerViewState` | Returns a deep-cloned view without PRNG state and deck contents. Only the viewer's hand is visible; `null` hides every hand. |
| `getFullState(): FullGameState` | Returns a deep clone of the full state, used for saves. |
| `getMapGraph(): MapGraph` | Returns the graph for the match's map variant. |

`dispatch` first refuses any command after `GAME_OVER`. `PLACE_BID` and `CLOSE_AUCTION_LOT` skip the turn check;
every other command whose `playerId` is not the active player is refused.
A failed command returns `{ success: false, error, state }` and leaves the state untouched.

## Commands

All commands carry `playerId`. Error messages are Italian, user-facing strings.

| Type | Payload | Phase | Effect |
| --- | --- | --- | --- |
| `CLAIM_TERRITORY` | `territoryId` | `SETUP_ALLOCATION` (GRAB) | Claims a free territory with 1 army, passes to the next player. |
| `PLACE_BID` | `raise: 5 \| 10` | `SETUP_ALLOCATION` (ELECTION) | Raises the high bid on the current lot. Any living player except the leader, within the budget. |
| `CLOSE_AUCTION_LOT` | none | `SETUP_ALLOCATION` (ELECTION) | Awards the lot, requeues it once if unsold, or gives it to the player with fewest territories. Sent by the host clock only. |
| `CHOOSE_CAPITAL` | `territoryId` | `SETUP_CAPITAL` | Records a hidden capital on an own territory. All capitals are revealed once every living player chose. |
| `TRADE_CARDS` | `cardIds: [string, string, string]` | `DEPLOY` | Adds the set value to the pool, +2 on each owned card territory. Refused after a set this turn, or for a set the `cardTradeMode` does not accept. |
| `DEPLOY_ARMIES` | `territoryId`, `armies` | `SETUP_DEPLOYMENT`, `DEPLOY` | Setup: places any part of the pool, at most 3 per step under `ROUND_ROBIN_3`. `DEPLOY`: places up to the pool, and up to the quota under `FRIENDLY_NEIGHBORS`; moves to `ATTACK` at pool 0. |
| `ATTACK` | `fromId`, `toId`, `mode: 'SINGLE' \| 'BLITZ'`, `attackerDice?: 1 \| 2 \| 3` | `ATTACK` | Rolls dice, writes `lastCombat`, may conquer. |
| `OCCUPY_TERRITORY` | `armiesToMove` | `OCCUPY` | Moves extra armies, back to `ATTACK`. |
| `END_ATTACK_PHASE` | none | `ATTACK` | Moves to `FORTIFY`. |
| `FORTIFY` | `fromId`, `toId`, `armies` | `FORTIFY` | Moves armies and locks the source. |
| `END_TURN` | none | `ATTACK`, `FORTIFY` | Draws a card if earned and activates the next player. |

Requested army counts are floored and clamped to the allowed maximum instead of being refused.
After every successful command outside the setup, `dispatch` calls `findWinner` and ends the match with `GAME_OVER` if a goal is met.
There is no claim command: missions, capitals and domination are all detected by the engine.

## State model

All types below live in `src/engine/models/game.models.ts`.

### FullGameState

| Field | Meaning |
| --- | --- |
| `gameId` | `risik2-<seed>`. |
| `mapVariant` | `'RISK_II_48'` or `'CLASSIC_42'`. |
| `settings: GameSettings` | `territoryAllocation`, `initialDeployment`, `deployCap`, `cardTradeMode`, `victoryCondition`. |
| `rngState` | Current Mulberry32 state. |
| `firstPlayerIndex` | Player drawn from the seed who opens the setup and every round. |
| `turnNumber`, `activePlayerIndex`, `phase` | Turn position. `phase` is a `TurnPhase`: three `SETUP_*` phases, `DEPLOY`, `ATTACK`, `OCCUPY`, `FORTIFY`, `GAME_OVER`. |
| `players: PlayerState[]` | Config plus `isEliminated`, `eliminatedBy`, `reinforcementsAvailable`, `conqueredTerritoryThisTurn`, `cards`. |
| `territories` | `Record<TerritoryId, { id, ownerId, armies }>`. `ownerId` is `null` only while GRAB or ELECTION allocate the map. |
| `deployedThisTurn` | Armies placed per territory this turn, for the quota. |
| `setupPlacedThisTurn` | Armies the active player placed in the current `ROUND_ROBIN_3` step. |
| `fortifySourceId` | Locked tactical move source, or `null`. |
| `deck`, `discardPile`, `cardTradesCount` | Card state. |
| `setTradedThisTurn` | Whether the active player traded a set this turn. |
| `combatSequence` | Number of combats resolved, the source of `CombatReport.id`. |
| `pendingOccupation` | `{ fromId, toId, minArmies, maxArmies }` during `OCCUPY`. |
| `lastCombat: CombatReport` | Last battle, shown by the combat modal. |
| `lastReinforcementBreakdown` | How the current pool was computed. |
| `winnerId` | Set at `GAME_OVER`. |
| `auction: AuctionState \| null` | ELECTION auction: `currentTerritoryId`, `queue`, `requeued`, `highBid`, `highBidderId`, `budgets`. |
| `pendingCapitals`, `capitals` | Capitals chosen but hidden, and capitals revealed, by player. |
| `missions` | Secret `MissionCard` per player: `CONTINENTS`, `TERRITORIES` or `ELIMINATE`. |

`GameSettings`, `DEFAULT_GAME_SETTINGS` (RANDOM, AUTOMATIC, FRIENDLY_NEIGHBORS, ASCENDING, DOMINATION_100), `MIN_PLAYERS` (2),
`MAX_PLAYERS` (8) and `ELECTION_BUDGET` (1000) live in the same file.

`src/engine/models/rule-presets.ts` holds `RULE_PRESETS` (`RISIKO_CLASSIC` and `HOUSE`, each a `mapVariant` and `GameSettings`)
and `matchPreset(mapVariant, settings)`, which returns the preset id or `CUSTOM`.

### PlayerViewState

`Omit<FullGameState, 'rngState' | 'deck' | 'discardPile'> & { deckCount: number }`.
Every player's cards except the viewer's become placeholders `{ id: 'hidden_<player>_<n>', territoryId: null, symbol: 'INFANTRY' }`.
The card count stays visible. `missions` and `pendingCapitals` keep only the viewer's entry, and a `null` viewer gets none.

### CombatReport

Holds both territories and players, the last round's sorted rolls and duels, total losses, remaining armies, `conquered` and `roundsFought`.
`id` is the combat number in the match, taken from `FullGameState.combatSequence`. The map board uses it to know whether the modal was dismissed.

### ActionResult

`{ success: boolean; error?: string; state: PlayerViewState }`. The state is the view of the command's `playerId`.

## Map helpers

These functions live in `src/engine/map/map-graph.helper.ts`.

| Function | Description |
| --- | --- |
| `buildMapGraph(variant = 'RISK_II_48')` | Filters exclusive territories for `CLASSIC_42` and prunes their edges. |
| `areTerritoriesAdjacent(graph, a, b)` | True if `b` is a neighbor of `a` in the active variant. |
| `validateGraphSymmetry(graph)` | List of asymmetric or dangling edges. |

`TerritoryNode` holds `id`, Italian `name`, `continentId`, `isRisk2Exclusive`, `centroid` on a 1200 by 650 canvas and `neighbors`.

## Rule helpers

`src/engine/rules/reinforcements.helper.ts`:

- `calculateReinforcements(graph, territories, playerId)` returns a `ReinforcementBreakdown`: `max(1, floor(owned / 3))` plus continent bonuses.
- `getTerritoryDeployQuota(graph, territories, deployedThisTurn, territoryId, playerId, pool)` returns `{ friendlyNeighborsCount, maxPerTurn, alreadyDeployed, remainingAllowed, isCapBypassed }`.

`src/engine/rules/cards.helper.ts`:

- `createShuffledDeck(graph, rng)` builds the territory cards and 2 jokers, then shuffles.
- `isValidCardSet(cards, mode)` checks a set of three. `FIXED_SET` accepts a joker only with two equal cards.
- `findValidCardSetInHand(hand, mode)` returns the first valid set for the mode, or `null`.
- `getCardTradeBonus(mode, tradesCount, cards)` returns the value of the next trade: the global scale for `ASCENDING`, the set value for `FIXED_SET` (artillery 4, infantry 6, cavalry 8, mixed 10, joker 12).

`src/engine/rules/starting-armies.helper.ts`:

- `getStartingArmies(playerCount, variant)` returns the SPEC 4.2 pool, or throws outside 2 to 8 players.

`src/engine/rules/setup.helper.ts`:

- `claimTerritory(territory, player)` gives a free territory 1 army from the player's pool.
- `distributeRemainingArmies(territories, players, rng)` places every remaining pool at random, for AUTOMATIC deployment.
- `createAuction(lots, playerIds)` opens the ELECTION auction on the first lot, with `ELECTION_BUDGET` each.
- `pickPlayerWithFewestTerritories(territories, players, rng)` breaks ties with the PRNG.

`src/engine/rules/victory.helper.ts`:

- `getDominationThreshold(condition, variant)` returns 42/48, 34/38 or 25/33, or `null` for MISSION and CAPITAL.
- `getRequiredEnemyCapitals(playerCount)` and `hasCapitalVictory(state, playerId)` implement the CAPITAL goal.
- `countOwnedTerritories(state, playerId, minArmies = 1)` and `isMissionAccomplished(state, graph, playerId)` implement the MISSION goal.
- These functions read a `VictoryInput`, which a `PlayerViewState` satisfies, so the AI can check its own goal.
- `findWinner(state, graph)` returns the first living player who meets the goal, the active player first, or `null`.

`src/engine/rules/missions.helper.ts`:

- `createMissionDeck(graph, playerIds)` builds continent, territory and elimination missions.
- `dealMissions(graph, playerIds, rng)` shuffles the deck and deals one mission per player.

## PRNG

Implemented in `src/engine/utils/prng.ts`.

- `nextRandom(state)` returns `{ value in [0, 1), nextState }`. It is a pure function.
- `SeededRng` wraps a state and offers `nextFloat`, `nextInt(min, max)`, `rollDie(sides = 6)` and `shuffle(items)`.
- Each handler creates a `SeededRng` from `rngState` and writes `rng.state` back when done.

## AI

Profiles and heuristics are in `src/engine/ai/ai-bot.ts`.

`computeNextAiCommand(view, graph)` returns one command for the active AI player.
In a `SETUP_*` phase it delegates to `computeSetupCommand` in `src/engine/ai/ai-setup.ts`.

| Profile | Title | Min attack ratio | Min army advantage | Continent focus |
| --- | --- | --- | --- | --- |
| `CAMPBELL` | Brigadier Campbell (Prudente) | 1.7 | 3 | 20. |
| `VAUBAN` | Maresciallo Vauban (Fortificatore) | 1.5 | 2 | 35. |
| `MARLBOROUGH` | Duca di Marlborough (Bilanciato) | 1.3 | 2 | 30. |
| `NAPOLEON` | Generale Bonaparte (Aggressivo) | 1.1 | 1 | 40. |

Heuristics per phase:

- **DEPLOY:** trade the first valid set for the card mode, once per turn. Otherwise score the territories and deploy on the best one: the whole pool without a cap, or the most the quota allows under `FRIENDLY_NEIGHBORS`.
- **Deploy score:** the sum of four terms.
  - 25 if the territory borders an enemy.
  - Continent completion ratio times the profile's continent focus.
  - Twice the army gap to the weakest enemy neighbor.
  - The number of enemy neighbors.
- **ATTACK:** pick the pair with the best `ratio * 10 + advantage + 5 if same continent`, among pairs meeting both thresholds. Always BLITZ. If none qualifies, end the attack phase.
- **OCCUPY:** move all extra armies, or 70 percent if the source still borders an enemy.
- **FORTIFY:** move all spare armies from an interior territory to an adjacent front-line territory, then end the turn.

Setup heuristics, in `ai-setup.ts`:

- **Setup value** of a territory: continent share times the continent focus, plus 4 per own neighbor, plus `12 - continent size`.
- **GRAB:** claim the free territory with the best setup value.
- **Capital:** pick the own territory with the fewest enemy neighbors, then the most armies.
- **Setup deployment:** place the whole pool on the best front-line territory, favoring the own capital. Under `ROUND_ROBIN_3`, place only the armies left in the 3-army step.
- **Auction (`computeAiBid`):** raise by 5 while the bid stays under two limits. Returns `null` to stay out.
  - The lot's value: 20 plus its setup value with a continent focus of 40.
  - The budget spread over the territories still needed, plus 10.

A missing `aiGeneralId` falls back to `MARLBOROUGH`. The gateway passes `getPlayerView(aiPlayerId)`, so the AI sees only its own hand and mission.
`AI_GENERALS` exports the four profiles; the lobby lists them as slot types.
