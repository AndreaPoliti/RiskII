# 006: Apply Risk II house rules for reinforcements and tactical moves

- **Date**: 2026-12-07
- **Status**: accepted
- **Tags**: architecture, game-rules
- **Author**: Andrea Politi <andreapoliti20@gmail.com>

## Context

The engine ships rules that differ from SPEC sections 5.1 to 5.3. They reward contiguous empires and limit stacking on one territory. This record makes the divergence explicit.

## Decision

Reinforcement base is max(3, floor((owned + largest connected empire) / 3)) plus continent bonuses. Each territory accepts at most 1 + adjacent owned territories per turn, lifted when all are capped. The tactical move may send armies to several neighbors from one locked source. The defender rolls up to 3 dice.

## Consequences

Positive: play favors connected territory and spreads armies. Negative: the code no longer matches SPEC, which stays the declared domain source of truth, so SPEC or the code must change to agree.

## What would end this

The project decides to follow SPEC strictly, or makes these rules configurable per match.

## Alternatives Considered

1. Follow SPEC exactly: floor(owned / 3), no deploy cap, one move, defender max 2 dice
1. Make each rule a GameSettings option
