import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';
import { lineString, simplify } from '@turf/turf';
import { topology } from 'topojson-server';
import { groupIdenticalSites } from './apply-city-rulings.mjs';
import { applyNarrativeRulings } from './apply-narrative-rulings.mjs';
import { normalizeGtQuotes } from './gt-quote-attribution.mjs';
import { measureCityCoverage, MIN_CITY_COVERAGE } from './city-coverage.mjs';
import { writeExamplePlaces } from './sync-example-places.mjs';
import { read, hydro, features, lines, last, same, reverse, distance, snap, slice, shoreArc,
  lineEnd, lowerJordan, clipFill, surface, close, simpleRing, validArea, length, crossesInterior,
  MIN_DISPLAY_AREA_M2, MAX_APPROACH_M, onLand, clipCoverage, haloRing, interiorLabel } from './geometry-v1-spatial.mjs';

const spec = read('spec/boundaries.yaml');
const catalog = read('spec/places.yaml');
const candidates = read('evidence/位置候選.json');
const examples = read('src/data/examples.json');
const samples = read('spec/samples.json');
const cityLists = read('spec/lists/cities.yaml');
const old = read('src/data/geometry-v0.json');
const out = path => fileURLToPath(new URL('../' + path, import.meta.url));
const places = {};

function median(values) {
  const ordered = [...values].sort((a, b) => a - b);
  return (ordered[Math.floor((ordered.length - 1) / 2)] + ordered[Math.floor(ordered.length / 2)]) / 2;
}

function placement(row) {
  const { proposal: suggested, candidates: options, ruling } = row;
  const proposal = {...suggested, ...ruling};
  const adopted = proposal.adopted.map(id => options.find(option => option.id === id)).filter(Boolean);
  const span = Math.max(0, ...adopted.flatMap(a => adopted.map(b => distance(a.coordinate, b.coordinate) / 1000)));
  if (proposal.mode === '待定位') return { coordinate: null, mode: '待定位', confidence: '未定',
    reason: proposal.reason, alternatives: options.map(({id, label, coordinate}) => ({id, label, coordinate})) };
  if (!proposal.coordinate || !adopted.length) throw Error(`Missing approved control: ${row.id}`);
  const coordinate = !ruling?.coordinate && proposal.mode === '一帶' && adopted.length > 1 && span <= 25
    ? [0, 1].map(axis => +median(adopted.map(p => p.coordinate[axis])).toFixed(6))
    : span > 25 ? adopted[0].coordinate : proposal.coordinate;
  return { coordinate, mode: span > 25 ? '點' : proposal.mode, confidence: proposal.confidence ?? '中', reason: proposal.reason,
    adopted: span > 25 ? [adopted[0].id] : proposal.adopted, spanKm: +(span.toFixed(2)),
    ...(proposal.note ? {note: proposal.note} : {}),
    ...(proposal.nudged ? {nudged: true, nudgedFrom: proposal.nudgedFrom, nudgeDistanceM: proposal.nudgeDistanceM} : {}),
    alternatives: options.filter(p => proposal.nudged || !proposal.adopted.includes(p.id) || (span > 25 && p.id !== adopted[0].id))
      .map(({id, label, coordinate}) => ({id, label, coordinate})) };
}

const reviewRows = new Map([...candidates.places, ...(candidates.cityRechecks ?? []).filter(row => row.ruling)]
  .map(row => [row.id, row]));
const decisions = Object.fromEntries([...reviewRows].map(([id, row]) => [id, placement(row)]));
decisions['place-shihor'] = { ...decisions['place-shihor'], coordinate: decisions['place-brook-of-egypt'].coordinate,
  mode: '地物', confidence: '中', adopted: decisions['place-brook-of-egypt'].adopted,
  alternatives: decisions['place-shihor'].alternatives.filter(option => option.label === 'Pelusiac branch of the Nile'),
  reason: '書13:3 的西曷河在此採阿里什旱溪，另存佩盧西亞古汊的說法。' };
const roster = new Map([...catalog.places, ...spec.places.filter(row => !catalog.places.some(p => p.id === row.id))]
  .map(row => [row.id, row]));
