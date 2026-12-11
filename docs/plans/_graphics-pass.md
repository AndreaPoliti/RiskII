# Graphics pass: antique-cartography map, map views, cards, battle

Status: `in-progress`

Source: [SPEC 10 and 2.1](../SPEC.md). Each change starts with a failing Vitest test.
The engine is untouched: geometry and paint logic are presentation and live in `src/app/map-art/`.
Out of scope: Same-Time UI (I-COM, secret orders, d12), Svalbard and Philippines adjacency alignment,
territory names in the i18n catalog.

## Decisions

- Territory shapes come from Natural Earth 50m (`world-atlas`), projected with `geoNaturalEarth1`.
  Countries map to territories; shared countries are cut by Voronoi cells of per-territory seeds;
  island territories take whole polygons that contain their seed.
- A build-time Node script writes `territory-geometry.generated.ts`; the output is committed, so the
  runtime gains no dependency. The geometry libraries are devDependencies only.
- Style: antique cartography. Parchment, ink and sepia tokens, wax-seal army badges, serif type.
- Player colour reaches SVG through `data-player` and `--player-color`, never through `[attr.fill]`.
- Map views and selection are local UI signals, not game state.
- One PR per workstream, each to `dev`.

## WS1 Real geography and antique theme

- [x] WS1-T1 Geometry script, assignment table and generated file, with a coverage spec.
- [x] WS1-T2 Sea links and the `map-canvas` component: paths, wax-seal badges, routes on anchors.
- [x] WS1-T3 Antique theme tokens, parchment SVG background, serif fonts; restyle HUD and panels.

## WS2 Map views

- [ ] WS2-T1 `paintMap` for Political, Continents, Border Threat, Troop Strength, Cards Held.
- [ ] WS2-T2 View switcher in the HUD and CSS levels on `data-level` and `data-highlight`.

## WS3 Cards

- [ ] WS3-T1 `territory-card` with silhouette and symbol.
- [ ] WS3-T2 `card-hand` with manual selection of 3 cards validated by `isValidCardSet`.

## WS4 Battle and arrows

- [ ] WS4-T1 `battle-modal` and `die-face` with a roll animation and reduced-motion fallback.
- [ ] WS4-T2 `arrowPath` and the animated attack arrow overlay, wrap-around included.

## Dependency graph

| From | To | Kind |
| --- | --- | --- |
| WS1 | WS2, WS3, WS4 | Depends on: generated geometry and the `map-canvas` split. |
| WS2 | WS3 | Shared files: HUD template. |
| WS3 | WS4 | Shared files: `map-board` container. |

```text
WS1 geography + theme
  -> WS2 map views
       -> WS3 cards
            -> WS4 battle + arrows
```
