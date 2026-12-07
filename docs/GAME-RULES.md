# Game rules as implemented

This page describes the rules that `RiskEngine` enforces today. Only the Classic mode exists.
Every rule notes the matching [SPEC.md](SPEC.md) section and whether the code follows it.

## Turn structure

```mermaid
stateDiagram-v2
  [*] --> DEPLOY
  DEPLOY --> ATTACK: pool reaches 0
  ATTACK --> OCCUPY: conquest with a choice of armies
  OCCUPY --> ATTACK: OCCUPY_TERRITORY
  ATTACK --> FORTIFY: END_ATTACK_PHASE
  ATTACK --> DEPLOY: END_TURN (next player)
  FORTIFY --> DEPLOY: END_TURN (next player)
  ATTACK --> GAME_OVER: last opponent eliminated
```

| Phase | Allowed commands |
| --- | --- |
| `DEPLOY` | `TRADE_CARDS`, `DEPLOY_ARMIES`. |
| `ATTACK` | `ATTACK`, `END_ATTACK_PHASE`, `END_TURN`. |
| `OCCUPY` | `OCCUPY_TERRITORY`. |
| `FORTIFY` | `FORTIFY`, `END_TURN`. |
| `GAME_OVER` | None. |

Only the active player may send commands. SPEC names the phases `CLASSIC_REINFORCE`, `CLASSIC_ATTACK` and so on (SPEC 8).

## Setup

Starting armies per player depend only on the player count:

| Players | Armies |
| --- | --- |
| 2 | 40. |
| 3 | 35. |
| 4 | 30. |
| 5 | 25. |
| 6 | 20. |
| Other | 30. |

SPEC 4.2 adds 7 and 8 players and higher values on the 48 territory map. Neither is implemented.
Territories are dealt at random (SPEC `RANDOM` mode) and armies are spread at random (SPEC `AUTOMATIC` mode).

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
| Value | Global scale 4, 6, 8, 10, 12, 15, then +5 per trade | Same as `ASCENDING`. |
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
- The last player standing wins and the phase becomes `GAME_OVER`.
- Only total domination exists. SPEC 4.1 also lists 80 and 60 percent domination, missions and capitals.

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