for (const row of candidates.places) {
  if (!roster.has(row.id)) roster.set(row.id, row);
}
for (const [id, row] of roster) {
  const decision = decisions[id] ?? {coordinate: null, mode: '待定位', confidence: '未定'};
  const {coordinate, ...detail} = decision;
  const review = reviewRows.get(id);
  const status = review?.ruling?.status ?? (review?.reviewStatus === 'pending' ? 'proposed' : null);
  places[id] = { name: row.name, category: row.category ?? row.kind ?? '城',
    refs: row.allRefs ?? row.refs ?? [row.ref].filter(Boolean), aliases: row.aliases ?? [],
    placed: !!coordinate, lon: coordinate?.[0] ?? null, lat: coordinate?.[1] ?? null, ...detail,
    ...(status ? {placementStatus: status} : {}) };
}
if (candidates.narrativePlaceReview) applyNarrativeRulings(places, candidates.narrativePlaceReview);
if (candidates.cityReview?.ruling) groupIdenticalSites(places, reviewRows);
const pt = id => places[id]?.placed ? [places[id].lon, places[id].lat] : null;
const boundaryPoint = id => places[id]?.placementRuling === 17 ? null : pt(id);
const p = suffix => pt('place-' + suffix);
const byPart = {};
const segments = {};
const holdings = Object.fromEntries(Object.entries(spec.segmentIndex).map(([id, ids]) => [id, [...ids]]));
const coast = lines('mediterranean')[0];
const salt = lines('dead-sea')[0];
const mouth = last(lowerJordan);
const arnonLine = lines('arnon')[0];
const arnonMouth = last(arnonLine);
const arnon = lineEnd(arnonLine, snap(p('aroer-arnon'), arnonLine));
const hinnomLine = lines('hinnom')[0];
const hinnom = slice(hinnomLine, snap(p('en-rogel'), hinnomLine), snap(p('hinnom'), hinnomLine));
const valleyRun = spawnSync('python', ['-B', out('scripts/geometry-v1-valleys.py')], {
  input: JSON.stringify({ arnon, hinnom }), encoding: 'utf8',
});
if (valleyRun.status !== 0) throw Error(valleyRun.error ?? valleyRun.stderr);
const valleyTrials = JSON.parse(valleyRun.stdout);
const kanahTrials = examples.kanah.river.reaches.map(({ id, robustness }) => ({id, ...robustness}));

function acceptedValley(id, guide) {
  const trial = valleyTrials[id];
  const route = trial.route;
  delete trial.route;
  if (!route || trial.possibleValleySwitch) return guide;
  const coordinates = [guide[0], ...route, last(guide)]
    .filter((point, index, points) => !index || distance(point, points[index - 1]) >= 0.2);
  return simplify(lineString(coordinates), {tolerance: 0.00013, highQuality: true}).geometry.coordinates;
}

function meridianOrParallel(line, axis, value, prefer) {
  const hits = [];
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i];
    if (a[axis] === b[axis] || (value - a[axis]) * (value - b[axis]) > 0) continue;
    const t = (value - a[axis]) / (b[axis] - a[axis]);
    const point = a.map((coordinate, k) => k === axis ? value : coordinate + (b[k] - coordinate) * t);
    hits.push({index: i - 1 + t, point});
  }
  if (!hits.length) throw Error(`No control crossing at ${value}`);
  return prefer === 'westernmost'
    ? hits.reduce((a, b) => a.point[0] <= b.point[0] ? a : b)
    : hits[0];
}

const gadSouth = meridianOrParallel(lowerJordan, 1, mouth[1] + 0.009, 'westernmost');
const benjaminNorth = meridianOrParallel(lowerJordan, 1, p('jericho')[1] + 0.008, 'westernmost');
const gadJordan = lines('jordan')[1];
const yarkon = lines('yarkon');
const kanah = lines('kanah');
const kanahEast = meridianOrParallel(kanah[0], 0, p('tappuah-ephraim')[0] - 0.013);
const arish = last(lines('arish'));
const arishShore = snap(last(arish), coast);
const jabneelShore = snap(p('jabneel-judah'), coast);
const gezerShore = snap(p('gezer'), coast);
const ashzibShore = snap(p('achzib-asher'), coast);
const sidonShore = snap(p('sidon'), coast);
const upperJordan = lines('jordan')[0];
const lakeWest = shoreArc(lines('galilee')[0], last(upperJordan), gadJordan[0], [35.523, 32.812]);
const issacharReach = [0.008, -0.008].map(offset =>
  meridianOrParallel(lowerJordan, 1, p('beth-shemesh-issachar')[1] + offset, 'westernmost'));
