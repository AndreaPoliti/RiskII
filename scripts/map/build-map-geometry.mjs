/**
 * Generates src/app/map-art/territory-geometry.generated.ts from Natural Earth 50m (world-atlas).
 * Run with `pnpm map:build`. The output is committed; the runtime never loads these libraries.
 *
 * Steps: project every country polygon with geoNaturalEarth1, cut shared countries by the Voronoi
 * cells of their territory seeds, merge pieces per territory, compute contacts between territories,
 * then simplify, drop islets and serialize SVG path data.
 */
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { geoNaturalEarth1, geoPath, geoDistance, geoGraticule } from 'd3-geo';
import { Delaunay } from 'd3-delaunay';
import { TERRITORY_REGIONS, MAX_SEED_DISTANCE_DEG } from './territory-regions.mjs';

const require = createRequire(import.meta.url);
const { feature } = require('topojson-client');
const clip = require('polygon-clipping');
const topology = require('world-atlas/countries-50m.json');

const WIDTH = 1200;
const PADDING = 8;
const SIMPLIFY_TOLERANCE = 0.45;
const MIN_ISLET_AREA = 3;
const CONTACT_DISTANCE = 1.2;
const OUTPUT = fileURLToPath(
  new URL('../../src/app/map-art/territory-geometry.generated.ts', import.meta.url),
);
const SCSS_OUTPUT = fileURLToPath(
  new URL('../../src/app/map-art/_map-viewbox.generated.scss', import.meta.url),
);

const countries = feature(topology, topology.objects.countries).features;

// The whole globe fits the width: an oval world map, with parchment in the corners.
const SPHERE = { type: 'Sphere' };
const projection = geoNaturalEarth1().precision(0);
projection.fitWidth(WIDTH - 2 * PADDING, SPHERE);
const [[x0, y0], [, y1]] = geoPath(projection).bounds(SPHERE);
const [tx, ty] = projection.translate();
projection.translate([tx + PADDING - x0, ty + PADDING - y0]);
const HEIGHT = Math.ceil(y1 - y0 + 2 * PADDING);

/** Projects a GeoJSON polygon into projected rings, cut at the antimeridian. */
function projectRings(geometry) {
  const rings = [];
  let ring = null;
  const context = {
    moveTo(x, y) {
      ring = [[x, y]];
    },
    lineTo(x, y) {
      ring.push([x, y]);
    },
    closePath() {
      if (ring && ring.length > 2) rings.push(ring);
      ring = null;
    },
    arc() {},
  };
  geoPath(projection, context)(geometry);
  return rings;
}

/** Turns loose rings (exteriors and holes) into a polygon-clipping MultiPolygon. */
function ringsToMultiPolygon(rings) {
  if (rings.length === 0) return [];
  return clip.xor(...rings.map((r) => [[r]]));
}

function ringArea(ring) {
  let sum = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    sum += (ring[j][0] + ring[i][0]) * (ring[j][1] - ring[i][1]);
  }
  return sum / 2;
}

function polygonArea(polygon) {
  return polygon.reduce((acc, ring, i) => acc + (i === 0 ? 1 : -1) * Math.abs(ringArea(ring)), 0);
}

function polygonCentroid(polygon) {
  const ring = polygon[0];
  let x = 0;
  let y = 0;
  let a = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const f = ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
    x += (ring[j][0] + ring[i][0]) * f;
    y += (ring[j][1] + ring[i][1]) * f;
    a += f;
  }
  if (a === 0) return ring[0];
  return [x / (3 * a), y / (3 * a)];
}

// Seeds grouped by country.
const seedsByCountry = new Map();
for (const [territoryId, region] of Object.entries(TERRITORY_REGIONS)) {
  for (const name of region.countries) {
    if (!seedsByCountry.has(name)) seedsByCountry.set(name, []);
    seedsByCountry
      .get(name)
      .push({ territoryId, lonLat: region.seed, xy: projection(region.seed) });
  }
}

const knownNames = new Set(countries.map((f) => f.properties.name));
for (const name of seedsByCountry.keys()) {
  if (!knownNames.has(name)) throw new Error(`Unknown country in territory-regions: ${name}`);
}

/** Territory id -> list of projected polygons. */
const pieces = new Map(Object.keys(TERRITORY_REGIONS).map((id) => [id, []]));
const unclaimed = [];
const unassignedNames = [];

function acceptPiece(polygon, seed) {
  const centroid = polygonCentroid(polygon);
  const lonLat = projection.invert(centroid);
  const wrapped = Math.abs(centroid[0] - seed.xy[0]) > WIDTH / 2;
  const far = (geoDistance(lonLat, seed.lonLat) * 180) / Math.PI > MAX_SEED_DISTANCE_DEG;
  if (wrapped || far) unclaimed.push(polygon);
  else pieces.get(seed.territoryId).push(polygon);
}

