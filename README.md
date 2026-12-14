# RisikII

RisikII is a browser remake of the turn-based strategy game Risk II. It runs offline as an installable PWA.
You can play HotSeat on one screen, against AI generals, or with friends over peer-to-peer WebRTC.
No game server is needed: one browser hosts the match and the others connect to it.

## Highlights

- Pure TypeScript rules engine with a seeded Mulberry32 PRNG, isolated from Angular.
- Two maps: the classic 42-territory board and the 48-territory Risk II board with six extra islands.
- 2 to 8 players, human or AI.
- Match settings of SPEC 4.1.
  - Territory allocation `RANDOM`, `GRAB` or `ELECTION`, an open timed auction.
  - Initial deployment `AUTOMATIC` or `MANUAL`.
  - Card trades `ASCENDING` or `FIXED_SET`.
  - Victory by total, 80 % or 60 % domination, secret missions or capitals.
- Classic sequential turns: reinforce, trade cards, attack (single roll or blitz), occupy, tactical move.
- Four AI generals with distinct attack thresholds, running inside the host browser, for every phase and setup step.
- HotSeat handoff screen that hides every hand until the next player takes the device.
- Online rooms with a short code such as `RSK-7KQ2MX`, built on PeerJS. Each guest sees only its own cards.
- Autosave after every move, plus named manual saves, stored in IndexedDB through Dexie.
- Service worker prefetch, so the app keeps working after the first load without a network.

## Status

Version 0.5.0 implements the Classic mode with the `GameSettings` of SPEC 4.1.
The lobby offers two rule presets: Risiko! classic (the default) and the Risk II house rules.
The board is an antique-style world map with real territory shapes, five map views, paper cards and an animated battle view.
It works on phones too: the map zooms and pans with pinch, drag, wheel or buttons, and the panels fold on small screens.
Two settings are missing: `gameMode` and a custom choice of the extra islands.
[docs/SPEC.md](docs/SPEC.md) also plans Same-Time mode, I-COM diplomacy, 16 historical generals,
and a tournament. These are not built yet.
See [docs/SPEC-GAP-ANALYSIS.md](docs/SPEC-GAP-ANALYSIS.md) for the full comparison and known issues.

## Quick start

```bash
pnpm install
pnpm start
```

Open `http://localhost:4200/`. The lobby opens on top of the map.
Pick the map and the match rules, then press "Avvia Nuova Partita".
The default lobby is one human against three AI generals.

Other scripts:

```bash
pnpm build                    # production build into dist/Risk2/browser
pnpm test                     # Vitest through ng test, in watch mode
pnpm ng test --watch=false    # single test run
pnpm watch                    # development build in watch mode
```

## Documentation

| Document | Content |
| --- | --- |
| [docs/SPEC.md](docs/SPEC.md) | Target product specification (Italian), the domain source of truth. |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Layers, data flow, network modes, project rules. |
| [docs/FEATURES.md](docs/FEATURES.md) | Every implemented feature with its scope. |
| [docs/GAME-RULES.md](docs/GAME-RULES.md) | Game rules exactly as the engine applies them. |
| [docs/ENGINE-API.md](docs/ENGINE-API.md) | Engine classes, commands, state model, helpers and AI. |
| [docs/MULTIPLAYER.md](docs/MULTIPLAYER.md) | Peer-to-peer protocol, rooms, auction clock and reconnection. |
| [docs/PERSISTENCE-AND-PWA.md](docs/PERSISTENCE-AND-PWA.md) | Saves, IndexedDB schema, service worker and install. |
| [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) | Toolchain, tests, hooks, releases and deployment. |
| [docs/SPEC-GAP-ANALYSIS.md](docs/SPEC-GAP-ANALYSIS.md) | Roadmap status, rule differences and known issues. |
| [docs/RISIKO-ALIGNMENT.md](docs/RISIKO-ALIGNMENT.md) | Every feature compared with the original Risiko! rules, and the decisions taken. |
| [docs/adr/](docs/adr/) | Architecture decision records. |
| [docs/plans/](docs/plans/) | Development plans. |

## Tech stack

Angular 22 with standalone components and signals, TypeScript 6, Dexie 4, PeerJS 1.5, Vitest 5 and pnpm.
The app is deployed to GitHub Pages by the workflow in `.github/workflows/deploy.yml`.