const jordanParts = [
  {key: 'channel-outlet', line: gadJordan, hydroId: 'jordan', drawing: 'dashed'},
  {key: 'upper-valley', line: slice(lowerJordan, {point: last(gadJordan), index: gadJordan.length - 1}, issacharReach[0]), hydroId: 'jordan'},
  {key: 'issachar-reach', line: slice(lowerJordan, ...issacharReach), hydroId: 'jordan'},
  {key: 'north', line: slice(lowerJordan, issacharReach[1], benjaminNorth), hydroId: 'jordan'},
  {key: 'shared', line: slice(lowerJordan, benjaminNorth, gadSouth), hydroId: 'jordan'},
  {key: 'south', line: lineEnd(lowerJordan, gadSouth), hydroId: 'jordan'},
];
const reubenShore = shoreArc(salt, mouth, arnonMouth, [35.585, 31.71]);
function pointAlong(line, metres) {
  for (let i = 1; i < line.length; i++) {
    const start = line[i - 1], end = line[i], length = distance(start, end);
    if (metres < length) return {index: i - 1 + metres / length,
      point: start.map((coordinate, j) => coordinate + (end[j] - coordinate) * metres / length)};
    metres -= length;
  }
  throw Error('The requested trim exceeds the line');
}
const reubenNorth = pointAlong(reubenShore, 950);
const southernSaltPoint = salt.reduce((a, b) => a[1] < b[1] ? a : b);
const saltWest = shoreArc(salt, southernSaltPoint, mouth, [35.402, 31.52]);
const downstreamYarkon = [lineEnd(yarkon[0], snap(last(last(kanah)), yarkon[0])), yarkon[1]];

