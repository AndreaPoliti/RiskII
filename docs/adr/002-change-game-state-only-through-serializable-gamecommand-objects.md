# 002: Change game state only through serializable GameCommand objects

- **Date**: 2026-12-07
- **Status**: accepted
- **Tags**: architecture, engine, api
- **Author**: Andrea Politi <andreapoliti20@gmail.com>

## Context

The UI, the AI and remote guests all need to act on the same match. Guest actions travel over a WebRTC data channel, so actions must be plain data. SPEC section 2 forbids domain logic in the UI.

## Decision

Every action is a GameCommand union member carrying playerId. RiskEngine.dispatch validates phase, active player and armies, applies the change and returns an ActionResult with success, an optional error and a fresh PlayerViewState. LocalSessionGateway is the single entry point for components.

## Consequences

Positive: the same commands serve HotSeat, AI and P2P, and the host can rewrite playerId to stop spoofing. Negative: one concrete gateway mixes local play, AI scheduling, networking and saves, so it is the largest and least testable file.

## What would end this

A feature needs an action that cannot be expressed as data, or the gateway is split behind an interface.

## Alternatives Considered

1. Components call engine methods directly
1. Event sourcing with a stored command log
1. A GameSessionGateway interface with separate local and WebRTC classes, as SPEC 2.1 describes
