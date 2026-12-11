# SPEC gap analysis

This page compares version 0.3.0 with [SPEC.md](SPEC.md) and lists known issues.
The fix plan is in [plans/_fix-known-issues.md](plans/_fix-known-issues.md).
The comparison with the original Risiko! board game rules is in [RISIKO-ALIGNMENT.md](RISIKO-ALIGNMENT.md).

## Roadmap status (SPEC section 11)

| Epic | Goal | Status | Notes |
| --- | --- | --- | --- |
| 1 | Engine, PRNG, 48 territory graph | Done | Graph, Mulberry32, models, and the DoD tests for graph symmetry on both maps and PRNG reproducibility. |
| 2 | Classic state machine and d6 combat | Done | RANDOM, GRAB and ELECTION setup, manual and 3-at-a-time deployment, reinforce, trade, attack, occupy, move, elimination and all SPEC 4.1 goals work, with immediate victory. The DoD test plays a scripted game to `GAME_OVER` through `dispatch` only. |
| 3 | Same-Time mode and d12 dice | Not started | No I-COM, no simultaneous phases, no colored dice. |
| 4 | PWA and SVG map | Partial | PWA, HotSeat and the SVG map with real territory shapes work. The five map views are missing. |
| 5 | 16 AI generals in a Web Worker, tournament | Partial | 4 generals run on the main thread with timers. No tournament. |
| 6 | WebRTC multiplayer and Tauri | Partial | P2P host and guest work. No `WebRtcSessionGateway`, no Tauri. |

## Rule differences

| Topic | SPEC | Code | Type |
| --- | --- | --- | --- |
| Phase names | `CLASSIC_REINFORCE`, `CLASSIC_ATTACK`... | `DEPLOY`, `ATTACK`, `OCCUPY`, `FORTIFY` | Naming. |
| AI generals | 16 named profiles with 6 parameters (7.2) | 4 profiles with 3 parameters. `MARLBOROUGH` is not in SPEC | Divergence. |
| Settings | `GameSettings` with `gameMode` and `extraTerritories` (4.1) | No `gameMode`; the map variant stands for `extraTerritories` `NONE` or `ALL`; the other five settings, `deployCap` included, are complete | Partial. |
| Gateway | `GameSessionGateway` interface with local and WebRTC versions (2.1) | Interface and token, one `LocalSessionGateway` with a separate `PeerTransport` | Partial. |
| Storage | `saved_matches` table, profiles, tournament (9.1) | `savedGames` table only | Partial. |
| TURN | Configurable credentials (9.2) | STUN only | Missing. |

SPEC 4.1 and 5.1 to 5.2 now follow the decision log of [RISIKO-ALIGNMENT.md](RISIKO-ALIGNMENT.md):
the `RISIKO_CLASSIC` and house presets, the original reinforcement formula, `FIXED_SET` values, one set per turn,
no forced trade, inherited cards for the next turn, a first player drawn from the seed and immediate victory.
The deploy cap of [ADR 006](adr/006-apply-risk-ii-house-rules-for-reinforcements-and-tactical-moves.md) is now the `deployCap` setting.
The single-source tactical move and the per-card +2 bonus stay in SPEC 5.1 and 5.3, so they are no longer differences.

## Known issues

Fixed on 2026-12-07: seat impersonation and hidden card leaks to guests, the AI and HotSeat players.
The same fixes removed clock reads from the engine and added the missing forced trade.
They also repaired the test build, added engine tests, moved the deploy workflow to pnpm and strengthened random ids.
Fixed on 2026-12-09: CSS classes and inline style bindings in templates, the deprecated `allowSignalWrites`
option, and `lang="en"` in `index.html`. The issues below remain open.

### Medium

1. **A guest joining mid-match can take an AI seat.** The lobby slot turns human, but the match keeps the AI player.
   The guest then receives that AI player's view and hand. See `assignOrReconnectGuestSlot` in `local-session.gateway.ts`.
2. **The AI runs on the main thread** through `setTimeout`, not in a Web Worker as SPEC 7.1 describes.
3. **The deploy workflow runs no tests** before it builds and publishes.

### Low

1. `index.html` keeps the title "Risk2".
2. The manifest references only 2 of the 8 icons in `public/icons/`.
3. `PendingOccupation.minArmies` is always 0 and unused.
4. The router is provided with an empty route table.
5. With `FIXED_SET` trades, the HUD's next-trade value reads the active player's hand. When that hand is hidden,
   its placeholders count as three infantry and the HUD shows 4.
6. A match saved during the ELECTION auction resumes the current lot with a fresh clock.
