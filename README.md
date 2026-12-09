# RisikII

RisikII is a browser remake of the turn-based strategy game Risk II. It runs offline as an installable PWA.
You can play HotSeat on one screen, against AI generals, or with friends over peer-to-peer WebRTC.
No game server is needed: one browser hosts the match and the others connect to it.

## Highlights

- Pure TypeScript rules engine with a seeded Mulberry32 PRNG, isolated from Angular.
- Two maps: the classic 42-territory board and the 48-territory Risk II board with six extra islands.
- Classic sequential turns: reinforce, attack (single roll or blitz), occupy, tactical move.
- Four AI generals with distinct attack thresholds, running inside the host browser.
- Online rooms with a short code such as `RSK-7KQ2MX`, built on PeerJS.
- Autosave after every move, plus named manual saves, stored in IndexedDB through Dexie.
- Service worker prefetch, so the app keeps working after the first load without a network.

## Status

Version 0.1.0 implements the Classic mode only. Same-Time mode, I-COM diplomacy, missions,
capitals and the tournament described in [docs/SPEC.md](docs/SPEC.md) are not built yet.
See [docs/SPEC-GAP-ANALYSIS.md](docs/SPEC-GAP-ANALYSIS.md) for the full comparison and known issues.

## Quick start

```bash
pnpm install
pnpm start
```

Open `http://localhost:4200/`. The lobby opens on top of the map.
Press "Avvia Nuova Partita" to start a local match against three AI generals.

Other scripts:

```bash
pnpm build      # production build into dist/Risk2/browser
pnpm test       # Vitest through ng test
pnpm watch      # development build in watch mode
```

## Documentation

| Document | Content |
| --- | --- |
| [docs/SPEC.md](docs/SPEC.md) | Target product specification (Italian), the domain source of truth. |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Layers, data flow, network modes, project rules. |
| [docs/FEATURES.md](docs/FEATURES.md) | Every implemented feature with its scope. |
| [docs/GAME-RULES.md](docs/GAME-RULES.md) | Game rules exactly as the engine applies them. |
| [docs/ENGINE-API.md](docs/ENGINE-API.md) | Engine classes, commands, state model, helpers and AI. |
| [docs/MULTIPLAYER.md](docs/MULTIPLAYER.md) | Peer-to-peer protocol, rooms and reconnection. |
| [docs/PERSISTENCE-AND-PWA.md](docs/PERSISTENCE-AND-PWA.md) | Saves, IndexedDB schema, service worker and install. |
| [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) | Toolchain, tests, hooks and deployment. |
| [docs/SPEC-GAP-ANALYSIS.md](docs/SPEC-GAP-ANALYSIS.md) | Roadmap status, rule differences and known issues. |
| [docs/adr/](docs/adr/) | Architecture decision records. |
| [docs/plans/](docs/plans/) | Open development plans. |

## Tech stack

Angular 22 with standalone components and signals, TypeScript 6, Dexie 4, PeerJS 1.5, Vitest 5 and pnpm.
The app is deployed to GitHub Pages by the workflow in `.github/workflows/deploy.yml`.
