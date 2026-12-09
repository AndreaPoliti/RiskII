# Game rules as implemented

This page describes the rules that `RiskEngine` enforces in version 0.2.0. Only the Classic mode exists.
Every rule notes the matching [SPEC.md](SPEC.md) section and whether the code follows it.

## Turn structure

```mermaid
stateDiagram-v2
  [*] --> SETUP_ALLOCATION: GRAB or ELECTION
  [*] --> SETUP_CAPITAL: RANDOM, CAPITAL goal
  [*] --> SETUP_DEPLOYMENT: RANDOM, MANUAL
  [*] --> DEPLOY: RANDOM, AUTOMATIC
  SETUP_ALLOCATION --> SETUP_CAPITAL: map full, CAPITAL goal
  SETUP_ALLOCATION --> SETUP_DEPLOYMENT: map full, MANUAL
  SETUP_ALLOCATION --> DEPLOY: map full
  SETUP_CAPITAL --> SETUP_DEPLOYMENT: all capitals chosen, MANUAL
  SETUP_CAPITAL --> DEPLOY: all capitals chosen
  SETUP_DEPLOYMENT --> DEPLOY: every pool placed
  DEPLOY --> ATTACK: pool reaches 0
  ATTACK --> OCCUPY: conquest with a choice of armies
  OCCUPY --> ATTACK: OCCUPY_TERRITORY
  OCCUPY --> DEPLOY: hand of 6 or more cards
  ATTACK --> DEPLOY: conquest leaves 6 or more cards
  ATTACK --> FORTIFY: END_ATTACK_PHASE
  ATTACK --> DEPLOY: END_TURN (next player)
  FORTIFY --> DEPLOY: END_TURN (next player)
  ATTACK --> GAME_OVER: victory goal met
  FORTIFY --> GAME_OVER: domination at END_TURN
```

| Phase | Allowed commands |
| --- | --- |
| `SETUP_ALLOCATION` | `CLAIM_TERRITORY` (GRAB). `PLACE_BID` and `CLOSE_AUCTION_LOT` (ELECTION). |
| `SETUP_CAPITAL` | `CHOOSE_CAPITAL`. |
| `SETUP_DEPLOYMENT` | `DEPLOY_ARMIES`. |
| `DEPLOY` | `TRADE_CARDS`, `DEPLOY_ARMIES`, `CLAIM_MISSION_VICTORY`. |
| `ATTACK` | `ATTACK`, `END_ATTACK_PHASE`, `END_TURN`, `CLAIM_MISSION_VICTORY`. |
| `OCCUPY` | `OCCUPY_TERRITORY`, `CLAIM_MISSION_VICTORY`. |
| `FORTIFY` | `FORTIFY`, `END_TURN`, `CLAIM_MISSION_VICTORY`. |
| `GAME_OVER` | None. |

Only the active player may send commands, except `PLACE_BID`, which any living player may send, and
`CLOSE_AUCTION_LOT`, which the host gateway clock sends. `CLAIM_MISSION_VICTORY` needs the MISSION goal.
SPEC names the phases `CLASSIC_REINFORCE`, `CLASSIC_ATTACK` and so on (SPEC 8).

## Setup

Starting armies follow the SPEC 4.2 table for 2 to 8 players on both maps (`getStartingArmies`).
The pool includes the 1 army each claimed territory receives. Fewer than 2 or more than 8 players are refused.

| Setting | Rule |
| --- | --- |
| `RANDOM` | Territories are dealt at random, one army each. |
| `GRAB` | Players claim one free territory each, in turn, until the map is full. |
| `ELECTION` | Open auction of 1000 points each, lots in PRNG order from a bid of 0, raises of +5 or +10. |
| `AUTOMATIC` | Remaining armies are spread at random on owned territories. |
| `MANUAL` | Each player places the whole remaining pool in turn, with no per-territory cap. |

ELECTION details: a lot lasts at most 60 s. After 5 s with no raise a visible 5 s countdown starts, then the lot goes
to the high bidder, who pays the bid. A lot with no bid is requeued once, then goes to the player with the fewest
territories (PRNG breaks ties). Unspent points give no bonus. The leader cannot raise their own bid,
and a bid above the remaining budget is refused.
A player left without territories after allocation is eliminated before the first turn.

Setup order: allocation, then the capital choice (CAPITAL goal only), then deployment, then the first `DEPLOY` turn.
With AUTOMATIC deployment and no capital step, RANDOM places every army at creation.

## Reinforcements

The pool at turn start is:

```text
base  = max(3, floor((ownedTerritories + largestConnectedEmpire) / 3))
total = base + sum of bonuses of fully owned continents
```

`largestConnectedEmpire` is the size of the biggest group of owned territories linked by adjacency.
SPEC 5.1 uses `max(3, floor(owned / 3))`. The connected empire term is a Risk II house rule (see [ADR 006](adr/006-apply-risk-ii-house-rules-for-reinforcements-and-tactical-moves.md)).