const part = (key, line, hydroId, drawing) => ({ key, line, hydroId, drawing });
const riverTarget = (from, line, side = 'westernmost') => meridianOrParallel(line, 1, from[1], side).point;
const special = {
  'reuben-arnon': { parts: [part('valley', acceptedValley('arnon', arnon), 'arnon', valleyTrials.arnon.possibleValleySwitch ? 'dashed' : 'solid')],
    uses: ['aroer-arnon', 'arnon'], side: 'north', trial: 'arnon', gaps: ['arnon-city'], partial: true },
  'reuben-jordan': { parts: [part('east-shore', lineEnd(reubenShore, reubenNorth), 'dead-sea')],
    uses: ['arnon', 'salt-sea'], side: 'east', partial: true, reason: '鹽海東岸由亞嫩谷口向北，北端與迦得之間留白。' },
  'gad-jordan': { parts: jordanParts.slice(0, -1), uses: ['jordan', 'chinnereth-sea'], side: 'east',
    partial: true, reason: '南端只取鹽海北端一帶，向北循約但河至基尼烈海。' },
  'benjamin-east': { sharedBefore: ['gad-jordan/shared'], parts: [last(jordanParts)], uses: ['jordan', 'jericho', 'salt-sea'],
    side: 'west', reason: '耶利哥北方的河道至鹽海北端。古河口位置仍留在名冊。' },
  'judah-brook-sea': { parts: [part('outlet', lineEnd(arish, snap(p('brook-of-egypt'), arish)), 'arish', 'dashed')],
    uses: ['brook-of-egypt', 'sea-west'], side: 'east', partial: true, reason: '循阿里什旱溪已辨的出口到海，押們至入河處仍留白。' },
  'judah-salt': { parts: [part('west-shore', saltWest, 'dead-sea')], uses: ['salt-sea'], side: 'west',
    reason: '取約 −395 公尺岸線的西岸。南北兩端以本版岸線控制點表示。' },
  'judah-west': { parts: [part('coast', slice(coast, arishShore, jabneelShore), 'mediterranean')],
    uses: ['brook-of-egypt', 'jabneel-judah', 'sea-west'], side: 'east' },
  'judah-hinnom': { parts: [part('valley', acceptedValley('hinnom', hinnom), 'hinnom', 'dashed')], uses: ['en-rogel', 'hinnom'],
    gaps: ['jerusalem'], partial: true, trial: 'hinnom', side: 'south' },
  'judah-north-sea': { parts: [part('approach', [p('jabneel-judah'), jabneelShore.point], null, 'dashed')],
    uses: ['jabneel-judah', 'sea-west'] },
  'joseph-sea': { parts: [part('approach', [p('gezer'), gezerShore.point], null, 'dashed')], uses: ['gezer', 'sea-west'] },
  'ephraim-jordan': { parts: [part('approach', [p('jericho'), benjaminNorth.point], null, 'dashed')],
    uses: ['jericho', 'jordan'], side: 'west' },
  'issachar-jordan': { sharedAfter: ['gad-jordan/issachar-reach'], parts: [
    part('approach', [p('beth-shemesh-issachar'), riverTarget(p('beth-shemesh-issachar'), lowerJordan)], null, 'dashed')],
    uses: ['beth-shemesh-issachar', 'jordan'], side: 'west', partial: true },
  'naphtali-jordan': { parts: [
    part('north-river', lineEnd(upperJordan, snap(p('lakkum'), upperJordan)), 'jordan'),
    part('west-shore', lakeWest, 'galilee'),
  ], sharedAfter: ['gad-jordan/channel-outlet'], uses: ['lakkum', 'jabneel-naphtali', 'chinnereth-sea', 'jordan'],
    side: 'west', partial: true },
  'zebulun-stream': { parts: [part('approach', [p('dabbesheth'), snap(p('jokneam'), lines('kishon')[0]).point], null, 'dashed')],
    uses: ['dabbesheth', 'jokneam', 'jokneam-stream'] },
  'asher-sea': { parts: [part('approach', [p('achzib-asher'), ashzibShore.point], null, 'dashed'),
    part('coast', slice(coast, ashzibShore, sidonShore), 'mediterranean')],
    uses: ['achzib-asher', 'sidon', 'sea-west'], side: 'east', partial: true },
  'kanah-01': { parts: [part('approach', [p('tappuah-ephraim'), kanahEast.point], null, 'dashed')],
    uses: ['tappuah-ephraim', 'kanah'], reason: '他普亞西方接點取已辨河谷上的控制點。' },
  'kanah-02': { parts: [], uses: ['kanah'], side: 'south', sideOnly: true },
  'kanah-03': { parts: kanah.map((line, i) => part(`valley-${i + 1}`, i ? line : lineEnd(line, kanahEast),
    'kanah', i === 1 ? 'dashed' : 'solid')), uses: ['kanah'], trial: 'kanah',
    side: { 'allot-ephraim': 'south', 'allot-manasseh-west': 'north' } },
  'kanah-04': { parts: downstreamYarkon.map((line, i) => part(`downstream-${i + 1}`, line, 'yarkon', 'dashed')),
    uses: ['kanah', 'sea-west'], side: { 'allot-ephraim': 'south', 'allot-manasseh-west': 'north' },
    reason: '加拿河合流後循雅孔河至海。' },
};

// Side offsets are routing controls for a dashed approach. They never stand in for the town marker.
const offsets = {
  'judah-kadesh': [0, -0.009],
  'judah-beth-arabah': [0, 0.007],
  'judah-ekron': [0, 0.006],
  'ephraim-janoah': [0.007, 0],
  'asher-cabul': [-0.006, 0],
};
// Only landmarks the verse passes through can interrupt the line. Contextual landmarks remain in evidence.
const intervening = { 'joseph-horon': ['place-japhletite-border'] };
const boundaryRows = [...spec.segments, ...spec.kanah.segments];
const controlsBySegment = {};