const cellBounds = [-WIDTH, -HEIGHT, 2 * WIDTH, 2 * HEIGHT];

for (const country of countries) {
  const name = country.properties.name;
  const seeds = seedsByCountry.get(name);
  const geometry = country.geometry;
  const polygons =
    geometry.type === 'Polygon'
      ? [geometry.coordinates]
      : geometry.type === 'MultiPolygon'
        ? geometry.coordinates
        : [];
  const projected = polygons.flatMap((coords) =>
    ringsToMultiPolygon(projectRings({ type: 'Polygon', coordinates: coords })),
  );

  if (!seeds) {
    unassignedNames.push(name);
    unclaimed.push(...projected);
    continue;
  }
  if (seeds.length === 1) {
    for (const polygon of projected) acceptPiece(polygon, seeds[0]);
    continue;
  }
  const voronoi = Delaunay.from(seeds.map((s) => s.xy)).voronoi(cellBounds);
  seeds.forEach((seed, index) => {
    const cell = voronoi.cellPolygon(index);
    for (const polygon of projected) {
      for (const part of clip.intersection([polygon], [[cell]])) acceptPiece(part, seed);
    }
  });
}

// Merge per territory.
const merged = new Map();
for (const [id, list] of pieces) {
  if (list.length === 0) throw new Error(`Territory without land: ${id}`);
  merged.set(id, clip.union(...list.map((p) => [p])));
}

// Contacts: territories sharing a border (vertices closer than CONTACT_DISTANCE).
const grid = new Map();
const cellKey = (x, y) => `${Math.floor(x / CONTACT_DISTANCE)},${Math.floor(y / CONTACT_DISTANCE)}`;
for (const [id, multi] of merged) {
  for (const polygon of multi) {
    for (const ring of polygon) {
      for (const [x, y] of ring) {
        const key = cellKey(x, y);
        if (!grid.has(key)) grid.set(key, []);
        grid.get(key).push([id, x, y]);
      }
    }
  }
}
const contacts = new Set();
for (const [key, entries] of grid) {
  const [cx, cy] = key.split(',').map(Number);
  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) {
      const other = grid.get(`${cx + dx},${cy + dy}`);
      if (!other) continue;
      for (const [a, ax, ay] of entries) {
        for (const [b, bx, by] of other) {
          if (a < b && Math.hypot(ax - bx, ay - by) <= CONTACT_DISTANCE) contacts.add(`${a}|${b}`);
        }
      }
    }
  }
}

// Simplification (Douglas-Peucker on closed rings).
function simplifyLine(points, tolerance) {
  if (points.length < 3) return points;
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [first, last] = stack.pop();
    const [ax, ay] = points[first];
    const [bx, by] = points[last];
    const len = Math.hypot(bx - ax, by - ay) || 1;
    let maxDist = 0;
    let index = -1;
    for (let i = first + 1; i < last; i++) {
      const [px, py] = points[i];
      const dist =
        len === 1 && bx === ax && by === ay
          ? Math.hypot(px - ax, py - ay)
          : Math.abs((bx - ax) * (ay - py) - (ax - px) * (by - ay)) / len;
      if (dist > maxDist) {
        maxDist = dist;
        index = i;
      }
    }
    if (maxDist > tolerance && index > 0) {
      keep[index] = 1;
      stack.push([first, index], [index, last]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

function simplifyRing(ring) {
  const open = ring.slice(0, -1);
  if (open.length < 4) return ring;
  const mid = Math.floor(open.length / 2);
  const a = simplifyLine(open.slice(0, mid + 1), SIMPLIFY_TOLERANCE);
  const b = simplifyLine([...open.slice(mid), open[0]], SIMPLIFY_TOLERANCE);
  return [...a.slice(0, -1), ...b.slice(0, -1)];
}

const round = (n) => Math.round(n * 10) / 10;

function polygonToPath(polygon) {
  return polygon
    .map((ring) => simplifyRing(ring))
    .filter((ring) => ring.length >= 3)
    .map((ring) => 'M' + ring.map(([x, y]) => `${round(x)} ${round(y)}`).join(' ') + 'Z')
    .join('');
}

/** Keeps the largest polygon and every other polygon above the islet threshold. */
function keptPolygons(multi) {
  const sorted = [...multi].sort((a, b) => polygonArea(b) - polygonArea(a));
  return sorted.filter((p, i) => i === 0 || polygonArea(p) >= MIN_ISLET_AREA);
}

/** Pole of inaccessibility by grid refinement: the point inside the polygon farthest from edges. */
function visualCenter(polygon) {
  const xs = polygon[0].map((p) => p[0]);
  const ys = polygon[0].map((p) => p[1]);
  let minX = Math.min(...xs);
  let maxX = Math.max(...xs);
  let minY = Math.min(...ys);
  let maxY = Math.max(...ys);
  const inside = (x, y) => {
    let hit = false;
    for (const ring of polygon) {
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [xi, yi] = ring[i];
        const [xj, yj] = ring[j];
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
      }
    }
    return hit;
  };
  const edgeDistance = (x, y) => {
    let best = Infinity;
    for (const ring of polygon) {
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [ax, ay] = ring[j];
        const [bx, by] = ring[i];
        const dx = bx - ax;
        const dy = by - ay;
        const t =
          dx || dy
            ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)))
            : 0;
        best = Math.min(best, Math.hypot(x - (ax + t * dx), y - (ay + t * dy)));
      }
    }
    return best;
  };
  let best = polygonCentroid(polygon);
  let bestScore = inside(...best) ? edgeDistance(...best) : -1;
  for (let pass = 0; pass < 4; pass++) {
    const steps = 24;
    for (let i = 0; i <= steps; i++) {
      for (let j = 0; j <= steps; j++) {
        const x = minX + ((maxX - minX) * i) / steps;
        const y = minY + ((maxY - minY) * j) / steps;
        if (!inside(x, y)) continue;
        const score = edgeDistance(x, y);
        if (score > bestScore) {
          bestScore = score;
          best = [x, y];
        }
      }
    }
    const spanX = (maxX - minX) / 4;
    const spanY = (maxY - minY) / 4;
    [minX, maxX, minY, maxY] = [best[0] - spanX, best[0] + spanX, best[1] - spanY, best[1] + spanY];
  }
  return best;
}

