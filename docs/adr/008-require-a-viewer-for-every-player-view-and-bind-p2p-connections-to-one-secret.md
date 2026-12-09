# 008: Require a viewer for every player view and bind P2P connections to one secret

- **Date**: 2026-12-07
- **Status**: accepted
- **Tags**: security, multiplayer, engine
- **Author**: Andrea Politi <andreapoliti20@gmail.com>

## Context

Hidden hands leaked to guests without a seat, to the AI and to HotSeat players, because getPlayerView without a viewer returned every hand. Guests received every seat secret in LOBBY_SYNC and the host trusted the secret inside each message, so any guest could play any seat.

## Decision

getPlayerView takes a required viewer, null meaning a spectator who sees no hand; dispatch returns the issuer view. The AI receives its own view. HotSeat with two or more humans hides every hand behind a handoff dialog until the active human confirms. The host strips secrets from LOBBY_SYNC, binds each connection to the secret of its first JOIN_LOBBY, refuses seats held by others, and uses crypto.randomUUID secrets and 6-character crypto room codes. createNewGame requires a seed and combat reports use a counter id, so the engine never reads the clock.

## Consequences

Positive: no code path returns every hand, seats cannot be taken over, and replays are deterministic. Negative: HotSeat needs one extra click per human turn, and stored legacy secrets are replaced, so a guest in a running hosted match from an older build rejoins as a new seat.

## What would end this

A GameSessionGateway split or a server-side authority moves view projection and identity elsewhere.

## Alternatives Considered

1. Keep an unfiltered view for offline play
1. Sign each guest message instead of binding the connection
