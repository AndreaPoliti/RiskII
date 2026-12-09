# Fix known issues from the documentation audit

Status: `in-progress`

Source: [SPEC-GAP-ANALYSIS.md](../SPEC-GAP-ANALYSIS.md). Each engine change starts with a failing Vitest test.
WS4 runs first, so later workstreams have a working test runner.

## WS4 Tests and CI

- [x] WS4-T1 Fix `map-board.spec.ts` to import `MapBoardComponent`, and replace the `h1` assertion in `app.spec.ts`.
- [x] WS4-T2 Add engine tests: graph symmetry on both variants with `validateGraphSymmetry`, and PRNG reproducibility per seed.
- [x] WS4-T3 Add a scripted Classic game test that reaches `GAME_OVER` only through `dispatch`.
- [x] WS4-T4 Switch the deploy workflow to pnpm and drop `package-lock.json`.

## WS1 P2P security

- [x] WS1-T1 Strip `assignedClientSecretId` from slots sent in `LOBBY_SYNC`.
- [x] WS1-T2 Bind each data connection to the secret of its first `JOIN_LOBBY`, and ignore secrets in later messages. A seat held by another guest cannot be claimed.
- [x] WS1-T3 Generate the client secret with `crypto.randomUUID()` and a longer room code.

## WS2 Hidden information

- [x] WS2-T1 Send guests without a slot a view that hides every hand.
- [x] WS2-T2 Give the AI `getPlayerView(aiPlayerId)` instead of the unfiltered view.
- [x] WS2-T3 HotSeat shows only the active human hand, behind a handoff dialog when two or more humans play.

## WS3 Engine rules and determinism

- [x] WS3-T1 Make `seed` required in `createNewGame` and build combat ids from a counter instead of `Date.now()`.
- [x] WS3-T2 Decided: keep +2 on every traded card whose territory the player owns. SPEC 5.1.3 updated, behavior locked by a test.
- [x] WS3-T3 Force trades after inheriting 6 or more cards on elimination.
- [x] WS3-T4 Decided: keep every house rule of [ADR 006](../adr/006-apply-risk-ii-house-rules-for-reinforcements-and-tactical-moves.md). SPEC 5.1 to 5.3 now describe them.

## WS5 UI conformance

- [x] WS5-T1 Replace CSS classes with `data-part` and `data-*` attribute selectors. Angular Forms `ng-*` status classes stay: the framework adds them.
- [x] WS5-T2 Replace `[style.*]` bindings with data attributes or CSS custom properties. Player colors reach CSS as `--player-color` through `PlayerColorSheetService`, a constructable stylesheet keyed by `data-player` and `data-slot`.
- [x] WS5-T3 Remove the deprecated `allowSignalWrites` option and set `lang="it"` in `index.html`.

## WS6 SPEC roadmap

- [x] WS6-T1 Introduce a `GameSessionGateway` interface and split network code out of `LocalSessionGateway`. UI injects `GAME_SESSION_GATEWAY`; PeerJS code lives in `PeerTransport`.
- [x] WS6-T2 Add `GameSettings`: allocation, deployment, card mode, victory condition, up to 8 players.
- [ ] WS6-T3 Move the AI into a Web Worker and extend profiles toward the 16 generals.
- [ ] WS6-T4 Plan Epic 3, Same-Time mode with I-COM and d12 dice, as its own plan.

## Dependency graph

| From | To | Kind |
| --- | --- | --- |
| WS4 | WS1, WS2, WS3, WS5, WS6 | Depends on: a green test runner. |
| WS1 | WS6 | Shared files: `local-session.gateway.ts`, `p2p.models.ts`. |
| WS2 | WS6 | Shared files: `local-session.gateway.ts`, `risk-engine.ts`. |
| WS3 | WS6 | Shared files: `risk-engine.ts`, `game.models.ts`. |
| WS5 | none | Owns `src/app/**/*.html`, `*.scss`, `index.html`. |

WS1 and WS2 both touch the gateway, so they run in sequence.

```text
WS4 tests/CI
  -> WS1 P2P security
       -> WS2 hidden information
            -> WS3 engine rules
                 -> WS6 SPEC roadmap
  -> WS5 UI conformance (independent file set)
```
