import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { isMain } from './data-files.mjs';

const examplesFile = new URL('../src/data/examples.json', import.meta.url);
const geometryFile = new URL('../src/data/geometry-v1.json', import.meta.url);

export function syncExamplePlaces(data, places) {
  const coordinate = id => {
    const place = places[id];
    return place?.placed ? [place.lon, place.lat] : null;
  };

  return {
    ...data,
    places: Object.fromEntries(Object.entries(data.places).map(([id, place]) => {
      const point = coordinate(id);
      return [id, {...place, coordinate: point, lon: point?.[0] ?? null, lat: point?.[1] ?? null}];
    })),
    simeon: {...data.simeon, groups: data.simeon.groups.map(group => ({
      ...group, points: group.points.map(point => ({...point, coordinate: coordinate(point.placeId)})),
    }))},
    debir: {...data.debir, position: {...data.debir.position, coordinate: coordinate(data.debir.placeId)}},
  };
}

export function writeExamplePlaces(places) {
  const before = readFileSync(examplesFile, 'utf8');
  const after = JSON.stringify(syncExamplePlaces(JSON.parse(before), places), null, 2) + '\n';
  if (after !== before) writeFileSync(examplesFile, after, 'utf8');
}

if (isMain(import.meta.url)) {
  const geometry = existsSync(geometryFile) ? JSON.parse(readFileSync(geometryFile, 'utf8')) : null;
  writeExamplePlaces(geometry?.places ?? {});
}
