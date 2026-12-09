# Persistence and PWA

## Saves

`GameStorageService` (`src/services/storage/game-storage.service.ts`) extends Dexie.
It is a root Angular service and opens the IndexedDB database `Risik2Database`.

### Schema

Version 1 has one table, `savedGames`, with primary key `id` and indexes `updatedAt` and `mapVariant`.

| Field | Content |
| --- | --- |
| `id` | `autosave`, or `save-<timestamp>` for manual saves. |
| `title` | `Salvataggio Automatico`, the user title, or `Partita Turno #<n>` when empty. |
| `updatedAt` | Write time in milliseconds. |
| `turnNumber`, `mapVariant`, `activePlayerName`, `playersCount` | Summary shown in the lobby. |
| `fullState` | Deep clone of `FullGameState`, including PRNG state, deck, settings, auction, capitals and missions. |

### Operations

| Method | Behavior |
| --- | --- |
| `saveAutosave(state)` | Overwrites the single `autosave` record. |
| `saveManualSlot(title, state)` | Adds a new record each time. |
| `getAllSaves()` | Returns all records, autosave first, then newest first. |
| `deleteSave(id)` | Removes one record. |

### When saves happen

- After every successful command dispatched on the host or offline, auction bids and lot closes included.
- After every AI step, even when the AI command failed and the turn was forced to end.
- At the start of a new match.
- Manually from the lobby, with "Salva Attuale".

Loading a save rebuilds the engine with `new RiskEngine(fullState)` and syncs the lobby slots.
Saves written before 0.2.0 have no settings: the engine loads them with the defaults RANDOM, AUTOMATIC, ASCENDING and DOMINATION_100.
On a host, guests receive the loaded state at once. Guests never touch IndexedDB.

**Scope out:** save export and import, schema migrations, tournament and hall of fame tables from SPEC 7.3.

## Progressive web app

### Manifest

`public/manifest.webmanifest` declares the name "Risik II - Tactical World Domination", short name "Risk II", standalone display and landscape orientation.
It lists the 192 and 512 pixel icons. More icon sizes exist in `public/icons/` but are not referenced.

### Service worker

- `app.config.ts` registers `ngsw-worker.js` with `registerWhenStable:30000`, only outside dev mode.
- `angular.json` points the production build at `ngsw-config.json`.
- Both asset groups use `installMode: prefetch`, so the whole app is cached on first visit.
- The app group covers `index.html`, the manifest, JS and CSS. The assets group covers images and fonts.

### Install and connectivity

`PwaInstallerService` (`src/services/pwa/pwa-installer.service.ts`) exposes three signals.

| Signal | Meaning |
| --- | --- |
| `canInstall` | The browser fired `beforeinstallprompt` and the prompt is stored. |
| `isInstalledStandalone` | The app runs in standalone display mode. |
| `isOnline` | Mirrors `navigator.onLine` with `online` and `offline` events. |

`installPwa()` shows the stored prompt. The lobby shows an install button and a network badge.

Offline play covers local and AI matches. P2P rooms need the network to reach the PeerJS broker and STUN servers.

**Scope out:** Tauri desktop packaging from SPEC Epic 6.