Continent bonuses: North America 5, South America 2, Europe 5, Africa 3, Asia 7, Oceania 2.
They match SPEC 3.1. The bonus applies on both map variants.

### Deploy quota

A territory can receive at most `1 + number of adjacent owned territories` armies in one turn.
If every owned territory has reached its quota and armies remain, the quota is lifted for all territories.
The quota is not part of SPEC. It is a house rule.

### Card trade

| Rule | Implementation | SPEC 5.1 |
| --- | --- | --- |
| Valid set | Three equal, three different, or any set with a joker | Same. |
| Value | `ASCENDING`: global scale 4, 6, 8, 10, 12, 15, then +5. `FIXED_SET`: infantry 4, cavalry 6, artillery 8, mixed or joker 10 | Same. |
| Owned card territory | +2 armies placed directly on every owned territory shown on the set | Once per card. |
| Forced trade | At 5 or more cards, `DEPLOY_ARMIES` is refused until a trade | Same. |

The +2 armies ignore the deploy quota and do not use the pool.
Five cards always contain a valid set, so the forced trade can never block the game.

The deck has one card per map territory plus 2 jokers. Symbols cycle infantry, cavalry, artillery in map order.

## Attack

- The source must be owned, have at least 2 armies and be adjacent to an enemy target.
- The attacker rolls `min(requested, 3, armies - 1)` d6. BLITZ always uses the maximum.
- The defender rolls `min(3, defending armies)` d6. SPEC 5.2 says `min(2, ...)`.
- Dice are sorted high to low and compared pairwise. Ties go to the defender.
- BLITZ repeats rounds until the defender has 0 armies or the attacker has 1.

## Conquest and occupation

- The minimum force is the dice count of the last round, capped at `armies - 1`. It moves automatically.
- If the attacker can move more, the phase becomes `OCCUPY` with `maxArmies = remaining source armies - 1`.
- `OCCUPY_TERRITORY` moves between 0 and `maxArmies` extra armies.

## Elimination and victory

- A player with no territory left is marked eliminated, and the conqueror takes all their cards.
- When the conqueror then holds 6 or more cards, the phase returns to `DEPLOY` after the occupation.
  The 5-card rule forces trades, and the attack resumes once every traded army is placed (SPEC 5.2.4).
- The match ends with `GAME_OVER` when the `victoryCondition` of SPEC 4.1 is met:

| Goal | Rule |
| --- | --- |
| `DOMINATION_100` | Last player standing. |
| `DOMINATION_80` | 34 of 42 or 38 of 48 territories at the end of the own turn. |
| `DOMINATION_60` | 25 of 42 or 33 of 48 territories at the end of the own turn. |
| `MISSION` | `CLAIM_MISSION_VICTORY` once the secret mission is met. The deck mixes continent pairs, territory counts and eliminations. |
| `CAPITAL` | Keep the own capital and hold the enemy capitals required: all with 2-3 players, 2 with 4, 3 with 5-6, 4 with 7-8. Checked after every conquest. |

Every goal also ends the match when a single player is left.
Domination thresholds are checked at `END_TURN`, before the card draw.

### Missions

`createMissionDeck` builds the deck for each match, and `dealMissions` shuffles it with the PRNG and deals one card per player.

| Kind | Cards | Fulfilled when |
| --- | --- | --- |
| `CONTINENTS` | North America and Africa; North America and Oceania; Asia and South America; Asia and Africa; Europe and South America plus one more; Europe and Oceania plus one more | The listed continents are owned, plus the extra number of any other whole continents. |
| `TERRITORIES` | 24 territories; 18 territories with 2 or more armies each. Counts are scaled to the map size and rounded: 27 and 21 on 48 territories | The player owns that many territories with the minimum armies. |
| `ELIMINATE` | One per player, the holder included | The holder took the target's last territory. If the target is the holder, is missing, or fell to another player, the holder must own the 60 percent threshold instead: 25 of 42 or 33 of 48. |

The view shows only the viewer's mission. The AI claims as soon as its mission is fulfilled.

## Tactical move

- Allowed only after `END_ATTACK_PHASE`.
- Source and target must both be owned and adjacent. The source must keep at least 1 army.
- The first move locks the source. Later moves in the same turn may go to other neighbors of that source.
- SPEC 5.3 allows a single move between two adjacent territories per turn.

## End of turn

- The current player draws one card if they conquered at least one territory this turn.
- When the deck is empty, the discard pile is reshuffled with the seeded PRNG.
- The next non-eliminated player becomes active, and their reinforcement pool is computed.
- The turn number grows each time play wraps back to the first player.

## Randomness

All dice, shuffles and initial placement use `SeededRng`, a Mulberry32 generator.
Its 32-bit state is stored in `FullGameState.rngState`, so a saved game replays the same rolls.
The caller must pass the seed. The gateway draws it from `crypto.getRandomValues`.
