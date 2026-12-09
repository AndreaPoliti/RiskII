# Engine API

Reference for the pure TypeScript engine in `src/engine/`. Import it through the `@engine/*` alias.

## RiskEngine

Source: `src/engine/risk-engine.ts`.

| Member | Description |
| --- | --- |
| `static createNewGame({ mapVariant, players, seed, settings? })` | Builds a new match with `GameSettings` (default `DEFAULT_GAME_SETTINGS`): runs the automatic setup steps and stops at the first `SETUP_*` phase that needs players. |
| `constructor(initialState: FullGameState)` | Restores a match from a saved state. Deep clones it and fills missing `deployedThisTurn` and `fortifySourceId`. |
| `dispatch(command: GameCommand): ActionResult` | Validates and applies one command. |
| `getPlayerView(viewerId: string \| null): PlayerViewState` | Returns a deep-cloned view without PRNG state and deck contents. Only the viewer's hand is visible; `null` hides every hand. |
| `getFullState(): FullGameState` | Returns a deep clone of the full state, used for saves. |
| `getMapGraph(): MapGraph` | Returns the graph for the match's map variant. |

`dispatch` first refuses any command after `GAME_OVER`, then any command whose `playerId` is not the active player.
A failed command returns `{ success: false, error, state }` and leaves the state untouched.

## Commands

All commands carry `playerId`. Error messages are Italian, user-facing strings.

| Type | Payload | Phase | Effect |
| --- | --- | --- | --- |
| `TRADE_CARDS` | `cardIds: [string, string, string]` | `DEPLOY` | Adds the set value to the pool, +2 on each owned card territory. |
| `DEPLOY_ARMIES` | `territoryId`, `armies` | `DEPLOY` | Places up to the quota and the pool; moves to `ATTACK` at pool 0. |
| `ATTACK` | `fromId`, `toId`, `mode: 'SINGLE' \| 'BLITZ'`, `attackerDice?: 1 \| 2 \| 3` | `ATTACK` | Rolls dice, writes `lastCombat`, may conquer. |
| `OCCUPY_TERRITORY` | `armiesToMove` | `OCCUPY` | Moves extra armies, back to `ATTACK`. |
| `END_ATTACK_PHASE` | none | `ATTACK` | Moves to `FORTIFY`. |
| `FORTIFY` | `fromId`, `toId`, `armies` | `FORTIFY` | Moves armies and locks the source. |
| `END_TURN` | none | `ATTACK`, `FORTIFY` | Draws a card if earned, activates the next player. |

Requested army counts are floored and clamped to the allowed maximum instead of being refused.

## State model

All types below live in `src/engine/models/game.models.ts`.

### FullGameState

| Field | Meaning |
| --- | --- |
| `gameId` | `risik2-<seed>`. |
| `mapVariant` | `'RISK_II_48'` or `'CLASSIC_42'`. |
| `rngState` | Current Mulberry32 state. |
| `turnNumber`, `activePlayerIndex`, `phase` | Turn position. |
| `players: PlayerState[]` | Config plus `isEliminated`, `reinforcementsAvailable`, `conqueredTerritoryThisTurn`, `cards`. |
| `territories` | `Record<TerritoryId, { id, ownerId, armies }>`. |
| `deployedThisTurn` | Armies placed per territory this turn, for the quota. |
| `fortifySourceId` | Locked tactical move source, or `null`. |
| `deck`, `discardPile`, `cardTradesCount` | Card state. |
| `pendingOccupation` | `{ fromId, toId, minArmies, maxArmies }` during `OCCUPY`. |
| `lastCombat: CombatReport` | Last battle, shown by the combat modal. |
| `lastReinforcementBreakdown` | How the current pool was computed. |
| `winnerId` | Set at `GAME_OVER`. |

### PlayerViewState

`Omit<FullGameState, 'rngState' | 'deck' | 'discardPile'> & { deckCount: number }`.
Every player's cards except the viewer's become placeholders `{ id: 'hidden_<player>_<n>', territoryId: null, symbol: 'INFANTRY' }`.
The card count stays visible.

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
| `getLargestConnectedEmpireSize(graph, owned)` | Size of the biggest connected owned group (BFS). |
| `validateGraphSymmetry(graph)` | List of asymmetric or dangling edges. |

`TerritoryNode` holds `id`, Italian `name`, `continentId`, `isRisk2Exclusive`, `centroid` on a 1200 by 650 canvas and `neighbors`.

## Rule helpers

`src/engine/rules/reinforcements.helper.ts`:

- `calculateRisk2Reinforcements(graph, territories, playerId)` returns a `ReinforcementBreakdown`.
- `getTerritoryDeployQuota(graph, territories, deployedThisTurn, territoryId, playerId, pool)` returns `{ friendlyNeighborsCount, maxPerTurn, alreadyDeployed, remainingAllowed, isCapBypassed }`.

`src/engine/rules/cards.helper.ts`:

- `createShuffledDeck(graph, rng)` builds the territory cards and 2 jokers, then shuffles.
- `isValidCardSet(cards)` checks a set of three.
- `findValidCardSetInHand(hand)` returns the first valid set, or `null`.
- `getCardTradeBonus(mode, tradesCount, cards)` returns the value of the next trade: the global scale for `ASCENDING`, the set value for `FIXED_SET`.
- `rules/victory.helper.ts`, `rules/missions.helper.ts` and `rules/setup.helper.ts` hold the SPEC 4.1 goals, the mission deck and the GRAB, ELECTION and deployment steps.

## PRNG

Implemented in `src/engine/utils/prng.ts`.

- `nextRandom(state)` returns `{ value in [0, 1), nextState }`. It is a pure function.
- `SeededRng` wraps a state and offers `nextFloat`, `nextInt(min, max)`, `rollDie(sides = 6)` and `shuffle(items)`.
- Each handler creates a `SeededRng` from `rngState` and writes `rng.state` back when done.

## AI

Profiles and heuristics are in `src/engine/ai/ai-bot.ts`.

`computeNextAiCommand(view, graph)` returns one command for the active AI player.

| Profile | Title | Min attack ratio | Min army advantage | Continent focus |
| --- | --- | --- | --- | --- |
| `CAMPBELL` | Brigadier Campbell (Prudente) | 1.7 | 3 | 20. |
| `VAUBAN` | Maresciallo Vauban (Fortificatore) | 1.5 | 2 | 35. |
| `MARLBOROUGH` | Duca di Marlborough (Bilanciato) | 1.3 | 2 | 30. |
| `NAPOLEON` | Generale Bonaparte (Aggressivo) | 1.1 | 1 | 40. |

Heuristics per phase:

- **DEPLOY:** trade the first valid set. Otherwise score territories that still have quota and deploy the most it allows on the best one.
- **Deploy score:** the sum of four terms.
  - 25 if the territory borders an enemy.
  - Continent completion ratio times the profile's continent focus.
  - Twice the army gap to the weakest enemy neighbor.
  - The number of enemy neighbors.
- **ATTACK:** pick the pair with the best `ratio * 10 + advantage + 5 if same continent`, among pairs meeting both thresholds. Always BLITZ. If none qualifies, end the attack phase.
- **OCCUPY:** move all extra armies, or 70 percent if the source still borders an enemy.
- **FORTIFY:** move all spare armies from an interior territory to an adjacent front-line territory, then end the turn.

A missing `aiGeneralId` falls back to `MARLBOROUGH`. The gateway passes an unfiltered view, so the AI can see every hand.
