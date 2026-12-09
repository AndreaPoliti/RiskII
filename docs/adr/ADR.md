# Architecture Decision Records

Every decision this project has taken, newest first. The numbered files in
this directory are the source of truth; this index is generated from them by
`rule_tool_process_adr`, so editing it by hand is work the next call throws away.

## Index

| #                                                                                              | Title                                                                                | Date       | Status   | Tags                                  |
| ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ | ---------- | -------- | ------------------------------------- |
| [010](010-run-the-election-setup-as-an-open-auction-clocked-by-the-host.md)                    | Run the ELECTION setup as an open auction clocked by the host                        | 2026-12-09 | accepted | game-rules, spec, engine, multiplayer |
| [009](009-inject-the-session-through-a-gamesessiongateway-token-and-split-the-peerjs-trans.md) | Inject the session through a GameSessionGateway token and split the PeerJS transport | 2026-12-09 | accepted | architecture, multiplayer, api        |
| [008](008-require-a-viewer-for-every-player-view-and-bind-p2p-connections-to-one-secret.md)    | Require a viewer for every player view and bind P2P connections to one secret        | 2026-12-07 | accepted | security, multiplayer, engine         |
| [007](007-write-the-risk-ii-house-rules-and-the-per-card-2-bonus-into-spec.md)                 | Write the Risk II house rules and the per-card +2 bonus into SPEC                    | 2026-12-07 | accepted | game-rules, spec                      |
| [006](006-apply-risk-ii-house-rules-for-reinforcements-and-tactical-moves.md)                  | Apply Risk II house rules for reinforcements and tactical moves                      | 2026-12-07 | accepted | architecture, game-rules              |
| [005](005-persist-matches-in-indexeddb-through-dexie-with-an-autosave-slot.md)                 | Persist matches in IndexedDB through Dexie with an autosave slot                     | 2026-12-07 | accepted | architecture, storage, schema         |
| [004](004-use-host-authoritative-peer-to-peer-multiplayer-over-peerjs.md)                      | Use host-authoritative peer-to-peer multiplayer over PeerJS                          | 2026-12-07 | accepted | architecture, network, dependency     |
| [003](003-expose-only-a-projected-playerviewstate-to-the-ui-and-to-guests.md)                  | Expose only a projected PlayerViewState to the UI and to guests                      | 2026-12-07 | accepted | architecture, security                |
| [002](002-change-game-state-only-through-serializable-gamecommand-objects.md)                  | Change game state only through serializable GameCommand objects                      | 2026-12-07 | accepted | architecture, engine, api             |
| [001](001-keep-the-rules-engine-pure-and-deterministic-with-a-mulberry32-prng.md)              | Keep the rules engine pure and deterministic with a Mulberry32 PRNG                  | 2026-12-07 | accepted | architecture, engine                  |

## What each decision says

The opening sentence of each decision and of what it cost, lifted from the
file. Where a line stops short the rest is in the ADR.

| ADR                                                                                            | Decision                                                                                                                                                                                                                       | Consequence                                                                                                                                       |
| ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| [010](010-run-the-election-setup-as-an-open-auction-clocked-by-the-host.md)                    | The engine keeps an AuctionState (current lot, queue, high bid, leader, budgets of 1000) and accepts PLACE_BID {raise: 5\|10} from any player and CLOSE_AUCTION_LOT. Lots come in PRNG order from a bid of 0; a lot with no... | Positive: the engine stays deterministic and replayable, since time enters only as commands; all screens show the same lot, leader and countdown. |
| [009](009-inject-the-session-through-a-gamesessiongateway-token-and-split-the-peerjs-trans.md) | Components inject GAME_SESSION_GATEWAY, an InjectionToken for the GameSessionGateway interface, provided in root by LocalSessionGateway.                                                                                       | Positive: the UI depends on an interface, and the transport has its own spec.                                                                     |
| [008](008-require-a-viewer-for-every-player-view-and-bind-p2p-connections-to-one-secret.md)    | getPlayerView takes a required viewer, null meaning a spectator who sees no hand; dispatch returns the issuer view.                                                                                                            | Positive: no code path returns every hand, seats cannot be taken over, and replays are deterministic.                                             |
| [007](007-write-the-risk-ii-house-rules-and-the-per-card-2-bonus-into-spec.md)                 | Keep the code behavior and change SPEC: reinforcement base max(3, floor((owned + largest connected empire) / 3)), deploy cap 1 + friendly neighbors, defender up to 3 dice, tactical moves to several neighbors from one...    | Positive: SPEC and engine agree, and tests lock the card bonus and forced trade.                                                                  |
| [006](006-apply-risk-ii-house-rules-for-reinforcements-and-tactical-moves.md)                  | Reinforcement base is max(3, floor((owned + largest connected empire) / 3)) plus continent bonuses.                                                                                                                            | Positive: play favors connected territory and spreads armies.                                                                                     |
| [005](005-persist-matches-in-indexeddb-through-dexie-with-an-autosave-slot.md)                 | GameStorageService extends Dexie with database Risik2Database, version 1, table savedGames keyed by id with indexes updatedAt and mapVariant.                                                                                  | Positive: one call restores a match with its PRNG state.                                                                                          |
| [004](004-use-host-authoritative-peer-to-peer-multiplayer-over-peerjs.md)                      | One browser hosts the match and runs the only RiskEngine.                                                                                                                                                                      | Positive: no server cost and one source of truth.                                                                                                 |
| [003](003-expose-only-a-projected-playerviewstate-to-the-ui-and-to-guests.md)                  | RiskEngine.getPlayerView(viewerId) returns a deep clone without rngState, deck and discardPile, and adds deckCount.                                                                                                            | Positive: guests with a slot never receive secret data.                                                                                           |
| [002](002-change-game-state-only-through-serializable-gamecommand-objects.md)                  | Every action is a GameCommand union member carrying playerId.                                                                                                                                                                  | Positive: the same commands serve HotSeat, AI and P2P, and the host can rewrite playerId to stop spoofing.                                        |
| [001](001-keep-the-rules-engine-pure-and-deterministic-with-a-mulberry32-prng.md)              | All game rules live in src/engine as plain TypeScript with no Angular, DOM or storage access.                                                                                                                                  | Positive: rules are testable without a browser and a saved state replays the same dice.                                                           |

