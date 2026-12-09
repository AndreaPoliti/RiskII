# Pending: Run the ELECTION setup as an open auction clocked by the host

- **Date**: 2026-12-09
- **Status**: accepted
- **Tags**: game-rules, spec, engine, multiplayer
- **Author**: Andrea Politi <andreapoliti20@gmail.com>

## Context

SPEC 4.1 described ELECTION as sealed bids with leftover points turned into bonus armies. The product owner corrected it: every territory is auctioned in public, everyone sees the leader and the bid, raises are +5 or +10, a lot lasts at most 60 s and closes after 5 s of silence plus a visible 5 s countdown. The engine must stay pure and clock-free (ADR 001), and P2P play is host-authoritative (ADR 004).

## Decision

The engine keeps an AuctionState (current lot, queue, high bid, leader, budgets of 1000) and accepts PLACE_BID {raise: 5|10} from any player and CLOSE_AUCTION_LOT. Lots come in PRNG order from a bid of 0; a lot with no bid is requeued once, then goes to the player with the fewest territories (PRNG breaks ties); unspent points give no bonus. Only the host LocalSessionGateway owns the clock (250 ms tick, 5 s idle, 5 s countdown, 60 s cap), sends CLOSE_AUCTION_LOT, places AI bids, and broadcasts the countdown in STATE_SYNC; guests cannot send CLOSE_AUCTION_LOT. GameSettings (allocation, deployment, card mode, victory goal) are part of FullGameState and the lobby sync, and SPEC 4.1 and 8 were rewritten to match.

## Consequences

Positive: the engine stays deterministic and replayable, since time enters only as commands; all screens show the same lot, leader and countdown. Negative: the auction depends on the host being online; a match saved mid-auction resumes the lot with a fresh clock; tests must use fake timers for the gateway and components.

## What would end this

Same-Time mode or a dedicated server needs a shared authoritative clock, or players ask for sealed bids again.

## Alternatives Considered

1. Sealed bids per territory with SUBMIT_ELECTION_BIDS, as SPEC first wrote
1. Timestamps in the engine to close lots
1. Each peer running its own clock