for (const row of boundaryRows) {
  const key = row.id.slice(4), config = special[key];
  const controls = [row.from, ...(intervening[key] ?? []), row.to].filter(Boolean);
  const missing = controls.filter(id => !boundaryPoint(id));
  const owners = [...row.owners];
  controlsBySegment[row.id] = [...new Set([...controls, ...row.landmarkIds ?? []])].filter(id => boundaryPoint(id));
  let parts = config?.parts ?? [];
  if (!config && row.from && row.to && !missing.length && ['短虛線', '側繞'].includes(row.drawing)) {
    const from = boundaryPoint(row.from), to = boundaryPoint(row.to);
    if (row.drawing !== '側繞' || offsets[key]) {
      const target = offsets[key] ? to.map((coordinate, i) => coordinate + offsets[key][i]) : to;
      if (!same(from, target)) parts = [part('approach', [from, target], null, 'dashed')];
    }
  }
  const excluded = parts.filter(item => !item.hydroId && length(item.line) > MAX_APPROACH_M);
  const created = parts.filter(item => !excluded.includes(item)).map(item => {
    const id = row.id + '/' + item.key;
    byPart[id] = {coordinates: item.line, drawing: item.drawing ?? 'solid', hydroId: item.hydroId ?? null};
    return id;
  });
  const partIds = [...(config?.sharedBefore ?? []).map(id => 'seg-' + id), ...created,
    ...(config?.sharedAfter ?? []).map(id => 'seg-' + id)];
  const used = config ? config.uses.map(id => 'place-' + id) : partIds.length ? controls : [];
  if (used.some(id => !pt(id))) throw Error(`Unplaced control in ${row.id}: ${used.filter(id => !pt(id))}`);
  const drawable = partIds.map(id => byPart[id].drawing);
  const style = drawable.length ? new Set(drawable).size === 1 ? drawable[0] : 'mixed' : config?.sideOnly ? 'side' : 'gap';
  segments[row.id] = { id: row.id, owners, drawing: style, partIds, placeIds: partIds.length ? used : [],
    side: config?.side ?? null, from: row.from, to: row.to, partial: !!config?.partial || !!(partIds.length && excluded.length),
    gapPlaceIds: partIds.length ? (config?.gaps ?? []).filter(id => !pt(id)) : missing,
    gapEndpoints: partIds.length ? [] : controls.filter(id => boundaryPoint(id)),
    ...(config?.trial ? { trialId: config.trial } : {}),
    label: row.label, direction: row.direction, reason: config?.reason ?? row.reason,
    verses: row.verses, evidenceIds: row.evidenceIds,
    omitted: excluded.map(item => ({key: item.key, reason: 'distance', lengthM: Math.round(length(item.line))})) };
}
for (const row of Object.values(segments)) {
  for (const id of row.partIds) {
    const ownerSides = byPart[id].ownerSides ??= {};
    for (const {allotmentId} of row.owners) {
      ownerSides[allotmentId] = typeof row.side === 'object' && row.side ? row.side[allotmentId] : row.side;
    }
  }
}

