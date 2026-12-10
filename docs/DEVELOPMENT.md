# Development

## Requirements

- Node.js. The deploy workflow uses version 26.
- pnpm, declared in `package.json` as `packageManager: pnpm@12.16.1`.

## Scripts

| Command | Runs |
| --- | --- |
| `pnpm start` | `ng serve` on `http://localhost:4200/`. |
| `pnpm build` | `ng build`, production by default, into `dist/Risk2/browser`. |
| `pnpm watch` | Development build in watch mode. |
| `pnpm test` | `ng test` with Vitest and jsdom, in watch mode. |
| `pnpm ng test --watch=false` | Single test run, for CI or scripts. |

## TypeScript

`tsconfig.json` enables `strict`, `noImplicitOverride`, `noPropertyAccessFromIndexSignature`, `noImplicitReturns` and `noFallthroughCasesInSwitch`.
Angular strict injection and input access checks are on.
Path aliases: `@engine/*`, `@services/*`, `@app/*`.

## Formatting

Prettier with `printWidth: 100`, single quotes, and the Angular parser for HTML.
`.editorconfig` sets the base whitespace rules.

## Git hooks

`pnpm install` runs `husky` through the `prepare` script.
`.husky/commit-msg` and `.husky/pre-push` call `rule-mcp commit-lint`.
Commits must follow Conventional Commits, `type(scope): subject`.
If `rule-mcp` is not on the `PATH`, the hook prints a warning and lets the commit through.

## Tests

Current state, checked with `pnpm test` on 2026-12-10: 21 files, 200 tests, all green.

| Spec | Covers |
| --- | --- |
| `engine/map/map-graph.helper.spec.ts` | Territory counts and graph symmetry on both variants. |
| `engine/utils/prng.spec.ts` | PRNG reproducibility per seed, resume from state, dice range, shuffle. |
| `engine/risk-engine.spec.ts` | Determinism, combat ids, card bonus, one set per turn, no forced trade, inherited cards, hidden hands, a scripted game to `GAME_OVER`. |
| `engine/risk-engine.settings.spec.ts` | SPEC 4.1 settings through `dispatch`: GRAB, ELECTION auction, manual and 3-at-a-time deployment, deploy cap, first player, capitals, missions, immediate victory, old saves. |
| `engine/models/rule-presets.spec.ts` | The two rule presets and `matchPreset`. |
| `engine/rules/*.spec.ts` | Card set validity and values, reinforcements, mission deck, starting armies, victory checks and `findWinner`. |
| `engine/ai/ai-setup.spec.ts` | AI claims, bids, capital choice, manual and 3-at-a-time deployment. |
| `engine/ai/ai-bot.spec.ts` | AI deploy with and without the cap, one trade per turn, AI-only matches to `GAME_OVER` under both presets. |
| `services/gateway/local-session.gateway.spec.ts` | Gateway token, P2P secrets and slot rules, spectator and AI views, HotSeat, auction clock with fake timers. |
| `services/network/peer-transport.spec.ts` | Connection binding to the first `JOIN_LOBBY` secret, routing, disconnects, room codes. |
| `services/ui/player-color-sheet.service.spec.ts` | Player color rules and the rejection of unsafe ids and colors. |
| `app/i18n/translate.spec.ts` | Catalog lookup, placeholders, plural forms, Italian number and list formats, unknown keys, the pipe. |
| `app/**` specs | The root component, the board, the lobby, the election auction and the HotSeat dialog. |

UI and gateway specs replace `GameStorageService` with `FakeGameStorage`, because jsdom has no IndexedDB.

Specs that check visible text build the expected string with `translate()` from `@app/i18n/translate`.
They never copy the Italian text, so copy edits in the catalog do not break them.

## Releases

The version lives in `package.json`. A release is a `chore(release): vX.Y.Z` commit that bumps it,
an annotated tag `vX.Y.Z` on `master`, and a GitHub release built from that tag.

## Deployment

`.github/workflows/deploy.yml` deploys to GitHub Pages on every push to `master` and on manual dispatch.

1. Check out the code, set up pnpm from the `packageManager` field, and Node 26 with the pnpm cache.
2. Run `pnpm install --frozen-lockfile`.
3. Build with `--configuration production --base-href "/<repository name>/"`.
4. Copy `index.html` to `404.html` for client-side routing.
5. Upload `dist/Risk2/browser` and deploy it.

`pnpm-lock.yaml` is the only lock file.

## Conventions for contributors

- Read [SPEC.md](SPEC.md) for domain rules and `CLAUDE.md` for the code rules.
- Keep `src/engine/` free of Angular, DOM, storage and non-seeded randomness.
- Send every game action as a `GameCommand` through the gateway.
- Add UI text to `src/app/i18n/messages.it.ts` and read it with the `translate` pipe or `translate()`.
  Never write the text in a template, component or service.
- Record structural decisions in [adr/](adr/).
