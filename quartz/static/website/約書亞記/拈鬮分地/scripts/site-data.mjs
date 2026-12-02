import { simplify, lineString } from '@turf/turf';
import { read, metric, onLand } from './geometry-v1-spatial.mjs';

const fields = (row, keys) => Object.fromEntries(keys.split(' ').filter(key => Object.hasOwn(row, key)).map(key => [key, row[key]]));
const map = (rows, project) => Object.fromEntries(Object.entries(rows).map(([id, row]) => [id, project(row, id)]));
const round = point => point.map(axis => +axis.toFixed(4));
const safePoint = point => point && (onLand(point) && !onLand(round(point)) ? point : round(point));
const closeEnough = (a, b) => a[0] === b[0] && a[1] === b[1];
const toleranceM = 40;

export function compactLine(path) {
  if (path.length === 2) {
    const rounded = path.map(round);
    return closeEnough(...rounded) && !closeEnough(...path) ? path : rounded;
  }
  if (path.length < 2) return path.map(round);
  const projected = path.map(metric);
  const line = simplify(lineString(projected), {tolerance: toleranceM, highQuality: true}).geometry.coordinates;
  const rounded = line.map(([x,y]) => round([x / 94400, y / 111320]))
    .filter((point, i, all) => !i || !closeEnough(point, all[i - 1]));
  // A sub-grid arc still owns two distinct junctions.
  return rounded.length < 2 ? path : rounded;
}

function projectPlace(row) {
  const { lon, lat } = row;
  const point = lon !== null && lat !== null ? safePoint([lon, lat]) : [null, null];
  return {
    ...fields(row, 'name category refs aliases placed mode confidence reason spanKm note sameSiteAs sameSiteEvidence labelOnly nudged nudgedFrom nudgeDistanceM placementStatus placementRuling'),
    lon: point[0], lat: point[1],
    ...(row.alternatives?.length ? {alternatives: row.alternatives.slice(0, 4).map(alt => ({
      ...fields(alt, 'id label'), coordinate: round(alt.coordinate),
    }))} : {}),
  };
}

function projectNatural(row, id) {
  const { geometry } = row;
  // The water masks and Jordan clipping paths are snapped to fill boundaries.
  const coordinates = row.waterMask || id === 'jordan' ? geometry.coordinates
    : geometry.type === 'MultiLineString' ? geometry.coordinates.map(compactLine)
      : geometry.type === 'LineString' ? compactLine(geometry.coordinates) : round(geometry.coordinates);
  return {...fields(row, 'id name kind biblical refs placeIds aliases waterMask confidence note'), label: round(row.label),
    geometry: {type: geometry.type, coordinates}};
}

export function compactGeometry(data) {
  const {segmentGeometry} = data;
  return {
    ...fields(data, 'version label date bbox cityReview'),
    tribes: map(data.tribes, row => ({
      ...fields(row, 'name kind placeIds contextPlaceIds cityIds segmentIds'),
      label: safePoint(row.label), points: row.points.map(safePoint),
      ...(row.halo ? {halo: {...fields(row.halo, 'radiusM mask'), centers: row.halo.centers.map(safePoint)}} : {}),
    })),
    fills: map(data.fills, row => ({
      ...fields(row, 'coordinates reason'),
      bridges: row.bridges.map(bridge => ({
        ...fields(bridge, 'bridged fadeM'), coordinates: bridge.coordinates.map(round),
      })),
    })),
    unconquered: data.unconquered.map(row => ({...fields(row, 'id name ref ring'), label: safePoint(row.label)})),
    places: map(data.places, projectPlace),
    levite: data.levite.map(row => ({
      ...fields(row, 'grantId name clan refuge'),
      ...((row.lon === null || row.lat === null) ? {lon: null, lat: null}
        : (() => {const [lon, lat] = safePoint([row.lon, row.lat]); return {lon, lat};})()),
    })),
    survey: data.survey,
    parts: map(data.parts, row => fields(row, 'drawing hydroId ownerSides')),
    segmentGeometry: {...segmentGeometry, arcs: segmentGeometry.arcs.map(compactLine)},
    natural: map(data.natural, projectNatural),
  };
}

function compactExamples(data) {
  return {
    ...fields(data, 'version'),
    sources: data.sources.map(row => fields(row, 'name attribution')),
    places: map(data.places, row => {
      const [lon, lat] = row.lon === null ? [null, null] : safePoint([row.lon, row.lat]);
      return {...fields(row, 'name ref confidence'), lon, lat};
    }),
    kanah: {
      ...fields(data.kanah, 'id placeId'),
      segments: data.kanah.segments.map(row => fields(row, 'id from to drawing courseConfidence')),
      river: {...fields(data.kanah.river, 'method'), reaches: data.kanah.river.reaches.map(row => ({
        ...fields(row, 'id drawing'), line: compactLine(row.line),
      }))},
    },
    simeon: {...fields(data.simeon, 'id owner within villageExtent'), groups: data.simeon.groups.map(row => ({
      ...fields(row, 'id ref statedTotal'), points: row.points.map(point => ({placeId: point.placeId, coordinate: safePoint(point.coordinate)})),
    }))},
    debir: {
      ...fields(data.debir, 'id placeId alternativeIds sourceUrl'),
      position: {...data.debir.position, coordinate: safePoint(data.debir.position.coordinate)},
      candidates: data.debir.candidates.map(row => ({...fields(row, 'id name'), coordinate: round(row.coordinate)})),
    },
  };
}

export function compactSiteData() {
  return {
    'geometry-v1.json': compactGeometry(read('src/data/geometry-v1.json')),
    'examples.json': compactExamples(read('src/data/examples.json')),
    'content.json': map(read('src/data/content.json'), card => ({
      id: card.id, paragraphs: card.paragraphs.map(row => ({
        parts: row.parts.map(value => fields(value, 'text source ref subsource quote translation url')),
      })),
    })),
    'places.yaml?raw': {places: read('spec/places.yaml').places.map(row =>
      fields(row, 'id name aliases refs allRefs category entry note'))},
    'cities.yaml?raw': {groups: read('spec/lists/cities.yaml').groups.map(group => ({
      ...fields(group, 'id name tribeId ref countRef statedCountText statedCountValue countOnly outsideTribeRef aggregatePlaceId'),
      cities: group.cities.map(row => fields(row, 'tribeId group order placeId ref kind')),
    }))},
    'events.yaml?raw': read('spec/lists/events.yaml'),
    'scene-places.yaml?raw': read('spec/lists/scene-places.yaml'),
  };
}
