# 003: Expose only a projected PlayerViewState to the UI and to guests

- **Date**: 2026-12-07
- **Status**: accepted
- **Tags**: architecture, security
- **Author**: Andrea Politi <andreapoliti20@gmail.com>

## Context

Hands of cards and the PRNG state are secret. A guest receiving the full state could read opponents' cards or predict dice. SPEC section 2 and CLAUDE.md require UI components to consume only PlayerViewState.

## Decision

RiskEngine.getPlayerView(viewerId) returns a deep clone without rngState, deck and discardPile, and adds deckCount. With a viewerId, other players' cards become hidden placeholders. The host builds one view per guest slot.

## Consequences

Positive: guests with a slot never receive secret data. Negative: calls without a viewerId return every hand; offline play, the AI and guests without a slot use that path today.

## What would end this

Hidden information leaves the game, or a server-side authority replaces the host browser.

## Alternatives Considered

1. Send FullGameState and hide data in the UI
1. Encrypt hands per player
