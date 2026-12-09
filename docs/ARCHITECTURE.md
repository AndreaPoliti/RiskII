# Architecture

This document describes how RisikII is built today, version 0.1.0.
The target architecture lives in [SPEC.md](SPEC.md), section 2. Differences are listed in [SPEC-GAP-ANALYSIS.md](SPEC-GAP-ANALYSIS.md).

## Layers

Three layers make up the code. Each layer may import only from the layers below it.

```mermaid
flowchart TD
  UI["src/app<br/>Angular standalone components"]
  SVC["src/services<br/>gateway, network, storage, pwa"]
  ENG["src/engine<br/>pure TypeScript rules"]
  UI --> SVC
  UI -. read-only helpers .-> ENG
  SVC --> ENG
```

| Layer | Folder | Path alias | Depends on |
| --- | --- | --- | --- |
| Engine | `src/engine/` | `@engine/*` | Nothing outside the folder. |
| Services | `src/services/` | `@services/*` | Engine, Angular, Dexie, PeerJS, browser APIs. |
| UI | `src/app/` | `@app/*` | Services, engine helpers and types. |

Path aliases are declared in `tsconfig.json`.

### Engine (`src/engine/`)

| File | Responsibility |
| --- | --- |
| `risk-engine.ts` | `RiskEngine` state machine: game creation, command dispatch, player view projection. |
| `models/game.models.ts` | State, command, combat report and result types. |
| `map/map.models.ts` | Map types: `TerritoryId`, `ContinentId`, `MapVariant`, `MapGraph`. |
| `map/risk2-map.data.ts` | Static data for 6 continents and 48 territories, with centroids and neighbors. |
| `map/map-graph.helper.ts` | Graph build per variant, adjacency, largest connected empire, symmetry check. |
| `rules/reinforcements.helper.ts` | Reinforcement formula and per-territory deploy quota. |
| `rules/cards.helper.ts` | Deck creation, set validation, set search, trade value scale. |
| `utils/prng.ts` | Mulberry32 seeded PRNG (`nextRandom`, `SeededRng`). |
| `ai/ai-bot.ts` | AI general profiles and `computeNextAiCommand`. |

No Angular import and no DOM access exist in the engine.
The engine never reads the clock: the caller passes the seed, and combat reports are numbered by a counter.

### Services (`src/services/`)

| File | Responsibility |
| --- | --- |
| `gateway/game-session.gateway.ts` | `GameSessionGateway` interface: the signals and methods the UI may use. Components inject it through the `GAME_SESSION_GATEWAY` token, which resolves to `LocalSessionGateway`. |
| `gateway/local-session.gateway.ts` | `LocalSessionGateway`: owns the engine, exposes state as signals, runs the AI loop, applies the lobby and P2P session rules, triggers saves. |
| `network/peer-transport.ts` | `PeerTransport`: PeerJS peer lifecycle, room codes, one data connection per guest bound to its first `JOIN_LOBBY` secret, message routing. |
| `network/p2p.models.ts` | Lobby slot type and the guest/host message unions. |
| `storage/game-storage.service.ts` | `GameStorageService`: Dexie database for saves. |
| `pwa/pwa-installer.service.ts` | `PwaInstallerService`: install prompt, standalone and online detection. |

All services are root singletons (`providedIn: 'root'`). `PeerTransport` is a plain class owned by `LocalSessionGateway`.

### UI (`src/app/`)

| File | Responsibility |
| --- | --- |
| `app.ts`, `app.html` | Root component. Always shows the map, shows the lobby as an overlay when open. |
| `app.config.ts` | Providers: global error listeners, empty router, service worker in production. |
| `components/map-board/` | SVG map, top HUD, bottom phase panel, combat modal, card tray. |
| `components/game-lobby/` | Lobby overlay: P2P bar, player slots, map variant, saves list, PWA install button. |

Routing is unused: the router has an empty route table. The `isLobbyOpen` signal drives navigation.

## Command flow

Components never change game state directly. Every action is a serializable `GameCommand`.

```mermaid
sequenceDiagram
  participant C as MapBoardComponent
  participant G as LocalSessionGateway
  participant E as RiskEngine
  participant S as GameStorageService
  C->>G: dispatch(command)
  G->>E: dispatch(command)
  E-->>G: ActionResult { success, error, state }
  G->>G: state.set(engine.getPlayerView(viewerId))
  G->>S: saveAutosave(fullState) on success
  G->>G: broadcast STATE_SYNC to guests (HOST mode)
  G->>G: scheduleAiIfNeeded()
```

1. A component builds a command and calls `LocalSessionGateway.dispatch`.
2. In GUEST mode the gateway forwards the command to the host and returns at once.
3. Otherwise `RiskEngine.dispatch` validates the command against phase, active player and armies.
4. The engine mutates its private state copy and returns an `ActionResult`.
5. The gateway publishes a fresh `PlayerViewState` in the `state` signal and sets `lastError`.
6. On success it writes the autosave and broadcasts the new view to every guest.
7. If the next active player is an AI, a 350 ms timer runs one AI command and repeats.

Inside one dispatch the engine mutates its state, but `getFullState` and `getPlayerView` return deep clones.
Callers can never alias the internal state.

## Network modes

`LocalSessionGateway.networkMode` holds one of three values.

| Mode | Engine | Actor | Viewer id |
| --- | --- | --- | --- |
| `OFFLINE` | This browser | The human whose turn it is, after the HotSeat handoff | The only human, or the active human after the handoff; else `null`. |
| `HOST` | This browser, authoritative | Only the local player `p1` on this screen | `localPlayerId`. |
| `GUEST` | The host browser | Only the slot assigned by the host | Received in `STATE_SYNC`. |

`canActNow` combines these rules with `isAiThinking`, the active player's `isAi` flag and a pending HotSeat handoff.
Details of the protocol are in [MULTIPLAYER.md](MULTIPLAYER.md).

## State visibility

`RiskEngine.getPlayerView(viewerId)` removes `rngState`, `deck` and `discardPile`, and adds `deckCount`.
Every player's cards except the viewer's are replaced with hidden placeholders.
A `null` viewer is a spectator and sees no hand. No call returns every hand.
The AI receives its own view, and guests without a slot receive the spectator view.

With two or more humans offline, `hotSeatHandoffPlayer` names the next human. The
`app-hot-seat-handoff` modal dialog covers the board until that player confirms, and all hands stay hidden meanwhile.

## Project rules

These rules come from `CLAUDE.md` and [SPEC.md](SPEC.md) section 2.

| Rule | Current status |
| --- | --- |
| Engine is pure TypeScript, no Angular, `window`, `document` or `localStorage` | Respected. |
| No `Math.random()` in the engine, use `SeededRng` | Respected inside the engine. |
| No `Date.now()` in the engine | Respected. `createNewGame` requires a seed. |
| UI dispatches commands through a session gateway | Respected. Components inject the `GameSessionGateway` interface through `GAME_SESSION_GATEWAY`. |
| UI reads only `PlayerViewState` | Respected; the view can still contain every hand, see above. |
| Standalone components, signals, new control flow | Respected. |

## Runtime and build

- Bootstrap: `src/main.ts` calls `bootstrapApplication(App, appConfig)`.
- The service worker `ngsw-worker.js` is enabled only outside dev mode.
- Production output goes to `dist/Risk2/browser`.
- Tooling and deployment are covered in [DEVELOPMENT.md](DEVELOPMENT.md).
