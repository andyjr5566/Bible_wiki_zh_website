import { within } from './geometry-v1-spatial.mjs';

export const MIN_CITY_COVERAGE = 0.9;

export function measureCityCoverage(groups, places, tribeId, coordinates) {
  const eligible = new Set();
  const exceptions = new Map();
  for (const group of groups) {
    if (group.tribeId !== tribeId) continue;
    for (const {placeId, kind} of group.cities) {
      if (kind !== 'city' || !places[placeId]?.placed) continue;
      if (group.outsideTribeRef) exceptions.set(placeId, group.outsideTribeRef);
      else eligible.add(placeId);
    }
  }
  // A city independently listed as part of this territory still counts.
  const checked = [...eligible];
  const outside = checked.filter(id => !within([places[id].lon, places[id].lat], coordinates));
  return {
    checked: checked.length,
    inside: checked.length - outside.length,
    outside,
    exceptions: [...exceptions].filter(([id]) => !eligible.has(id)).map(([placeId, ref]) => ({placeId, ref})),
  };
}