// Walk the attested chains in perimeter order. Reversing a chain never reverses its source record.
// An interval between disjoint chains becomes a fill bridge, even if a named town lies between them.
const fillChains = {
  reuben: ['reuben-arnon', '~reuben-jordan', '@beth-jeshimoth'],
  gad: ['gad-jordan', '~gad-ammon'],
  judah: ['judah-west', '~judah-north-sea', '~judah-jabneel', '~judah-baalah-hill', '~judah-shikkeron',
    '~judah-ekron', '~judah-timnah', '~judah-hinnom', '~judah-en-rogel', '~judah-beth-arabah',
    '~judah-salt', '@wilderness-of-zin', '@kadesh-barnea', 'judah-brook-sea'],
  ephraim: ['ephraim-michmethath', 'ephraim-taanath', 'ephraim-janoah', 'ephraim-jericho', 'ephraim-jordan',
    'joseph-ataroth', 'joseph-gezer', 'joseph-sea', '~kanah-04', '~kanah-03', '~kanah-01', 'ephraim-upper-horon'],
  'manasseh-west': ['kanah-03', 'kanah-04', 'manasseh-tappuah'],
  benjamin: ['~judah-beth-arabah', '~benjamin-east', 'joseph-ataroth', 'benjamin-west',
    'judah-hinnom', '~judah-en-rogel'],
  zebulun: ['~zebulun-stream', '~zebulun-dabbesheth', '~zebulun-mareal', 'zebulun-chisloth',
    'zebulun-daberath', 'zebulun-japhia'],
  asher: ['asher-sea', '~asher-tyre', '~asher-ramah', '~asher-sidon', '~asher-kanah', '~asher-hammon',
    '~asher-rehob', '~asher-ebron', '~asher-cabul', '~asher-neiel', 'asher-carmel'],
  naphtali: ['naphtali-lakkum', 'naphtali-jordan', '~naphtali-hukkok'],
};
function buildFill(chain, bank) {
  const entries = chain.flatMap(key => {
    if (key.startsWith('@')) {
      const controlId = 'place-' + key.slice(1);
      return [{controlId, path: [pt(controlId)]}];
    }
    const reversed = key.startsWith('~');
    const ids = segments['seg-' + key.replace(/^~/, '')].partIds;
    return (reversed ? reverse(ids) : ids).map(id => ({
      id, reversed, path: reversed ? reverse(byPart[id].coordinates) : byPart[id].coordinates,
    }));
  });
  const perimeter = entries.filter(row => row.id).map(({id, reversed}) => ({id, reversed}));
  const distinctSegments = new Set(perimeter.map(item => item.id.split('/')[0])).size;
  const waterParts = perimeter.filter(item => byPart[item.id].hydroId).length;
  const fail = reason => ({coordinates: [], bridges: [], perimeter: [], bank, reason});
  if (distinctSegments < 3 && (distinctSegments < 2 || waterParts < 2)) return fail('insufficient-boundaries');
  const ring = [];
  const bridges = [];
  const append = (point, next, previous) => {
    if (ring.length && distance(last(ring), point) < 0.2) return;
    if (ring.length) {
      const km = distance(last(ring), point) / 1000;
      bridges.push({ bridged: true, coordinates: [last(ring), point], fromPart: previous.id ?? null, toPart: next.id ?? null,
        controlIds: [previous.controlId, next.controlId].filter(Boolean),
        lengthKm: +km.toFixed(3), fadeM: Math.round(Math.min(9000, 450 + km * 130)) });
    }
    ring.push(point);
  };
  for (const [i, entry] of entries.entries()) {
    const {path} = entry;
    append(path[0], entry, entries[i - 1]);
    ring.push(...path.slice(1));
  }
  append(ring[0], entries[0], last(entries));
  if (!same(ring[0], last(ring)) && distance(ring[0], last(ring)) < 0.2) ring.pop();
  const outline = close(ring);
  if (!simpleRing(outline)) return fail('self-intersection');
  const coordinates = clipFill(outline, bank).filter(polygon => surface([polygon]) >= 50_000);
  if (surface(coordinates) < MIN_DISPLAY_AREA_M2) return fail('small-area');
  if (!validArea(coordinates)) return fail('invalid-polygon');
  const evidenced = entries.reduce((sum, item) => sum + length(item.path), 0);
  const implied = bridges.reduce((sum, bridge) => sum + bridge.lengthKm * 1000, 0);
  if (evidenced < implied) return fail('too-many-gaps');
  return { coordinates, bridges, perimeter, bank, reason: 'valid-boundaries' };
}

const allotments = samples.allotments.filter(row => row.kind === '支派');
let fills;
function buildFills() {
  return Object.fromEntries(allotments.map(row => {
    const id = row.id.slice(6);
    const bank = row.bank === '河東' ? 'east' : 'west';
    let fill = fillChains[id] ? buildFill(fillChains[id], bank)
      : {coordinates: [], bridges: [], perimeter: [], bank, reason: 'insufficient-boundaries'};
    if (fill.coordinates.length) {
      const check = measureCityCoverage(cityLists.groups, places, row.id, fill.coordinates);
      if (check.inside < check.checked * MIN_CITY_COVERAGE) {
        fill = {coordinates: [], bridges: [], perimeter: [], bank, reason: 'low-city-coverage'};
      }
      fill.candidateCityCoverage = check;
    }
    return [row.id, fill];
  }));
}

