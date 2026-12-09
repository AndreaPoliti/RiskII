# 001: Keep the rules engine pure and deterministic with a Mulberry32 PRNG

- **Date**: 2026-12-07
- **Status**: accepted
- **Tags**: architecture, engine
- **Author**: Andrea Politi <andreapoliti20@gmail.com>

## Context

The same rules must run offline, on a P2P host and later in a Web Worker or Tauri shell. Saves must replay identically after a reload. SPEC section 1.2 and 2 require an isomorphic engine.

## Decision

All game rules live in src/engine as plain TypeScript with no Angular, DOM or storage access. Every random draw goes through SeededRng (Mulberry32), whose 32-bit state is stored in FullGameState.rngState and written back after each command.

## Consequences

Positive: rules are testable without a browser and a saved state replays the same dice. Negative: two Date.now calls (seed fallback and combat timestamp) still break full determinism and must move to the caller.

## What would end this

An engine feature needs a browser API or true randomness that cannot be injected by the caller.

## Alternatives Considered

1. Math.random inside the engine
1. Rules inside Angular services
1. crypto.getRandomValues with a stored roll log
