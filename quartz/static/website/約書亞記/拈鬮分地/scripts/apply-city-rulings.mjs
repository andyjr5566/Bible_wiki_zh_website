import { readFileSync, writeFileSync } from 'node:fs';
import { distance as greatCircleDistance } from '@turf/turf';
import { isMain } from './data-files.mjs';
import { distance, land, onLand, snap, within } from './geometry-v1-spatial.mjs';

const evidence = new URL('../evidence/位置候選.json', import.meta.url);
const maxNudgeM = 1000;

// Project onto each shoreline, then step a fraction of a metre into the land mask.
export function nearestDryPoint(point) {
  if (onLand(point)) return null;
  const candidates = land.flatMap(rings => rings.map(ring => snap(point, ring)))
    .filter(candidate => candidate.distance < maxNudgeM * 1.03)
    .sort((a, b) => a.distance - b.distance);
  for (const shore of candidates) {
    const bearing = Math.atan2((shore.point[1] - point[1]) * 111320, (shore.point[0] - point[0]) * 94400);
    for (const angle of [0, Math.PI / 4, -Math.PI / 4, Math.PI / 2, -Math.PI / 2]) {
      const nudged = [+(shore.point[0] + 0.35 * Math.cos(bearing + angle) / 94400).toFixed(7),
        +(shore.point[1] + 0.35 * Math.sin(bearing + angle) / 111320).toFixed(7)];
      const shift = greatCircleDistance(point, nudged, {units: 'meters'});
      if (shift <= maxNudgeM && within(nudged, land)) {
        return {coordinate: nudged, nudged: true, nudgedFrom: point, nudgeDistanceM: +shift.toFixed(2)};
      }
    }
  }
  return null;
}

const sitePairs = [
  ['place-ataroth-archites', 'place-ataroth-addar'],
  ['place-ir-shemesh', 'place-beth-shemesh-aaron'],
  ['place-chesulloth', 'place-chisloth-tabor'],
  ['place-city-of-salt', 'place-secacah'],
  ['place-baalah-negeb', 'place-balah'],
];

export function groupIdenticalSites(places, rows) {
  for (const ids of sitePairs) {
    const [a, b] = ids.map(id => places[id]);
    if (!a?.placed || !b?.placed) continue;
    const aPoint = [a.lon, a.lat], bPoint = [b.lon, b.lat];
    const sharedCandidate = a.adopted?.some(id => b.adopted?.includes(id));
    if (distance(aPoint, bPoint) > (sharedCandidate ? 1 : 0)) continue;
    // Two exports of the same point can differ in the final decimal.
    const point = aPoint;
    for (const [index, place] of [a, b].entries()) {
      place.lon = point[0];
      place.lat = point[1];
      place.sameSiteAs = [ids[1 - index]];
      const quotes = [...(rows.get(ids[index])?.commentary ?? []), ...(rows.get(ids[1 - index])?.commentary ?? [])];
      place.sameSiteEvidence = [...new Map(quotes.map(quote => [quote.file + ':' + quote.line, quote])).values()]
        .filter(quote => /同一|相同|可能是|昆蘭|identified with/.test(quote.clause ?? quote.quote))
        .map(({source, author, file, line, ref, quote}) => ({source, author, file, line, ref, quote}));
    }
  }
}

function chooseCoast(row, candidateId, reason, fallbackId) {
  const candidate = row.candidates.find(item => item.id === candidateId);
  if (!candidate || candidate.type !== 'settlement') throw Error(`Missing documented coastal site: ${row.id}`);
  const water = !onLand(candidate.coordinate);
  const adjustment = water ? nearestDryPoint(candidate.coordinate) : {coordinate: candidate.coordinate};
  if (!adjustment && fallbackId) {
    return chooseCoast(row, fallbackId, '原候選距可用陸岸超過一公里，採陸上的 Ez Zarat。');
  }
  if (!adjustment) return null;
  return {
    status: 'adopted', rule: 11, mode: '點', adopted: [candidateId], labels: [candidate.site], confidence: '低',
    reason, ...adjustment,
  };
}