// Recheck the perimeters after removing crossing approaches until all surviving fills and paths agree.
for (;;) {
  fills = buildFills();
  let changed = false;
  for (const [id, part] of Object.entries(byPart)) {
    if (part.hydroId) continue;
    const blocker = Object.entries(fills).find(([owner, fill]) => !Object.hasOwn(part.ownerSides, owner)
      && fill.coordinates.length && crossesInterior(part.coordinates, fill.coordinates));
    if (!blocker) continue;
    changed = true;
    const row = segments[id.split('/')[0]];
    row.omitted.push({key: id.split('/')[1], reason: 'crosses-fill', allotmentId: blocker[0]});
    row.partIds = row.partIds.filter(partId => partId !== id);
    if (!row.partIds.length) {
      row.drawing = 'gap';
      row.placeIds = [];
      row.gapEndpoints = [row.from, row.to].filter(place => boundaryPoint(place));
    } else {
      row.partial = true;
      const styles = new Set(row.partIds.map(part => byPart[part].drawing));
      row.drawing = styles.size > 1 ? 'mixed' : [...styles][0];
    }
    delete byPart[id];
  }
  if (!changed) break;
}

const tribes = {};
const clusterLabels = [];
const [frameWest, , frameEast, frameNorth] = hydro.bbox;
const northOfArnon = [close([[frameEast, arnonLine[0][1]], ...arnonLine,
  [frameWest, arnonMouth[1]], [frameWest, frameNorth], [frameEast, frameNorth]])];
const mapAnchor = id => pt(id) && !['海', '河', '溪'].includes(places[id].category)
  && (places[id].category !== '地區' || ['place-gilead', 'place-bashan', 'place-havvoth-jair'].includes(id));
for (const row of allotments) {
  const id = row.id.slice(6);
  const listed = cityLists.groups.filter(group => group.tribeId === row.id).flatMap(group => group.cities);
  const sourceCities = listed.filter(item => item.kind === 'city').map(item => item.placeId);
  const cityIds = [...new Set(sourceCities)].filter(place => pt(place) && onLand(pt(place)));
  const landmarks = listed.filter(item => item.kind === 'landmark').map(item => item.placeId);
  const contextPlaceIds = [...new Set([...landmarks, ...holdings[row.id].flatMap(segment => controlsBySegment[segment])])]
    .filter(place => !cityIds.includes(place) && mapAnchor(place) && onLand(pt(place)));
  const placeIds = [...cityIds, ...contextPlaceIds];
  const points = placeIds.map(pt);
  const fill = fills[row.id];
  const ring = fill.coordinates.reduce((a, b) => surface([a]) >= surface([b]) ? a : b, [[]])[0] ?? [];
  let halo = null;
  let label;
  if (!ring.length) {
    const radiusM = id === 'manasseh-east' ? 18_000 : 13_000;
    const centers = [...new Map(points.map(point => [point.join(','), point])).values()];
    if (!centers.length) throw Error(`No located city or control for ${row.id}`);
    const limit = id === 'reuben' ? northOfArnon : null;
    // The inset measurement area has at least 6.25% of the peak halo opacity.
    const coverage = clipCoverage(centers.map(point => haloRing(point, radiusM * 0.75)), fill.bank, limit);
    const mask = clipCoverage(centers.map(point => haloRing(point, radiusM)), fill.bank, limit);
    if (surface(coverage) < MIN_DISPLAY_AREA_M2) throw Error(`Visible cluster is too small: ${row.id}`);
    const mean = [0, 1].map(axis => centers.reduce((total, point) => total + point[axis], 0) / centers.length);
    label = interiorLabel(coverage, mean, clusterLabels);
    clusterLabels.push(label);
    halo = {centers, radiusM, mask, coverage};
  }
  tribes[row.id] = {
    name: row.holder, kind: ring.length ? 'polygon' : 'cluster', ring, points, label,
    placeIds, cityIds, contextPlaceIds, halo, segmentIds: holdings[row.id],
  };
}
for (const [id, tribe] of Object.entries(tribes)) {
  if (tribe.kind === 'polygon') tribe.label = interiorLabel(fills[id].coordinates, null, clusterLabels);
}

