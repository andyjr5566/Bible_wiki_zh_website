import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { booleanPointInPolygon, kinks, nearestPointOnLine, lineString, polygon } from '@turf/turf';

const file = new URL('../src/data/hydro.json', import.meta.url);
const raw = readFileSync(file);
const data = JSON.parse(raw);
assert.equal(data.type, 'FeatureCollection');
assert.deepEqual(data.bbox, [33.6, 29.8, 37.2, 34.8]);
const [west, south, east, north] = data.bbox;
const features = new Map(data.features.map(feature => [feature.id, feature]));
assert.equal(features.size, data.features.length, 'unique feature IDs');
assert.deepEqual([...features.keys()], [
  'jordan', 'yarmouk', 'jabbok', 'arnon', 'zered', 'kishon', 'yarkon', 'kanah',
  'sorek', 'besor', 'arish', 'hinnom', 'mediterranean', 'galilee', 'dead-sea',
]);

const checkLine = (line, id) => {
  assert.ok(line.length >= 2, id);
  for (const [lon, lat] of line) {
    assert.ok(Number.isFinite(lon) && Number.isFinite(lat), id);
    assert.ok(lon >= west && lon <= east && lat >= south && lat <= north, id);
  }
  for (let i = 1; i < line.length; i += 1) {
    assert.notDeepEqual(line[i], line[i - 1], `${id}: repeated adjacent coordinate`);
  }
};

let vertexCount = 0;
let reachCount = 0;
const reachIds = new Set();
for (const [id, {geometry, properties}] of features) {
  assert.ok(properties.name && properties.modernName && properties.method, id);
  assert.ok(['high', 'medium', 'low'].includes(properties.confidence), id);
  assert.ok(properties.sources.every(source => data.sources[source]), id);
  checkLine([properties.labelPoint, [west, south]], id);
  if (properties.kind === 'shoreline') {
    assert.equal(geometry.type, 'LineString', id);
    checkLine(geometry.coordinates, id);
    vertexCount += geometry.coordinates.length;
    const ring = properties.waterMask;
    checkLine(ring, id);
    assert.deepEqual(ring[0], ring.at(-1), id);
    assert.equal(kinks(polygon([ring])).features.length, 0, `${id}: crossed water mask`);
  } else {
    assert.equal(geometry.type, 'MultiLineString', id);
    assert.equal(geometry.coordinates.length, properties.reaches.length, id);
    for (const [index, reach] of properties.reaches.entries()) {
      const line = geometry.coordinates[index];
      checkLine(line, reach.id);
      assert.ok(!reachIds.has(reach.id), 'unique reach IDs');
      assert.ok(['medium', 'low'].includes(reach.confidence), reach.id);
      reachIds.add(reach.id);
      reachCount += 1;
      vertexCount += line.length;
      if (index && reach.id !== 'jordan-lower-01') {
        assert.deepEqual(geometry.coordinates[index - 1].at(-1), line[0], reach.id);
      }
    }
  }
}

const galilee = features.get('galilee').properties.waterMask;
const galileePolygon = polygon([galilee]);
const deadSea = features.get('dead-sea').properties;
assert.equal(deadSea.contourElevationM, -395);
assert.ok(booleanPointInPolygon([35.49, 31.55], polygon([deadSea.waterMask])), 'north basin');
assert.ok(booleanPointInPolygon([35.46, 31.16], polygon([deadSea.waterMask])), 'south basin');

const lines = id => features.get(id).geometry.coordinates;
const shoreDistance = (ring, coordinate) => nearestPointOnLine(
  lineString(ring), coordinate, {units: 'meters'},
).properties.dist;
const jordan = lines('jordan');
assert.ok(shoreDistance(galilee, jordan[0].at(-1)) < 1, 'upper Jordan lake entry');
assert.ok(shoreDistance(galilee, jordan[1][0]) < 1, 'lower Jordan lake outlet');
assert.ok(shoreDistance(deadSea.waterMask, jordan.at(-1).at(-1)) < 1, 'Jordan at the Salt Sea');
for (const coordinate of jordan.flat()) {
  if (booleanPointInPolygon(coordinate, galileePolygon, {ignoreBoundary: true})) {
    assert.ok(shoreDistance(galilee, coordinate) < 1, 'Jordan stays out of the lake body');
  }
}
for (const [child, trunk] of [['kanah', 'yarkon'], ['jabbok', 'jordan'], ['yarmouk', 'jordan']]) {
  const outlet = lines(child).at(-1).at(-1);
  assert.ok(lines(trunk).flat().some(point => point[0] === outlet[0] && point[1] === outlet[1]), child);
}
const uncertainty = features.get('kanah').properties.reaches.filter(reach => reach.confidence === 'low');
assert.equal(uncertainty.length, 1, 'keep the unstable Qana reach separately styled');
assert.equal(features.get('yarkon').properties.openBibleId, null, 'Me-jarkon is separately represented');
console.log(`${features.size} features, ${reachCount} reaches, ${vertexCount} vertices, ${raw.length} bytes (${gzipSync(raw).length} gzip)`);