const entries = [];
for (const id of Object.keys(TERRITORY_REGIONS)) {
  const kept = keptPolygons(merged.get(id));
  const d = kept.map(polygonToPath).join('');
  const points = kept.flatMap((p) => p[0]);
  const bx = Math.min(...points.map((p) => p[0]));
  const by = Math.min(...points.map((p) => p[1]));
  const bw = Math.max(...points.map((p) => p[0])) - bx;
  const bh = Math.max(...points.map((p) => p[1])) - by;
  const [ax, ay] = visualCenter(kept[0]);
  entries.push(
    `  ${id}: {\n    anchor: { x: ${round(ax)}, y: ${round(ay)} },\n` +
      `    bbox: { x: ${round(bx)}, y: ${round(by)}, width: ${round(bw)}, height: ${round(bh)} },\n` +
      `    d: '${d}',\n  },`,
  );
}

const unclaimedD = unclaimed
  .filter((p) => polygonArea(p) >= MIN_ISLET_AREA)
  .map(polygonToPath)
  .join('');

/** Serializes a GeoJSON geometry as rounded path data, resampled for curved lines. */
function geometryPath(geometry) {
  const curved = geoNaturalEarth1()
    .scale(projection.scale())
    .translate(projection.translate())
    .precision(0.3);
  return geoPath(curved).digits(1)(geometry).replace(/,/g, ' ');
}

const sphereD = geometryPath(SPHERE);
const graticuleD = geometryPath(geoGraticule().step([30, 30])());

const contactLines = [...contacts].sort().map((pair) => {
  const [a, b] = pair.split('|');
  return `  ['${a}', '${b}'],`;
});

const output = `// GENERATED by scripts/map/build-map-geometry.mjs from Natural Earth 50m (public domain).
// Do not edit by hand: change scripts/map/territory-regions.mjs and run \`pnpm map:build\`.
import type { TerritoryId } from '@engine/map/map.models';
import type { TerritoryGeometry } from './territory-geometry.model';

export const MAP_VIEWBOX = { width: ${WIDTH}, height: ${HEIGHT} } as const;

export const TERRITORY_GEOMETRY: Readonly<Record<TerritoryId, TerritoryGeometry>> = {
${entries.join('\n')}
};

/** Pairs of territories whose shapes share a border. */
export const TERRITORY_CONTACTS: readonly (readonly [TerritoryId, TerritoryId])[] = [
${contactLines.join('\n')}
];

/** Land that belongs to no territory, drawn as terra incognita. */
export const UNCLAIMED_LAND_D = '${unclaimedD}';

/** Outline of the globe: the edge of the sea. */
export const SPHERE_D = '${sphereD}';

/** Meridians and parallels every 30 degrees. */
export const GRATICULE_D = '${graticuleD}';
`;

writeFileSync(OUTPUT, output);
writeFileSync(
  SCSS_OUTPUT,
  `// GENERATED by scripts/map/build-map-geometry.mjs: the map viewBox aspect ratio for CSS sizing.
$map-aspect: ${(WIDTH / HEIGHT).toFixed(5)};
`,
);
console.log(
  `viewBox ${WIDTH}x${HEIGHT}, ${(output.length / 1024).toFixed(1)} KiB, ${contacts.size} contacts`,
);
console.log(`unassigned: ${unassignedNames.sort().join(', ')}`);