export function applyCityRulings(data) {
  const fresh = data.places.filter(row => row.batch === 'P2B3');
  const rechecks = data.cityRechecks;
  if (!fresh.length || !rechecks?.length) throw Error('Missing B3 city review');
  for (const row of [...fresh, ...rechecks]) {
    row.reviewStatus = row.proposal.coordinate ? 'adopted' : 'roster';
    row.ruling = {status: row.reviewStatus, rule: row.priorDecision ? 9 : 8};
  }
  const byId = new Map([...fresh, ...rechecks].map(row => [row.id, row]));
  const kedesh = byId.get('place-kedesh-judah');
  kedesh.ruling = {status: 'adopted', rule: 10, confidence: '低',
    note: 'CT 將基低斯與加低斯相聯。本圖取 Ain el Qudeirat 和 Ein Qedeis 同一帶的位置，兩處辨認分列。'};
  const mahanaim = byId.get('place-mahanaim');
  if (mahanaim.proposal.adopted.length !== 1 || mahanaim.proposal.labels[0] !== 'Tell edh Dhahab el Gharbi') {
    throw Error('Mahanaim must use the north-bank candidate');
  }
  const coastal = [
    ['place-dor', 'm13789b', 'Tel Dor 的代表點落在大海遮罩，標記移至鄰近陸岸。'],
    ['place-zereth-shahar', 'me57a9a', 'Callirrhoe 位在鹽海東岸一帶，標記移至鄰近陸岸。Ez Zarat 為另一說。', 'mf06c0c'],
    ['place-city-of-salt', 'm9c3ada', '鹽海南側的候選遠離陸岸。依《啟導本》與《約書亞記綜合解讀》採陸上的昆蘭說，昆蘭也是西迦迦的一種辨認。'],
  ];
  for (const [id, candidate, reason, fallback] of coastal) {
    const row = byId.get(id);
    const ruling = chooseCoast(row, candidate, reason, fallback);
    if (ruling) {
      row.ruling = ruling;
      row.reviewStatus = ruling.status;
    }
  }
  const salt = byId.get('place-city-of-salt');
  const file = 'raw_data/ccbiblestudy_GT_joshua_15.txt';
  const source = readFileSync(new URL('../../../../../' + file, import.meta.url), 'utf8').split(/\r?\n/);
  for (const [line, author, phrase] of [
    [794, '《啟導本聖經約書亞記註釋》', '“鹽城”有的聖經學者認為'],
    [807, '約書亞記綜合解讀', '「鹽城」（62節）可能就是'],
  ]) {
    const quote = source[line - 1];
    if (!quote?.includes(phrase)) throw Error('Salt City source line changed');
    if (!salt.commentary.some(row => row.file === file && row.line === line)) {
      salt.commentary.push({ref: '書15:62', source: 'GT', author, file, line, quote});
    }
  }
  const reviewed = [...fresh, ...rechecks];
  const proposedAdopted = reviewed.filter(row => row.proposal.coordinate).length;
  data.cityReview = {...data.cityReview, ruling: 'P2B4', status: '已裁決', proposedAdopted,
    rechecksAdopted: rechecks.filter(row => row.reviewStatus === 'adopted').length,
    adopted: reviewed.filter(row => row.reviewStatus === 'adopted').length,
    roster: reviewed.filter(row => row.reviewStatus === 'roster').length};
  return data;
}

if (isMain(import.meta.url)) {
  const data = applyCityRulings(JSON.parse(readFileSync(evidence, 'utf8').replace(/^\uFEFF/, '')));
  writeFileSync(evidence, JSON.stringify(data, null, 2) + '\n', 'utf8');
  console.log(data.cityReview);
}
