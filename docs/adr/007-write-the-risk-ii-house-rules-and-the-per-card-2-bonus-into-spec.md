# 007: Write the Risk II house rules and the per-card +2 bonus into SPEC

- **Date**: 2026-12-07
- **Status**: accepted
- **Tags**: game-rules, spec
- **Author**: Andrea Politi <andreapoliti20@gmail.com>

## Context

ADR 006 kept house rules that contradicted SPEC 5.1 to 5.3, and the card bonus gave +2 on every owned card territory while SPEC said once per set. SPEC is the declared domain source of truth, so code and SPEC had to agree.

## Decision

Keep the code behavior and change SPEC: reinforcement base max(3, floor((owned + largest connected empire) / 3)), deploy cap 1 + friendly neighbors, defender up to 3 dice, tactical moves to several neighbors from one locked source, and +2 on each traded card whose territory the player owns. SPEC 5.2.4 forced trade after inheriting 6 or more cards is implemented by returning to DEPLOY after the occupation.

## Consequences

Positive: SPEC and engine agree, and tests lock the card bonus and forced trade. Negative: the game departs from the original Risk II rules; players who expect them must read SPEC.

## What would end this

The project wants the original rules, or makes each rule a GameSettings option.

## Alternatives Considered

1. Follow SPEC exactly and remove the house rules
1. Make each rule a GameSettings option with SPEC defaults
