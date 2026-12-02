import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { isMain, SITE, writeJson } from './data-files.mjs';
import { OPENBIBLE_DIR } from './fetch-openbible.mjs';

function targetVerse(osis) {
  const [book, chapterText, verseText] = osis.split('.');
  const chapter = Number(chapterText);
  const verse = Number(verseText);
  return (book === 'Josh' && chapter >= 13 && chapter <= 21)
    || (book === 'Judg' && chapter === 1)
    || (book === '1Chr' && chapter === 6 && verse >= 54 && verse <= 81);
}

function coordinates(lonlat) {
  const parts = lonlat.split(',');
  const [lon, lat] = parts.map(Number);
  if (parts.length !== 2 || parts.some((part) => !/^-?\d{1,3}\.\d{6}$/.test(part))
    || Math.abs(lon) > 180 || Math.abs(lat) > 90) {
    throw new Error(`Invalid OpenBible coordinates: ${lonlat}`);
  }
  // Convert to integer millionths first so decimal ties round as intended.
  return { lon: roundCoordinate(lon), lat: roundCoordinate(lat) };
}

function roundCoordinate(value) {
  const millionths = Math.round(Math.abs(value) * 1_000_000);
  return Math.sign(value) * Math.floor((millionths + 50) / 100) / 10_000;
}

function candidatesOf(place) {
  return (place.identifications ?? []).flatMap((identification) =>
    (identification.resolutions ?? []).filter((resolution) => resolution.lonlat).map((resolution) => ({
      id: identification.id ?? null,
      name: identification.description.replace(/<\/?(?:ancient|modern)\b[^>]*>/g, ''),
      ...coordinates(resolution.lonlat),
      score: identification.score?.time_total ?? null,
      kind: resolution.lonlat_type,
      type: resolution.type,
      ...(resolution.geojson_roles?.representative_point?.geometry_credit
        ? { geometryCredit: resolution.geojson_roles.representative_point.geometry_credit }
        : {}),
    })),
  ).sort((a, b) => (b.score ?? -Infinity) - (a.score ?? -Infinity));
}

export function buildCandidates(input = resolve(OPENBIBLE_DIR, 'ancient.jsonl')) {
  const places = [];
  for (const line of readFileSync(input, 'utf8').split(/\r?\n/)) {
    if (!line.trim()) continue;
    const place = JSON.parse(line);
    const verses = [...new Set((place.verses ?? []).map(({ osis }) => osis).filter(targetVerse))];
    if (!verses.length) continue;
    places.push({
      id: place.id,
      name: place.friendly_id,
      verses,
      candidates: candidatesOf(place),
    });
  }
  if (!places.length) throw new Error('No OpenBible places matched the requested chapters');
  return places;
}

export function writeCandidates(input, output = resolve(SITE, 'src/data/ob-candidates.json')) {
  const places = buildCandidates(input);
  const count = places.reduce((total, place) => total + place.candidates.length, 0);
  console.log(`ob-candidates.json: ${places.length} 個古地名、${count} 筆候選、${writeJson(output, places)} bytes`);
}

if (isMain(import.meta.url)) writeCandidates(process.argv[2], process.argv[3]);
