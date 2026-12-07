# SPEC gap analysis

This page compares version 0.1.0 with [SPEC.md](SPEC.md) and lists known issues.
The fix plan is in [plans/_fix-known-issues.md](plans/_fix-known-issues.md).

## Roadmap status (SPEC section 11)

| Epic | Goal | Status | Notes |
| --- | --- | --- | --- |
| 1 | Engine, PRNG, 48 territory graph | Mostly done | Graph, Mulberry32, models and the required Vitest tests exist. |
| 2 | Classic state machine and d6 combat | Partial | RANDOM setup, reinforce, trade, attack, occupy, move and elimination work. A scripted game reaches `GAME_OVER` in tests. GRAB and ELECTION are missing. |
| 3 | Same-Time mode and d12 dice | Not started | No I-COM, no simultaneous phases, no colored dice. |
| 4 | PWA and SVG map | Partial | PWA, HotSeat and the SVG board work. The five map views are missing. |
| 5 | 16 AI generals in a Web Worker, tournament | Partial | 4 generals run on the main thread with timers. No tournament. |
| 6 | WebRTC multiplayer and Tauri | Partial | P2P host and guest work. No `WebRtcSessionGateway`, no Tauri. |

## Rule differences

| Topic | SPEC | Code | Type |
| --- | --- | --- | --- |
| Phase names | `CLASSIC_REINFORCE`, `CLASSIC_ATTACK`... | `DEPLOY`, `ATTACK`, `OCCUPY`, `FORTIFY` | Naming. |
| Players | 2 to 8 (4.1) | 2 to 6 | Missing. |
| Starting armies | Higher on the 48 map, 7 and 8 players (4.2) | One table for both maps | Missing. |
| Victory | Domination 100, 80, 60, missions, capitals (4.1) | Domination 100 only | Missing. |
| AI generals | 16 named profiles with 6 parameters (7.2) | 4 profiles with 3 parameters. `MARLBOROUGH` is not in SPEC | Divergence. |
| Settings | `GameSettings` object (4.1) | Map variant only | Missing. |
| Gateway | `GameSessionGateway` interface with local and WebRTC versions (2.1) | One concrete `LocalSessionGateway` doing both | Divergence. |
| Storage | `saved_matches` table, profiles, tournament (9.1) | `savedGames` table only | Partial. |
| TURN | Configurable credentials (9.2) | STUN only | Missing. |

The house rules of [ADR 006](adr/006-apply-risk-ii-house-rules-for-reinforcements-and-tactical-moves.md) and the per-card +2 bonus
are now written into SPEC 5.1 to 5.3, so they are no longer differences.

## Known issues

Fixed on 2026-12-07: seat impersonation, hidden card leaks to guests, the AI and HotSeat players,
clock reads in the engine, the missing forced trade, the broken test build, missing engine tests,
the npm deploy workflow and weak random ids. The issues below remain open.

### Medium

1. **A guest joining mid-match can take an AI seat.** The lobby slot turns human, but the match keeps the AI player,
   so the guest receives that AI player's view and hand. See `assignOrReconnectGuestSlot` in `local-session.gateway.ts`.
2. **Deprecated effect option.** `allowSignalWrites` in `src/app/components/map-board/map-board.ts` is no longer needed.
3. **The AI runs on the main thread** through `setTimeout`, not in a Web Worker as SPEC 7.1 describes.
4. **The deploy workflow runs no tests** before it builds and publishes.

### Low

1. **UI styling does not follow the rule-mcp frontend rules.** Templates use CSS classes and `[style.*]` bindings.
2. `index.html` declares `lang="en"` and the title "Risk2", while the interface text is Italian.
3. The manifest references only 2 of the 8 icons in `public/icons/`.
4. `PendingOccupation.minArmies` is always 0 and unused.
5. The router is provided with an empty route table.