## By theme

Tags carried by 3 or more decisions. A decision appears under every
theme it carries, and the early ADRs that predate the tag field are listed last.

### architecture

- [009](009-inject-the-session-through-a-gamesessiongateway-token-and-split-the-peerjs-trans.md) Inject the session through a GameSessionGateway token and split the PeerJS transport
- [006](006-apply-risk-ii-house-rules-for-reinforcements-and-tactical-moves.md) Apply Risk II house rules for reinforcements and tactical moves
- [005](005-persist-matches-in-indexeddb-through-dexie-with-an-autosave-slot.md) Persist matches in IndexedDB through Dexie with an autosave slot
- [004](004-use-host-authoritative-peer-to-peer-multiplayer-over-peerjs.md) Use host-authoritative peer-to-peer multiplayer over PeerJS
- [003](003-expose-only-a-projected-playerviewstate-to-the-ui-and-to-guests.md) Expose only a projected PlayerViewState to the UI and to guests
- [002](002-change-game-state-only-through-serializable-gamecommand-objects.md) Change game state only through serializable GameCommand objects
- [001](001-keep-the-rules-engine-pure-and-deterministic-with-a-mulberry32-prng.md) Keep the rules engine pure and deterministic with a Mulberry32 PRNG

### engine

- [010](010-run-the-election-setup-as-an-open-auction-clocked-by-the-host.md) Run the ELECTION setup as an open auction clocked by the host
- [008](008-require-a-viewer-for-every-player-view-and-bind-p2p-connections-to-one-secret.md) Require a viewer for every player view and bind P2P connections to one secret
- [002](002-change-game-state-only-through-serializable-gamecommand-objects.md) Change game state only through serializable GameCommand objects
- [001](001-keep-the-rules-engine-pure-and-deterministic-with-a-mulberry32-prng.md) Keep the rules engine pure and deterministic with a Mulberry32 PRNG

### game-rules

- [010](010-run-the-election-setup-as-an-open-auction-clocked-by-the-host.md) Run the ELECTION setup as an open auction clocked by the host
- [007](007-write-the-risk-ii-house-rules-and-the-per-card-2-bonus-into-spec.md) Write the Risk II house rules and the per-card +2 bonus into SPEC
- [006](006-apply-risk-ii-house-rules-for-reinforcements-and-tactical-moves.md) Apply Risk II house rules for reinforcements and tactical moves

### multiplayer

- [010](010-run-the-election-setup-as-an-open-auction-clocked-by-the-host.md) Run the ELECTION setup as an open auction clocked by the host
- [009](009-inject-the-session-through-a-gamesessiongateway-token-and-split-the-peerjs-trans.md) Inject the session through a GameSessionGateway token and split the PeerJS transport
- [008](008-require-a-viewer-for-every-player-view-and-bind-p2p-connections-to-one-secret.md) Require a viewer for every player view and bind P2P connections to one secret

## Operating rules

- Write an ADR with rule_tool_process_adr when the project ADR policy allows it (default: at handoff; mid-task only under full).
- Never rewrite an accepted decision. Supersede it with a new one that says why.
- Never edit this file. Edit the ADR and let the next call regenerate it.
