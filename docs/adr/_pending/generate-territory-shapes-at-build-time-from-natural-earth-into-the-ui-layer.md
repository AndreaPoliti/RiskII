# Pending: Generate territory shapes at build time from Natural Earth into the UI layer

- **Date**: 2026-12-11
- **Status**: accepted
- **Tags**: frontend, map, dependency
- **Author**: Andrea Politi <andreapoliti20@gmail.com>

## Context

The board drew each territory as a circle at a hand-placed centroid; SPEC 10 asks for one SVG path per territory. The user wanted a simple map with semi-realistic country sizes, like a geographic map. The engine must stay pure and must not grow presentation data.

## Decision

A Node script (scripts/map/build-map-geometry.mjs, run with pnpm map:build) projects Natural Earth 50m countries from world-atlas with Natural Earth 1 into a 1200 wide oval map. A table maps countries to territories; a country shared by several territories is cut by the Voronoi cells of per-territory seeds. The committed output, src/app/map-art/territory-geometry.generated.ts plus an SCSS partial with the aspect ratio, holds paths, badge anchors, bboxes and land contacts. world-atlas, topojson-client, d3-geo, d3-delaunay and polygon-clipping are devDependencies only. The engine keeps centroid and svgPath unchanged.

## Consequences

Positive: real coastlines, deterministic output, no runtime dependency, sea routes derived from contacts. Negative: about 128 kB raw in the main bundle; borders inside split countries are straight Voronoi cuts; changing the map means editing the table and rerunning the script.

## What would end this

The initial bundle must drop well under budget (then load the geometry lazily), or the territory list changes so much that hand-authored shapes become cheaper.

## Alternatives Considered

1. Hand-drawn stylized paths
1. Pure Voronoi cells from centroids clipped to a coastline
1. Hex tiles per territory
1. Filling svgPath in the engine data
