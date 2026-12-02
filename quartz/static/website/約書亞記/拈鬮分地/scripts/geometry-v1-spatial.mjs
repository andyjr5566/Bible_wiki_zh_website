import { readFileSync } from 'node:fs';
import { area, bbox, booleanClockwise, booleanPointInPolygon, booleanValid, kinks, lineIntersect,
  lineString, multiPolygon, polygon } from '@turf/turf';
import clipping from 'polygon-clipping';
import { feature } from 'topojson-client';

export const read = path => JSON.parse(readFileSync(new URL('../' + path, import.meta.url), 'utf8').replace(/^\uFEFF/, ''));
export const hydro = read('src/data/hydro.json');
export const features = Object.fromEntries(hydro.features.map(feature => [feature.id, feature]));
export const lines = id => {
  const { type, coordinates } = features[id].geometry;
  return type === 'LineString' ? [coordinates] : coordinates;
};
export const last = sequence => sequence.at(-1);
export const same = (a, b) => a[0] === b[0] && a[1] === b[1];
export const reverse = sequence => [...sequence].reverse();
export const close = ring => same(ring[0], last(ring)) ? ring : [...ring, ring[0]];
export const metric = p => [p[0] * 94400, p[1] * 111320];
export const distance = (a, b) => {
  const [x, y] = metric(a), [u, v] = metric(b);
  return Math.hypot(x - u, y - v);
};

export function snap(point, line) {
  const [x, y] = metric(point);
  let best = { distance: Infinity };
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i];
    const [u, v] = metric(a), [w, z] = metric(b);
    const dx = w - u, dy = z - v;
    const t = dx || dy ? Math.max(0, Math.min(1, ((x - u) * dx + (y - v) * dy) / (dx * dx + dy * dy))) : 0;
    const offset = Math.hypot(x - u - dx * t, y - v - dy * t);
    if (offset < best.distance) {
      best = { index: i - 1 + t, distance: offset,
        point: t === 0 ? a : t === 1 ? b : [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t] };
    }
  }
  return best;
}

export function slice(line, start, end) {
  if (start.index > end.index) return reverse(slice(line, end, start));
  return [start.point, ...line.slice(Math.floor(start.index) + 1, Math.ceil(end.index)), end.point]
    .filter((point, i, sequence) => !i || !same(point, sequence[i - 1]));
}

export function shoreArc(ring, from, to, through) {
  const a = snap(from, ring), b = snap(to, ring);
  const direct = slice(ring, a, b);
  // The repeated vertex of a closed ring projects to index 0.
  const wrapped = a.index < b.index
    ? [...reverse(lineStart(ring, a)), ...reverse(lineEnd(ring, b)).slice(1)]
    : [...lineEnd(ring, a), ...lineStart(ring, b).slice(1)];
  return snap(through, direct).distance < snap(through, wrapped).distance ? direct : wrapped;
}

const lineStart = (line, end) => slice(line, {index: 0, point: line[0]}, end);
const lineEnd = (line, start) => slice(line, start, {index: line.length - 1, point: last(line)});
export { lineStart, lineEnd };

export const water = ['mediterranean', 'dead-sea', 'galilee'].map(id => [close(features[id].properties.waterMask)]);
const [west, south, east, north] = hydro.bbox;
export const frame = [[[west, south], [east, south], [east, north], [west, north], [west, south]]];
export const lowerJordan = [...lines('jordan')[1], ...lines('jordan')[2].slice(1)];
const upperJordan = lines('jordan')[0];
// The two lake chords and frame extensions exist only for land-side clipping.
const divider = [[upperJordan[0][0], north], ...upperJordan, ...lowerJordan, [35.45, 30.92], [35.25, south]];
export const banks = {
  east: [close([...divider, [east, south], [east, north]])],
  west: [close([...divider, [west, south], [west, north]])],
};
export const land = clipping.difference(frame, ...water);
export const onLand = point => booleanPointInPolygon(point, multiPolygon(land));
export const surface = coordinates => coordinates.length ? area(multiPolygon(coordinates)) : 0;
export const clipFill = (ring, bank) => clipping.intersection([close(ring)], land, banks[bank]);
export const clipCoverage = (rings, bank, limit = null) => clipping.intersection(
  clipping.union(...rings.map(ring => [ring])), land, banks[bank], ...(limit ? [limit] : []),
);
export const inWater = coordinates => water.reduce((sum, body) => sum + surface(clipping.intersection(coordinates, body)), 0);
export const wrongBank = (coordinates, bank) => surface(clipping.difference(coordinates, banks[bank]));