const naturalNames = {
  jordan: ['place-jordan'], jabbok: ['place-jabbok'], arnon: ['place-arnon', 'valley'],
  kishon: ['place-jokneam-stream'], kanah: ['place-kanah'], arish: ['place-brook-of-egypt', 'river', 'place-shihor'],
  hinnom: ['place-hinnom'], mediterranean: ['place-sea-west', 'sea'], galilee: ['place-chinnereth-sea', 'lake'],
  'dead-sea': ['place-salt-sea', 'lake'],
};
const modernNames = { yarmouk: '雅穆克河', zered: '撒烈谷', yarkon: '雅孔河', sorek: '梭烈谷', besor: '比梭溪' };
const otherScripture = { zered: ['民21:12', '申2:13'], sorek: ['士16:4'], besor: ['撒上30:9'] };
const natural = {};
for (const feature of hydro.features) {
  const { id, geometry, properties } = feature;
  const [placeId, kind, aliasId] = naturalNames[id] ?? [];
  const placeIds = [placeId, aliasId].filter(Boolean);
  const refs = [...new Set(placeIds.flatMap(id => places[id].refs).concat(otherScripture[id] ?? []))];
  natural[id] = { id, name: placeId ? places[placeId].name : modernNames[id], kind: kind ?? properties.kind,
    biblical: !!refs.length, refs, placeIds, aliases: aliasId ? [places[aliasId].name] : id === 'zered' ? ['撒烈溪'] : [], geometry,
    label: properties.labelPoint, sourceIds: properties.sources, confidence: properties.confidence,
    ...(properties.waterMask ? {waterMask: properties.waterMask} : {}),
    ...(id === 'dead-sea' ? { note: '約 −395 公尺的近似水位，包含鹽海南側淺盆。' } : {}),
  };
}
for (const [id, place] of Object.entries(places)) {
  if (!place.placed || !['山', '谷'].includes(place.category) || Object.values(natural).some(row => row.placeIds.includes(id))) continue;
  natural[id] = { id, name: place.name, kind: place.category === '山' ? 'mountain' : 'valley',
    biblical: true, refs: place.refs, placeIds: [id], aliases: [], label: pt(id),
    geometry: {type: 'Point', coordinates: pt(id)}, sourceIds: ['openbible'], confidence: place.confidence };
}

const segmentGeometry = topology({ boundaryParts: { type: 'FeatureCollection', features: Object.entries(byPart)
  .map(([id, {coordinates}]) => ({type: 'Feature', id, properties: {}, geometry: {type: 'LineString', coordinates}})) } });
// The canonical drawable line parts live in one collection. Shared reach IDs are resolved once.
for (const item of Object.values(byPart)) delete item.coordinates;
const levite = samples.leviteCities.map(grant => ({
  grantId: grant.id, name: grant.name, clan: grant.clan, refuge: grant.refuge,
  lon: pt(grant.placeId)?.[0] ?? null, lat: pt(grant.placeId)?.[1] ?? null,
}));
const unconquered = old.unconquered.map(({id, name, ref}) => {
  const labels = {'unconq-philistines': 'philistia', 'unconq-sidonians': 'sidon', 'unconq-lebanon': 'lebanon'};
  return { id, name, ref, ring: [], label: p(labels[id]) };
});
const rivers = Object.values(natural).filter(row => ['river', 'valley'].includes(row.kind)
    && row.geometry.type === 'MultiLineString')
  .flatMap(row => row.geometry.coordinates.map(line => ({id: row.id, name: row.name, line})));
const result = {
  version: spec.reconstruction.id, label: spec.reconstruction.label, date: spec.reconstruction.date,
  bbox: hydro.bbox, sources: {...hydro.sources, cuv: {name: '和合本'}, step: {name: 'STEP Bible / STEPBible-Data', license: 'CC BY 4.0'}},
  tribes, unconquered, places, levite, rivers, survey: old.survey, segments, parts: byPart, segmentGeometry,
  fills, natural, valleyTrials: { ...valleyTrials, kanah: kanahTrials },
  ...(candidates.cityReview ? {cityReview: candidates.cityReview} : {}),
};
normalizeGtQuotes(result);
const line = JSON.stringify(result);
mkdirSync(out('tools/out/P2B/'), {recursive: true});
writeFileSync(out('src/data/geometry-v1.json'), line + '\n');
writeExamplePlaces(places);
console.log(`${Object.keys(segments).length} segments, ${Object.keys(byPart).length} drawable parts`);
