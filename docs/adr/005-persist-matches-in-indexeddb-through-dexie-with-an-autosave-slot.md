# 005: Persist matches in IndexedDB through Dexie with an autosave slot

- **Date**: 2026-12-07
- **Status**: accepted
- **Tags**: architecture, storage, schema
- **Author**: Andrea Politi <andreapoliti20@gmail.com>

## Context

Matches last several evenings and must survive reloads and offline use. SPEC section 1.2 and 9.1 require automatic saves on the host.

## Decision

GameStorageService extends Dexie with database Risik2Database, version 1, table savedGames keyed by id with indexes updatedAt and mapVariant. The full FullGameState is stored. One autosave record is overwritten after every successful command and AI step; manual saves add new records.

## Consequences

Positive: one call restores a match with its PRNG state. Negative: writes happen on every move, saves live only on the host device, and there is no export or migration path yet.

## What would end this

Saves must move between devices, or write frequency hurts performance.

## Alternatives Considered

1. localStorage JSON
1. Raw IndexedDB API
1. Save only at phase transitions