export const MIN_DISPLAY_AREA_M2 = 150_000_000;
export const MAX_APPROACH_M = 15_000;
export const within = (point, coordinates) => booleanPointInPolygon(point, multiPolygon(coordinates), {ignoreBoundary: true});
export const length = points => points.slice(1).reduce((sum, point, i) => sum + distance(points[i], point), 0);

export function simpleRing(ring) {
  return ring.length > 3 && same(ring[0], last(ring))
    && new Set(ring.slice(0, -1).map(p => p.join(','))).size === ring.length - 1
    && kinks(polygon([ring])).features.length === 0;
}

export function validArea(coordinates) {
  return coordinates.length > 0 && booleanValid(multiPolygon(coordinates)) &&
    coordinates.every(rings => !kinks(polygon(rings)).features.length &&
      rings.every((ring, i) => simpleRing(ring) && booleanClockwise(ring) === (i > 0)));
}

export function crossesInterior(path, coordinates) {
  const shape = multiPolygon(coordinates);
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i], edge = [a, b];
    const cuts = [0, 1, ...lineIntersect(lineString(edge), shape).features.map(hit => snap(hit.geometry.coordinates, edge).index)]
      .sort((a, b) => a - b);
    for (let j = 1; j < cuts.length; j++) {
      if ((cuts[j] - cuts[j - 1]) * distance(a, b) < 0.2) continue;
      const fraction = (cuts[j - 1] + cuts[j]) / 2;
      const mid = a.map((x, k) => x + (b[k] - x) * fraction);
      if (within(mid, coordinates) && coordinates.every(poly => poly.every(ring => snap(mid, ring).distance > 1))) return true;
    }
  }
  return false;
}

export function haloRing(center, radiusM) {
  return close(Array.from({length: 64}, (_, i) => {
    const angle = 2 * Math.PI * i / 64;
    return [center[0] + Math.cos(angle) * radiusM / 94400, center[1] + Math.sin(angle) * radiusM / 111320];
  }));
}

export function interiorLabel(coordinates, preference, avoid = []) {
  const largest = coordinates.reduce((a, b) => surface([b]) > surface([a]) ? b : a);
  const limits = preference ? coordinates : [largest];
  let [west, south, east, north] = bbox(multiPolygon(limits));
  let best = null;
  let bestScore = -Infinity;
  for (let round = 0; round < 5; round++) {
    const dx = (east - west) / 14, dy = (north - south) / 14;
    for (let row = 0; row <= 14; row++) for (let col = 0; col <= 14; col++) {
      const candidate = [west + col * dx, south + row * dy];
      if (!within(candidate, limits)) continue;
      const clearance = Math.min(...limits.flatMap(rings => rings.map(ring => snap(candidate, ring).distance)));
      const crowding = avoid.reduce((sum, point) => sum + Math.max(0, 24_000 - distance(candidate, point)), 0);
      const score = clearance - (preference ? 1.4 * distance(candidate, preference) : 0) - 2.5 * crowding;
      if (score > bestScore) [best, bestScore] = [candidate, score];
    }
    if (!best) throw Error('No interior point for visible area');
    [west, south, east, north] = [best[0] - dx, best[1] - dy, best[0] + dx, best[1] + dy];
  }
  return best;
}

export function boundaryPaths(data) {
  const { segmentGeometry } = data;
  const collection = feature(segmentGeometry, segmentGeometry.objects.boundaryParts);
  return collection.features.map(row => [row.id, row.geometry.coordinates]);
}
