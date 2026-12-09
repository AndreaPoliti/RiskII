# GameSettings: setup modes, card modes, victory conditions, 8 players

Status: `in-progress`

Source: [SPEC 4.1 and 4.2](../SPEC.md), task WS6-T2 of [_fix-known-issues.md](_fix-known-issues.md).
Each engine change starts with a failing Vitest test. The engine stays pure and deterministic.
Out of scope: `gameMode: 'SAME_TIME'` (Epic 3, WS6-T4) and a custom selection of the 6 extra territories.

## Decisions

- Victory thresholds follow the SPEC table literally: 80% = 34/42 and 38/48; 60% = 25/42 and 33/48.
- DOMINATION_80 and DOMINATION_60 are checked at the end of the active player's turn.
- MISSION: a mixed deck. Continent pairs (some with a third continent of choice), "control N territories",
  "control N territories with 2+ armies", and "eliminate player X" per opponent. If X is the holder or is
  eliminated by someone else, the mission becomes the 60% threshold. The holder claims with `CLAIM_MISSION_VICTORY`.
- CAPITAL: each player picks a capital among owned territories; picks stay hidden until all have chosen.
  Win by holding the own capital and owning enemy capitals: 2-3 players all, 4 players 2, 5-6 players 3, 7-8 players 4.
- ELECTION: an open auction, not sealed bids (SPEC 4.1 corrected). Lots in a PRNG-shuffled order, base 0.
  Raises of +5 or +10 over the high bid; budget 1000 points; leftover points are lost. The host gateway runs the clock:
  max 60 s per lot; after 5 s without bids a 5 s countdown starts and a bid resets it. An unsold lot returns to the
  end of the queue once; unsold again, it goes to the player with fewest territories, PRNG on ties.
  Closing a lot is the `CLOSE_AUCTION_LOT` command, sent only by the host gateway, never accepted from guests.
- GRAB: players claim one free territory at a time in turn order until the map is full.
- MANUAL deployment: in turn order, each player places the whole remaining pool on owned territories,
  with no 1+neighbors cap; an empty pool passes to the next player.
- Setup order: allocation, then capital choice, then deployment, then the first DEPLOY turn.
- Starting armies follow SPEC 4.2 for 2 to 8 players and both map sizes.
- Saves without settings load with the defaults: RANDOM, AUTOMATIC, ASCENDING, DOMINATION_100.

## WS1 Settings model and 8 players

- [x] WS1-T1 Add `GameSettings` to `FullGameState` and `createNewGame`, with defaults for old saves.
- [x] WS1-T2 Starting armies from SPEC 4.2 for 2 to 8 players on 42 and 48 territories.
- [x] WS1-T3 Lobby: up to 8 slots, 8 colors, settings controls; settings travel in `LOBBY_SYNC`.

## WS2 Card trade mode

- [x] WS2-T1 `FIXED_SET`: three infantry 4, three cavalry 6, three artillery 8, one of each or any wild 10.

## WS3 Domination victory

- [x] WS3-T1 DOMINATION_80 and DOMINATION_60 with the SPEC thresholds, checked at END_TURN.

## WS4 Allocation: GRAB and ELECTION

- [x] WS4-T1 `SETUP_ALLOCATION` phase with `CLAIM_TERRITORY` for GRAB.
- [x] WS4-T2 ELECTION auction state, `PLACE_BID` and `CLOSE_AUCTION_LOT`, requeue of unsold lots.
- [x] WS4-T3 Host auction clock in the gateway, broadcast to guests; guests cannot close lots.

## WS5 Manual deployment and capitals

- [x] WS5-T1 `SETUP_DEPLOYMENT` for MANUAL deployment through `DEPLOY_ARMIES`.
- [x] WS5-T2 `SETUP_CAPITAL` with `CHOOSE_CAPITAL`, hidden until all chose; CAPITAL victory check.

## WS6 Missions

- [x] WS6-T1 Mission deck, dealt from the PRNG; the view shows only the viewer's mission.
- [x] WS6-T2 `CLAIM_MISSION_VICTORY` with the elimination fallback to 60%.

## WS7 AI, UI and docs

- [x] WS7-T1 AI moves for every setup phase, bids, capital choice and mission claims.
- [x] WS7-T2 UI for setup phases, auction, capital, mission and the settings summary.
- [x] WS7-T3 SPEC 4.1 and 8 updated for the open auction; docs and ADR.

## Dependency graph

| From | To | Kind |
| --- | --- | --- |
| WS1 | WS2, WS3, WS4, WS5, WS6 | Depends on: the settings model. |
| WS4 | WS5 | Shared files: setup phases in `risk-engine.ts`. |
| WS5 | WS6 | Shared files: victory checks in `risk-engine.ts`. |
| WS2, WS3, WS4, WS5, WS6 | WS7 | Depends on: engine phases and commands. |

```text
WS1 settings model
  -> WS2 card trade mode
  -> WS3 domination victory
  -> WS4 allocation
       -> WS5 deployment and capitals
            -> WS6 missions
                 -> WS7 AI, UI and docs
```
