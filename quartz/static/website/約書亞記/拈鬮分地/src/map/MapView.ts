import reliefUrl from '../../public/relief/relief-light.webp?inline';
import reliefDarkUrl from '../../public/relief/relief-dark.webp?inline';
import { feature as topoFeature } from 'topojson-client';
import { el, svgEl } from '../ui/dom';
import {
  GEOM,
  HYDRO,
  LOT_TRIBE_ORDER,
  NATURAL_BY_PLACE_ID,
  NATURAL_HIGHLIGHT_BY_PLACE_ID,
  RELIEF_META,
  SAMPLES,
  TAKEN_RECORDS,
  TRIBE_STYLES,
  getPlaceCertainty,
  getPlaceCoord,
  getPlaceName,
  getSameSiteIds,
  getCanonicalSiteKey,
  getTribeCityGroups,
  isRegionLabelPlace,
  type GeoNatural,
  type TakenRecord,
} from '../ui/data';
import { legendRows, legendText } from './legend';
import { LOT_CAMERA } from '../story/scenes';
import { store, type AppState } from '../ui/store';
import { bboxToViewBox, clampViewBox, pointsToPath, project, type ViewBoxRect } from './projection';
import {
  createAltCandidateMarker,
  createCityMarker,
  createLeviteMarker,
  createMountainMarker,
  createRefugeMarker,
  createShilohTentMarker,
  createSurveyorMarker,
  createTakenMarker,
  surveyorDimensions,
  type MarkerOptions,
} from './symbols';
import {
  boxesOverlap,
  layoutLabels,
  segmentIntersectsBox,
  type BankZone,
  type LabelCandidate,
  type LabelLayoutBounds,
  type ScreenBox,
  type Seg2D,
  type WaterPolySvg,
} from './labels';

export interface StoryRenderState {
  scene: number;
  progress: number;
  camera: readonly [number, number, number, number];
  mentionedPlaceIds?: readonly string[];
  requiredPlaceIds?: readonly string[];
}

export interface MapViewCallbacks {
  onSelectPlace?: (placeId: string, name: string) => void;
  onSelectTribe?: (tribeId: string, name: string) => void;
  onSelectSegment?: (segmentId: string, name: string) => void;
  onClearSelection?: () => void;
  onOpenVersion?: () => void;
  onStoryPlaceSummary?: (info: {
    scene: number;
    labelledPlaceIds: ReadonlySet<string>;
    requiredPlaceIds: readonly string[];
  }) => void;
}

interface SettlementDot {
  px: number;
  py: number;
  fill: string;
  opacity: string;
  placeId: string;
}

const DEFAULT_WORKBENCH_BBOX: readonly [number, number, number, number] = [30.72, 33.65, 34.02, 36.52];

const STAGE_BBOX: Record<AppState['stepperStage'], readonly [number, number, number, number]> = {
  east: [31.18, 34.62, 33.58, 36.64],
  gilgal: [30.72, 33.7, 32.92, 35.9],
  shiloh: [30.72, 33.65, 34.02, 36.52],
  timnath: [31.68, 34.58, 32.45, 35.62],
  refuge: [31.08, 34.05, 33.62, 36.35],
  levite: [30.88, 33.85, 33.72, 36.35],
};

interface BoundaryPartFeature {
  id: string;
  drawing: 'solid' | 'dashed';
  hydroId: string | null;
  coords: [number, number][];
}

const BOUNDARY_FC = topoFeature(
  GEOM.segmentGeometry,
  GEOM.segmentGeometry.objects.boundaryParts,
);

const PARTS_BY_TRIBE = new Map<string, BoundaryPartFeature[]>();
for (const feat of BOUNDARY_FC.features) {
  const id = String(feat.id ?? '');
  const partMeta = GEOM.parts[id];
  if (!partMeta || !feat.geometry || feat.geometry.type !== 'LineString') continue;
  const coords = feat.geometry.coordinates as [number, number][];
  const item: BoundaryPartFeature = {
    id,
    drawing: partMeta.drawing,
    hydroId: partMeta.hydroId,
    coords,
  };
  for (const ownerId of Object.keys(partMeta.ownerSides ?? {})) {
    const arr = PARTS_BY_TRIBE.get(ownerId) ?? [];
    arr.push(item);
    PARTS_BY_TRIBE.set(ownerId, arr);
  }
}

const MAJOR_NATURAL_IDS = new Set([
  'jordan',
  'mediterranean',
  'galilee',
  'dead-sea',
  'arnon',
  'jabbok',
  'arish',
  'place-mount-hermon',
  'place-mount-carmel',
  'place-mount-tabor',
]);

const REGIONAL_NATURAL_IDS = new Set([
  ...MAJOR_NATURAL_IDS,
  'kanah',
  'kishon',
  'zered',
  'sorek',
  'besor',
  'place-mount-baalah',
  'place-mount-heres',
  'place-rephaim-valley',
]);

const PRIORITY_PLACE_IDS = new Set([
  'place-shiloh',
  'place-gilgal',
  'place-hebron',
  'place-jerusalem',
  'place-shechem',
  'place-bethel',
  'place-gezer',
  'place-debir',
  'place-beersheba',
  'place-heshbon',
  'place-aroer-arnon',
  'place-gaza',
  'place-ekron',
  'place-ashdod',
  'place-beth-shean',
  'place-megiddo',
  'place-timnath-serah',
]);

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function naturalGeometryToPaths(nat: GeoNatural): [number, number][][] {
  const g = nat.geometry;
  if (!g) return [];
  if (g.type === 'LineString') return [g.coordinates as [number, number][]];
  if (g.type === 'MultiLineString') return g.coordinates as [number, number][][];
  return [];
}

function ringListToPath(rings: readonly [number, number][][]): string {
  return rings.map((r) => pointsToPath(r, true)).join(' ');
}

function multiPolygonToPath(polys: readonly [number, number][][][]): string {
  return polys.map((poly) => ringListToPath(poly)).join(' ');
}

const EAST_BANK_TRIBES = new Set(['allot-reuben', 'allot-gad', 'allot-manasseh-east']);

function splitLakeEastWest(ring: [number, number][]): { west: [number, number][]; east: [number, number][] } {
  let top = 0;
  let bot = 0;
  for (let i = 0; i < ring.length; i++) {
    if (ring[i][1] > ring[top][1]) top = i;
    if (ring[i][1] < ring[bot][1]) bot = i;
  }
  const sliceA = top < bot ? ring.slice(top, bot + 1) : [...ring.slice(top), ...ring.slice(0, bot + 1)];
  const sliceB = bot < top ? ring.slice(bot, top + 1) : [...ring.slice(bot), ...ring.slice(0, top + 1)];
  const avgA = sliceA.reduce((s, p) => s + p[0], 0) / Math.max(1, sliceA.length);
  const avgB = sliceB.reduce((s, p) => s + p[0], 0) / Math.max(1, sliceB.length);
  if (avgA <= avgB) {
    return { west: sliceA, east: [...sliceB].reverse() };
  }
  return { west: [...sliceB].reverse(), east: sliceA };
}

function formatMergedSiteName(placeIds: readonly string[]): string {
  const names: string[] = [];
  for (const pid of placeIds) {
    const n = getPlaceName(pid);
    if (n && !names.includes(n)) names.push(n);
  }
  return names.join('／');
}

function buildBankClipRings(): { eastRing: [number, number][]; westRing: [number, number][] } | null {
  const jordanF = HYDRO.features.find((f) => f.id === 'jordan');
  const galF = HYDRO.features.find((f) => f.id === 'galilee');
  const dsF = HYDRO.features.find((f) => f.id === 'dead-sea');
  if (!jordanF || !galF || !dsF) return null;

  const jLines = jordanF.geometry.type === 'LineString'
    ? [jordanF.geometry.coordinates as [number, number][]]
    : (jordanF.geometry.coordinates as [number, number][][]);
  if (jLines.length < 3 || !jLines[0]?.length || !jLines[1]?.length || !jLines[2]?.length) return null;

  const seg0 = jLines[0];
  const seg1 = jLines[1];
  const seg2 = jLines[2];

  const galSplit = splitLakeEastWest(galF.geometry.coordinates as [number, number][]);
  const dsSplit = splitLakeEastWest(dsF.geometry.coordinates as [number, number][]);
  if (!galSplit.west.length || !galSplit.east.length || !dsSplit.west.length || !dsSplit.east.length) return null;

  const [minLon, minLat, maxLon, maxLat] = RELIEF_META.image_bbox;
  // 北段沿約但河上游河谷微微斜向北伸（避免人工正南北直線邊界），南段順亞拉巴谷斜入地圖下緣
  const northStart: [number, number] = [35.78, maxLat];
  const northBridge: [number, number][] = [northStart, [35.72, 34.10], [35.64, 33.42]];
  const southEndWest: [number, number] = [35.30, minLat];
  const southEndEast: [number, number] = [35.38, minLat];
  const southBridgeWest: [number, number][] = [[35.39, 30.60], southEndWest];
  const southBridgeEast: [number, number][] = [[35.46, 30.60], southEndEast];

  const eastAxis: [number, number][] = [...northBridge, ...seg0, ...galSplit.east, ...seg1, ...seg2, ...dsSplit.east, ...southBridgeEast];
  const westAxis: [number, number][] = [...northBridge, ...seg0, ...galSplit.west, ...seg1, ...seg2, ...dsSplit.west, ...southBridgeWest];

  return {
    eastRing: [...eastAxis, [maxLon, minLat], [maxLon, maxLat]],
    westRing: [...westAxis, [minLon, minLat], [minLon, maxLat]],
  };
}

function pickLakeCenterPoint(waterMask: [number, number][], vb: ViewBoxRect, scale: number): [number, number] | null {
  const padX = 16 / Math.max(0.1, scale);
  const padY = 24 / Math.max(0.1, scale);
  const pts = waterMask
    .map(([lo, la]) => project(lo, la))
    .filter(([x, y]) => x >= vb.x + padX && x <= vb.x + vb.w - padX && y >= vb.y + padY && y <= vb.y + vb.h - padY);
  if (pts.length < 4) return null;

  let minY = Infinity;
  let maxY = -Infinity;
  for (const [, y] of pts) {
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  if ((maxY - minY) * scale < 28) return null;

  const targetY = (minY + maxY) / 2;
  const bandHalf = Math.max(14, (maxY - minY) * 0.16);
  const bandPts = pts.filter(([, y]) => Math.abs(y - targetY) <= bandHalf);
  const sample = bandPts.length >= 2 ? bandPts : pts;

  let minX = Infinity;
  let maxX = -Infinity;
  for (const [x] of sample) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
  }
  return [(minX + maxX) / 2, targetY];
}

function pickSeaLabelPoint(waterMask: [number, number][], vb: ViewBoxRect, scale: number): [number, number] | null {
  const seaWestLon = Math.min(...waterMask.map((p) => p[0]));
  const [seaMinX] = project(seaWestLon, waterMask[0][1]);
  const coastPts = waterMask
    .filter(([lo]) => lo > seaWestLon + 0.05)
    .map(([lo, la]) => project(lo, la));

  const visMinY = vb.y + 42 / Math.max(0.1, scale);
  const visMaxY = vb.y + vb.h - 42 / Math.max(0.1, scale);
  const visCoast = coastPts.filter(([, y]) => y >= visMinY && y <= visMaxY);
  if (!visCoast.length) return null;

  const targetY = (Math.max(visMinY, vb.y + vb.h * 0.35) + Math.min(visMaxY, vb.y + vb.h * 0.65)) / 2;
  const band = visCoast.filter(([, y]) => Math.abs(y - targetY) <= 120 / Math.max(0.1, scale));
  const ref = band.length ? band : visCoast;
  const coastX = ref.reduce((s, [x]) => s + x, 0) / ref.length;
  const leftWaterX = Math.max(vb.x, seaMinX);
  const openWidthPx = (coastX - leftWaterX) * scale;
  if (openWidthPx < 82) return null;
  return [(leftWaterX + coastX) / 2, targetY];
}

const WATER_POLYS_SVG: WaterPolySvg[] = ['mediterranean', 'galilee', 'dead-sea']
  .map((id): WaterPolySvg | null => {
    const mask = GEOM.natural[id]?.waterMask;
    if (!mask?.length) return null;
    const pts = mask.map(([lo, la]) => project(lo, la) as readonly [number, number]);
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const [x, y] of pts) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    return { id, pts, minX, maxX, minY, maxY };
  })
  .filter((x): x is WaterPolySvg => x !== null);

const BANK_CLIP_RINGS_CACHE = buildBankClipRings();
const WEST_BANK_POLY_SVG: [number, number][] = (BANK_CLIP_RINGS_CACHE?.westRing ?? []).map(([lo, la]) => project(lo, la));
const EAST_BANK_POLY_SVG: [number, number][] = (BANK_CLIP_RINGS_CACHE?.eastRing ?? []).map(([lo, la]) => project(lo, la));

function pointInRingSvg(x: number, y: number, ring: ReadonlyArray<readonly [number, number]>): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

function pointInMultiPolySvg(x: number, y: number, mp: [number, number][][][]): boolean {
  for (const poly of mp) {
    if (poly.length && pointInRingSvg(x, y, poly[0])) {
      let inHole = false;
      for (let h = 1; h < poly.length; h++) {
        if (pointInRingSvg(x, y, poly[h])) {
          inHole = true;
          break;
        }
      }
      if (!inHole) return true;
    }
  }
  return false;
}

const UNALLOTTED_7_IDS = [
  'allot-benjamin',
  'allot-simeon',
  'allot-zebulun',
  'allot-issachar',
  'allot-asher',
  'allot-naphtali',
  'allot-dan',
] as const;

const UNALLOTTED_7_HALO_SVG: [number, number][][][][] = UNALLOTTED_7_IDS
  .map((tid) => GEOM.tribes[tid]?.halo?.mask)
  .filter((m): m is [number, number][][][] => Boolean(m?.length))
  .map((mp) => mp.map((poly) => poly.map((ring) => ring.map(([lo, la]) => project(lo, la)))));

const UPPER_GALILEE_FREE_RING_SVG: [number, number][] = [
  project(35.15, 33.15),
  project(35.60, 33.15),
  project(35.62, 33.48),
  project(35.15, 33.48),
];

function isPointWaterSvg(px: number, py: number): boolean {
  for (const w of WATER_POLYS_SVG) {
    if (px >= w.minX && px <= w.maxX && py >= w.minY && py <= w.maxY && pointInRingSvg(px, py, w.pts)) {
      return true;
    }
  }
  return false;
}

function isDryWestBankSvg(px: number, py: number): boolean {
  if (WEST_BANK_POLY_SVG.length && !pointInRingSvg(px, py, WEST_BANK_POLY_SVG)) return false;
  if (EAST_BANK_POLY_SVG.length && pointInRingSvg(px, py, EAST_BANK_POLY_SVG)) return false;
  if (isPointWaterSvg(px, py)) return false;
  // 確保護照周緣 ~5 SVG 單位也不跨入河東或水域
  for (const [ox, oy] of [[5, 0], [-5, 0], [0, 5], [0, -5]] as const) {
    const cx = px + ox;
    const cy = py + oy;
    if (EAST_BANK_POLY_SVG.length && pointInRingSvg(cx, cy, EAST_BANK_POLY_SVG)) return false;
    if (isPointWaterSvg(cx, cy)) return false;
  }
  return true;
}

const NORTH_OF_JORDAN_MAX_Y_SVG = project(35.60, 33.35)[1];

function classifyBankZoneSvg(px: number, py: number): BankZone {
  if (isPointWaterSvg(px, py)) return 'water';
  if (py < NORTH_OF_JORDAN_MAX_Y_SVG) return 'outside';
  const inEast = EAST_BANK_POLY_SVG.length > 0 && pointInRingSvg(px, py, EAST_BANK_POLY_SVG);
  const inWest = WEST_BANK_POLY_SVG.length > 0 && pointInRingSvg(px, py, WEST_BANK_POLY_SVG);
  if (inEast && !inWest) return 'east';
  if (inWest && !inEast) return 'west';
  if (inEast) return 'east';
  if (inWest) return 'west';
  return 'outside';
}

function isSurveyorSpreadAllowedSvg(px: number, py: number): boolean {
  if (!isDryWestBankSvg(px, py)) return false;
  if (['allot-judah','allot-ephraim','allot-manasseh-west'].some(id => {
    const mp = TERRITORY_POLYS_SVG.get(id);
    return mp && pointInMultiPolySvg(px, py, mp);
  })) return false;
  for (const mp of UNALLOTTED_7_HALO_SVG) {
    if (pointInMultiPolySvg(px, py, mp)) return true;
  }
  return pointInRingSvg(px, py, UPPER_GALILEE_FREE_RING_SVG);
}

function clampToDryWestBankSvg(px: number, py: number): [number, number] {
  if (isDryWestBankSvg(px, py)) return [px, py];
  // 優先往西／微調避開河東或水域
  for (let step = 8; step <= 180; step += 8) {
    for (const [dx, dy] of [[-1, 0], [-0.9, 0.4], [-0.9, -0.4], [0, -1], [0, 1], [1, 0]] as const) {
      const cx = px + dx * step;
      const cy = py + dy * step;
      if (isDryWestBankSvg(cx, cy)) return [cx, cy];
    }
  }
  return [px, py];
}

const TERRITORY_POLYS_SVG = new Map<string, [number, number][][][]>();
for (const [tid, t] of Object.entries(GEOM.tribes)) {
  const rawMp = t.kind === 'polygon' ? GEOM.fills[tid]?.coordinates : t.halo?.mask;
  if (!rawMp?.length) continue;
  TERRITORY_POLYS_SVG.set(
    tid,
    rawMp.map((poly) => poly.map((ring) => ring.map(([lo, la]) => project(lo, la)))),
  );
}

function isOnOwnBankSvg(tid: string, px: number, py: number): boolean {
  const expectEast = EAST_BANK_TRIBES.has(tid);
  if (expectEast) {
    if (WEST_BANK_POLY_SVG.length && pointInRingSvg(px, py, WEST_BANK_POLY_SVG)) return false;
    if (EAST_BANK_POLY_SVG.length && !pointInRingSvg(px, py, EAST_BANK_POLY_SVG)) return false;
  } else {
    if (EAST_BANK_POLY_SVG.length && pointInRingSvg(px, py, EAST_BANK_POLY_SVG)) return false;
    if (WEST_BANK_POLY_SVG.length && !pointInRingSvg(px, py, WEST_BANK_POLY_SVG)) return false;
  }
  return true;
}

function isInsideTribeTerritorySvg(tid: string, px: number, py: number): boolean {
  if (isPointWaterSvg(px, py)) return false;
  if (!isOnOwnBankSvg(tid, px, py)) return false;
  const mp = TERRITORY_POLYS_SVG.get(tid);
  if (mp && pointInMultiPolySvg(px, py, mp)) return true;
  if (tid === 'allot-simeon') {
    const judahMp = TERRITORY_POLYS_SVG.get('allot-judah');
    if (judahMp && pointInMultiPolySvg(px, py, judahMp)) return true;
  }
  return false;
}

const TERRITORY_ANCHORS_SVG = new Map<string, Array<[number, number]>>();

const PREFERRED_CALLOUT_ANGLES: Record<string, readonly number[]> = {
  'allot-asher': [180, -165, 165, -150, 150, -135, 135, -90, 90],
  'allot-dan': [180, -165, 165, -150, 150, -135, 135, -90, 90],
  'allot-zebulun': [180, -150, 150, -120, -90, 120, 90, -165, 165],
  'allot-issachar': [-165, 180, 165, -135, 135, -110, 110, -90, 90],
  'allot-naphtali': [-90, -115, -65, -145, 180, 155, -35, 130],
  'allot-benjamin': [-165, 180, 165, -90, 90, -135, 135],
};

function isTribeCalloutBoxAllowedSvg(tid: string, minX: number, minY: number, maxX: number, maxY: number): boolean {
  return [minX, (minX + maxX) * 0.5, maxX].every((x) =>
    [minY, (minY + maxY) * 0.5, maxY].every((y) => !isPointWaterSvg(x, y) && isOnOwnBankSvg(tid, x, y)),
  );
}
for (const [tid, t] of Object.entries(GEOM.tribes)) {
  const mp = TERRITORY_POLYS_SVG.get(tid);
  if (!mp?.length) continue;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const poly of mp) {
    for (const ring of poly) {
      for (const [x, y] of ring) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  const primary = t.label ? project(t.label[0], t.label[1]) : [(minX + maxX) * 0.5, (minY + maxY) * 0.5];
  const cands: Array<{ pt: [number, number]; score: number }> = [];
  const steps = ['allot-asher', 'allot-issachar', 'allot-zebulun', 'allot-naphtali'].includes(tid) ? 28 : 20;
  for (let ix = 1; ix < steps; ix++) {
    const x = minX + ((maxX - minX) * ix) / steps;
    for (let iy = 1; iy < steps; iy++) {
      const y = minY + ((maxY - minY) * iy) / steps;
      if (!isInsideTribeTerritorySvg(tid, x, y)) continue;
      let clearance = 0;
      for (const d of [10, 22, 38]) {
        for (const [ox, oy] of [[d, 0], [-d, 0], [0, d], [0, -d]] as const) {
          if (isInsideTribeTerritorySvg(tid, x + ox, y + oy)) clearance++;
        }
      }
      const distP = Math.hypot(x - primary[0], y - primary[1]);
      let bias = 0;
      if (tid === 'allot-asher') {
        const asherEastLimit = project(35.33, 33.0)[0];
        if (x > asherEastLimit) bias -= (x - asherEastLimit) * 3.0;
      }
      cands.push({ pt: [x, y], score: clearance * 40 - distP * 0.2 + bias });
    }
  }
  cands.sort((a, b) => b.score - a.score);
  const out: Array<[number, number]> = [];
  if (isInsideTribeTerritorySvg(tid, primary[0], primary[1])) {
    out.push([primary[0], primary[1]]);
  }
  const maxAnchors = ['allot-asher', 'allot-issachar', 'allot-zebulun', 'allot-naphtali'].includes(tid) ? 120 : 68;
  for (const c of cands) {
    if (!out.some((q) => Math.hypot(q[0] - c.pt[0], q[1] - c.pt[1]) < 14)) {
      out.push(c.pt);
      if (out.length >= maxAnchors) break;
    }
  }
  TERRITORY_ANCHORS_SVG.set(tid, out);
}

interface GapEndPoint {
  partId: string;
  lon: number;
  lat: number;
}

interface PendingGapEnd {
  px: number;
  py: number;
  stroke: string;
  opacity: number;
  targetGroup: SVGGElement;
}

const OPEN_GAP_ENDS_BY_TRIBE: Map<string, GapEndPoint[]> = (() => {
  const hydroPts: [number, number][] = [];
  for (const hid of ['mediterranean', 'galilee', 'dead-sea', 'jordan']) {
    const nat = GEOM.natural[hid];
    if (!nat) continue;
    if (nat.waterMask) hydroPts.push(...nat.waterMask);
    if (nat.geometry.type === 'LineString') {
      hydroPts.push(...(nat.geometry.coordinates as [number, number][]));
    } else if (nat.geometry.type === 'MultiLineString') {
      for (const ln of nat.geometry.coordinates as [number, number][][]) hydroPts.push(...ln);
    }
  }
  const nearHydro = (pt: [number, number], threshDeg: number) =>
    hydroPts.some((q) => Math.hypot(pt[0] - q[0], pt[1] - q[1]) < threshDeg);

  const out = new Map<string, GapEndPoint[]>();
  for (const [tid, parts] of PARTS_BY_TRIBE.entries()) {
    const endpoints: Array<{ partId: string; pt: [number, number] }> = [];
    for (const p of parts) {
      if (!p.coords.length) continue;
      endpoints.push({ partId: p.id, pt: p.coords[0] });
      endpoints.push({ partId: p.id, pt: p.coords[p.coords.length - 1] });
    }
    const gaps: GapEndPoint[] = [];
    for (let i = 0; i < endpoints.length; i++) {
      const e = endpoints[i];
      const touchesSameTribe = endpoints.some((o, j) => j !== i && Math.hypot(e.pt[0] - o.pt[0], e.pt[1] - o.pt[1]) < 0.008);
      if (touchesSameTribe) continue;
      if (nearHydro(e.pt, 0.015)) continue;
      if (gaps.some((g) => Math.hypot(g.lon - e.pt[0], g.lat - e.pt[1]) < 0.004)) continue;
      gaps.push({ partId: e.partId, lon: e.pt[0], lat: e.pt[1] });
    }
    if (gaps.length) out.set(tid, gaps);
  }
  return out;
})();

function renderGapEndCapSvg(px: number, py: number, stroke: string, opacity: number): SVGGElement {
  const g = svgEl('g', {
    class: 'jld-boundary-gap-end',
    'data-map-kind': 'boundary-gap',
    transform: `translate(${px.toFixed(2)}, ${py.toFixed(2)})`,
    opacity: Math.min(1, opacity + 0.08).toFixed(2),
    'aria-hidden': 'true',
  });
  const scaled = svgEl('g', {
    class: 'jld-marker-group',
    style: 'transform: scale(var(--jld-inv-zoom, 1)); transform-origin: 0 0; transform-box: view-box;',
  });
  scaled.append(
    svgEl('circle', { r: '3.6', fill: 'none', stroke: 'var(--jld-halo, #fbfaf7)', 'stroke-width': '1.4' }),
    svgEl('circle', { r: '2.6', fill: 'var(--jld-bg, #f4f3ef)', stroke, 'stroke-width': '1.8' }),
  );
  g.append(scaled);
  return g;
}

function metersToSvgRadius(lon: number, lat: number, radiusM: number): number {
  const cosLat = Math.max(0.2, Math.cos((lat * Math.PI) / 180));
  const dLon = radiusM / (111320 * cosLat);
  const [x0] = project(lon, lat);
  const [x1] = project(lon + dLon, lat);
  return Math.abs(x1 - x0);
}

function pickVisibleLinePoint(
  lines: [number, number][][],
  vb: ViewBoxRect,
  fallbackLonLat: [number, number],
  preferVerticalMid = false,
): [number, number] | null {
  const padX = vb.w * 0.12;
  const padY = vb.h * 0.18;
  const minX = vb.x + padX;
  const maxX = vb.x + vb.w - padX;
  const minY = vb.y + padY;
  const maxY = vb.y + vb.h - padY;
  const targetX = vb.x + vb.w * 0.5;
  const targetY = vb.y + vb.h * (preferVerticalMid ? 0.48 : 0.5);

  if (!preferVerticalMid) {
    const visPts: [number, number][] = [];
    for (const line of lines) {
      for (const [lon, lat] of line) {
        const [px, py] = project(lon, lat);
        if (px >= minX && px <= maxX && py >= minY && py <= maxY) {
          visPts.push([px, py]);
        }
      }
    }
    if (visPts.length > 0) {
      return visPts[Math.floor(visPts.length / 2)];
    }
  }

  let best: [number, number] | null = null;
  let bestDist = Infinity;

  for (const line of lines) {
    for (const [lon, lat] of line) {
      const [px, py] = project(lon, lat);
      if (px < minX || px > maxX || py < minY || py > maxY) continue;
      const d = preferVerticalMid ? Math.abs(py - targetY) : Math.hypot(px - targetX, py - targetY);
      if (d < bestDist) {
        bestDist = d;
        best = [px, py];
      }
    }
  }

  if (best) return best;
  const [fx, fy] = project(fallbackLonLat[0], fallbackLonLat[1]);
  if (fx >= vb.x + 12 && fx <= vb.x + vb.w - 12 && fy >= vb.y + 12 && fy <= vb.y + vb.h - 12) {
    return [fx, fy];
  }
  return null;
}

function selectCappedMentions(
  candidates: readonly string[] | undefined,
  vb: ViewBoxRect,
  scaleCssPerSvg: number,
  maxCap: number,
): string[] {
  if (!candidates || !candidates.length) return [];
  const unique = [...new Set(candidates)];
  const scored: Array<{ id: string; score: number; cx: number; cy: number; isRegion: boolean }> = [];

  for (const pid of unique) {
    const coord = getPlaceCoord(pid);
    if (!coord) continue;
    const [px, py] = project(coord[0], coord[1]);
    if (px < vb.x + 8 || px > vb.x + vb.w - 8 || py < vb.y + 8 || py > vb.y + vb.h - 8) continue;

    const isReg = isRegionLabelPlace(pid);
    const nat = NATURAL_BY_PLACE_ID.get(pid);
    let score = 1;
    if (nat) score += 10;
    if (PRIORITY_PLACE_IDS.has(pid)) score += 6;
    if (pid === 'place-shiloh') score += 6;
    const gp = GEOM.places[pid];
    const cat = gp?.category;
    if (cat === '地區' || cat === '曠野' || cat === '山' || cat === '谷' || cat === '河') score += 4;
    if (gp?.labelOnly) score += 6;

    scored.push({ id: pid, score, cx: px * scaleCssPerSvg, cy: py * scaleCssPerSvg, isRegion: isReg });
  }

  scored.sort((a, b) => b.score - a.score);
  const picked: typeof scored = [];
  for (const item of scored) {
    if (picked.length >= maxCap) break;
    // 純地區文字與點位記號分開計算 42px 排他半徑，避免鄰近山地名稱擠掉示羅會幕記號（反之亦然）
    if (picked.some((o) => o.isRegion === item.isRegion && Math.hypot(o.cx - item.cx, o.cy - item.cy) < 42)) continue;
    picked.push(item);
  }
  return picked.map((p) => p.id);
}

interface BoxedClusterItem {
  lon: number;
  lat: number;
  priority: number;
  halfW: number;
  halfH: number;
}

function clusterByScreenDist<T extends BoxedClusterItem>(
  items: T[],
  scaleSvgToCss: number,
  _minBaseGapCss: number,
  groupKey?: (item: T) => string,
): Array<{ anchor: T; hiddenItems: T[] }> {
  const ordered = [...items].sort((a, b) => a.priority - b.priority);
  const clusters: Array<{ anchor: T; box: ScreenBox; cx: number; cy: number; hiddenItems: T[] }> = [];

  for (const item of ordered) {
    const [sx, sy] = project(item.lon, item.lat);
    const cx = sx * scaleSvgToCss;
    const cy = sy * scaleSvgToCss;
    const candBox: ScreenBox = {
      left: cx - item.halfW,
      top: cy - item.halfH,
      right: cx + item.halfW,
      bottom: cy + item.halfH,
    };
    const hit = clusters.find(
      (cl) => (!groupKey || groupKey(cl.anchor) === groupKey(item)) &&
        cl.hiddenItems.length < 3 &&
        Math.hypot(cl.cx - cx, cl.cy - cy) <= 12,
    );
    if (hit && item.priority > 1) {
      hit.hiddenItems.push(item);
    } else {
      clusters.push({ anchor: item, box: candBox, cx, cy, hiddenItems: [] });
    }
  }
  return clusters.map(({ anchor, hiddenItems }) => ({ anchor, hiddenItems }));
}

function pickClusterBadgeOffset(
  cx: number,
  cy: number,
  occupiedBoxes: ScreenBox[],
  uiBlocks: ScreenBox[],
  frameBounds: LabelLayoutBounds | null,
): { dx: number; dy: number; box: ScreenBox } | null {
  const candidates: Array<[number, number]> = [
    [16, -15],
    [-16, -15],
    [16, 15],
    [-16, 15],
    [22, 0],
    [-22, 0],
    [0, -21],
    [0, 21],
  ];
  const r = 11;
  for (const [dx, dy] of candidates) {
    const box: ScreenBox = {
      left: cx + dx - r,
      top: cy + dy - r,
      right: cx + dx + r,
      bottom: cy + dy + r,
    };
    if (frameBounds) {
      if (
        box.left < frameBounds.minX + 6 ||
        box.right > frameBounds.maxX - 6 ||
        box.top < frameBounds.minY + 6 ||
        box.bottom > frameBounds.maxY - 6
      ) {
        continue;
      }
    }
    if (uiBlocks.some((u) => boxesOverlap(box, u, 3))) continue;
    if (occupiedBoxes.some((b) => boxesOverlap(box, b, 2))) continue;
    return { dx, dy, box };
  }
  return null;
}

function buildClusterBadge(
  x: number,
  y: number,
  dx: number,
  dy: number,
  names: string[],
  clan?: string,
  clanMembers?: string[],
): SVGGElement {
  const anchor = svgEl('g', {
    transform: `translate(${x.toFixed(2)}, ${y.toFixed(2)})`,
    'data-map-kind': 'cluster',
    'data-point-kinds': 'cluster',
    'data-point-name': names.join('、'),
    'data-cluster-clan': clan,
    'data-cluster-members': clanMembers?.join(' '),
  });
  const scaled = svgEl('g', {
    class: 'jld-marker-group',
    style: 'transform: scale(var(--jld-inv-zoom, 1)); transform-origin: 0 0; transform-box: view-box;',
  });
  scaled.append(
    svgEl('circle', { cx: dx, cy: dy, r: 9.5, fill: '#22252a', stroke: '#fbfaf7', 'stroke-width': '2' }),
    svgEl('text', {
      x: dx,
      y: dy + 3.5,
      'text-anchor': 'middle',
      fill: '#ffffff',
      'font-size': '11',
      'font-weight': '700',
      'font-family': 'var(--jld-font-sans)',
    }, `+${names.length}`),
  );
  anchor.append(scaled);
  return anchor;
}

function arrowForAngle(deg: number): string {
  const norm = ((deg + 360 + 22.5) % 360);
  const idx = Math.floor(norm / 45);
  return ['→', '↘', '↓', '↙', '←', '↖', '↑', '↗'][idx] ?? '→';
}

export class MapView {
  readonly root: HTMLElement;
  private frame: HTMLElement;
  private svg: SVGSVGElement;
  private reliefImg!: SVGImageElement;
  private dynamicLayer: SVGGElement;
  private gInteractive!: SVGGElement;
  private versionBtn: HTMLButtonElement;
  private zoomStack: HTMLElement;
  private legendBox: HTMLElement;
  private legendToggle: HTMLButtonElement;
  private legendBody: HTMLElement;
  private storyTribe: string | null = null;
  private legendSignature = '';
  private legendFrame: number | null = null;
  private pointInfo: HTMLElement;
  private pinnedPoint: SVGElement | null = null;
  private edgePillBtn: HTMLButtonElement;
  private mapToastEl: HTMLElement;

  private mode: 'story' | 'workbench';
  private callbacks: MapViewCallbacks;
  private viewBox: ViewBoxRect = { x: 0, y: 0, w: RELIEF_META.width, h: RELIEF_META.height };
  private targetViewBox: ViewBoxRect | null = null;
  private rafId: number | null = null;
  private lastTick = 0;
  private lastStoryState: StoryRenderState | null = null;
  private lastStoryCamKey = '';
  private lastAppState: AppState | null = null;
  private manualZoomed = false;
  private userLegendCollapsed: boolean | null = null;
  private linkedPlaceId: string | null = null;
  private edgeTargetCoord: [number, number] | null = null;
  private highlightTimer: number | null = null;
  private toastTimer: number | null = null;
  private hasBankClips = false;
  private lastPlacedLabelBoxesCss: ScreenBox[] = [];
  private lastSymbolBoxesCss: ScreenBox[] = [];
  private lastPlacedLabelIds = new Set<string>();
  private storyCache: {
    key: string;
    scale: number;
    frameBounds: LabelLayoutBounds;
    staticSymbolBoxesCss: ScreenBox[];
    lockedLabelBoxesCss: ScreenBox[];
    uiBaseCss: ScreenBox[];
    isMobile: boolean;
    mapWidthCss: number;
    survDims: { scale: number; halfW: number; halfH: number; haloW: number };
    shilohGlowEl: Element | null;
    surveyorsLayer: SVGGElement | null;
    surveyorNodes: SVGGElement[];
    surveyorSpecs: Array<{ gx: number; gy: number; tx: number; ty: number; spreadX: number; spreadY: number }>;
    lotRevealPaths: Array<{ el: SVGPathElement; targetOp: number }>;
    lotRevealClusters: Array<{ el: SVGGElement; targetOp: number }>;
    lotNeutralEls: SVGElement[];
    lotColorEls: SVGElement[];
    lotLabelId: string | null;
    lotLabelEl: Element | null;
    s20LeviteNodes: Array<{ el: SVGGElement; clanIdx: number }>;
    s2TribeNodes: Array<{ id: string; startP: number; targetFillOp: number; fillPath: SVGPathElement | null; haloG: SVGGElement | null; boundaryG: SVGGElement | null }>;
  } | null = null;

  constructor(mode: 'story' | 'workbench', callbacks: MapViewCallbacks = {}) {
    this.mode = mode;
    this.callbacks = callbacks;

    this.svg = svgEl('svg', {
      class: 'jld-map-svg',
      viewBox: `0 0 ${RELIEF_META.width} ${RELIEF_META.height}`,
      preserveAspectRatio: 'xMidYMid meet',
      role: mode === 'story' ? 'img' : 'region',
      'aria-label': mode === 'story' ? '約書亞記分地敘事地圖' : '約書亞記分地互動地圖',
    });

    this.buildDefsAndBase();
    this.dynamicLayer = svgEl('g', { class: 'jld-map-dynamic' });
    this.svg.append(this.dynamicLayer);

    this.versionBtn = el(
      'button',
      {
        type: 'button',
        className: 'jld-map-version-btn',
        'aria-label': '查看地圖重建版本與資料來源',
      },
      el('span', { className: 'jld-map-version-full' }, '本站經文重建圖・第1版（2026）'),
      el('span', { className: 'jld-map-version-short' }, '經文重建圖・第1版'),
      el('span', { 'aria-hidden': 'true' }, 'ⓘ'),
    );
    this.versionBtn.addEventListener('click', () => this.callbacks.onOpenVersion?.());

    const zoomInBtn = el('button', { type: 'button', className: 'jld-zoom-btn', 'aria-label': '放大地圖' }, '＋');
    const zoomOutBtn = el('button', { type: 'button', className: 'jld-zoom-btn', 'aria-label': '縮小地圖' }, '－');
    const resetBtn = el('button', { type: 'button', className: 'jld-zoom-btn', 'aria-label': '重置全圖' }, '↺');

    zoomInBtn.addEventListener('click', () => this.zoomBy(0.72));
    zoomOutBtn.addEventListener('click', () => this.zoomBy(1.38));
    resetBtn.addEventListener('click', () => this.resetView());

    this.zoomStack = el('div', { className: 'jld-map-zoom-stack' }, zoomInBtn, zoomOutBtn, resetBtn);

    this.legendToggle = el('button', { type: 'button', className: 'jld-map-legend-toggle', 'aria-expanded': 'true' }, '圖例 ▴');
    this.legendBody = el('div', { className: 'jld-map-legend-body', id: `jld-legend-${mode}`, tabindex: '0', 'aria-label': '記號說明' });
    this.legendToggle.setAttribute('aria-controls', this.legendBody.id);
    this.pointInfo = el('div', { className: 'jld-map-point-info', role: 'status', hidden: true });
    this.legendBox = el('div', { className: 'jld-map-legend' }, this.legendToggle, this.legendBody);

    this.legendToggle.addEventListener('click', () => {
      const collapsed = this.legendBox.classList.toggle('is-collapsed');
      this.userLegendCollapsed = collapsed;
      this.storyCache = null;
      this.syncLegendToggleLabel();
      this.rerenderCurrent();
    });

    this.edgePillBtn = el('button', { type: 'button', className: 'jld-edge-pill', hidden: true });
    this.edgePillBtn.addEventListener('click', () => {
      const pid = this.linkedPlaceId;
      const coord = this.edgeTargetCoord;
      if (!coord) return;
      this.edgePillBtn.hidden = true;
      const panBox = bboxToViewBox(
        [coord[1] - 0.35, coord[0] - 0.45, coord[1] + 0.35, coord[0] + 0.45],
        this.getAspect(),
      );
      this.animateTo(
        clampViewBox({ x: panBox.x, y: panBox.y, w: Math.min(this.viewBox.w, panBox.w), h: Math.min(this.viewBox.h, panBox.h) }, this.getAspect()),
        false,
        () => {
          if (pid) this.renderInteractiveHighlight(pid);
        },
      );
    });

    this.mapToastEl = el('div', { className: 'jld-map-toast', hidden: true, role: 'status' });

    this.frame = el(
      'div',
      { className: `jld-map-frame${mode === 'workbench' ? ' is-interactive' : ''}` },
      this.svg,
      this.versionBtn,
      this.zoomStack,
      this.legendBox,
      this.pointInfo,
      this.edgePillBtn,
      this.mapToastEl,
    );
    this.frame.addEventListener('click', () => this.hidePointInfo());
    this.frame.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') this.hidePointInfo();
    });
    this.root = this.frame;

    this.bindInteractions();
    const ro = new ResizeObserver(() => this.onResize());
    ro.observe(this.frame);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.rafId !== null) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    });
    let prevTheme = store.get().theme;
    store.subscribe(() => {
      const s = store.get();
      if (s.theme !== prevTheme) {
        prevTheme = s.theme;
        this.storyCache = null;
        this.reliefImg.setAttribute('href', s.theme === 'dark' ? reliefDarkUrl : reliefUrl);
      }
    });
  }

  private showToast(msg: string) {
    this.mapToastEl.textContent = msg;
    this.mapToastEl.hidden = false;
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.mapToastEl.hidden = true;
      this.toastTimer = null;
    }, 1900);
  }

  private syncLegendToggleLabel() {
    const collapsed = this.legendBox.classList.contains('is-collapsed');
    this.legendToggle.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
    this.legendToggle.textContent = collapsed ? '展開記號說明 ▾' : '記號說明 ▴';
  }

  private buildDefsAndBase() {
    const defs = svgEl('defs');

    const hatch = svgEl('pattern', {
      id: `jld-hatch-${this.mode}`,
      width: 8,
      height: 8,
      patternUnits: 'userSpaceOnUse',
      patternTransform: 'rotate(45)',
    });
    hatch.append(
      svgEl('rect', { width: 8, height: 8, fill: 'var(--jld-unconq, #783c2a)', 'fill-opacity': '0.10' }),
      svgEl('line', { x1: 0, y1: 0, x2: 0, y2: 8, stroke: 'var(--jld-unconq, #783c2a)', 'stroke-width': '2', 'stroke-opacity': '0.68' }),
    );
    defs.append(hatch);

    const unconqGrad = svgEl('radialGradient', { id: `jld-unconq-glow-${this.mode}` });
    unconqGrad.append(
      svgEl('stop', { offset: '0%', 'stop-color': 'var(--jld-unconq, #783c2a)', 'stop-opacity': '0.26' }),
      svgEl('stop', { offset: '65%', 'stop-color': 'var(--jld-unconq, #783c2a)', 'stop-opacity': '0.09' }),
      svgEl('stop', { offset: '100%', 'stop-color': 'var(--jld-unconq, #783c2a)', 'stop-opacity': '0' }),
    );
    defs.append(unconqGrad);
    const fade = svgEl('radialGradient', { id: `jld-hatch-fade-${this.mode}` },
      svgEl('stop', { offset: '45%', 'stop-color': 'white' }),
      svgEl('stop', { offset: '100%', 'stop-color': 'black' }));
    defs.append(fade, svgEl('mask', { id: `jld-hatch-soft-${this.mode}`, maskContentUnits: 'objectBoundingBox' },
      svgEl('rect', { width: 1, height: 1, fill: `url(#jld-hatch-fade-${this.mode})` })));

    const interGrad = svgEl('radialGradient', { id: `jld-inter-aura-${this.mode}` });
    interGrad.append(
      svgEl('stop', { offset: '0%', 'stop-color': '#e8a848', 'stop-opacity': '0.45' }),
      svgEl('stop', { offset: '55%', 'stop-color': '#e8a848', 'stop-opacity': '0.18' }),
      svgEl('stop', { offset: '100%', 'stop-color': '#e8a848', 'stop-opacity': '0' }),
    );
    defs.append(interGrad);

    // 聚落光暈 radialGradient：配合父層 <g opacity="0.26" style="isolation:isolate"> 避免疊加失真
    const buildRadial = (key: string, color: string) => {
      const grad = svgEl('radialGradient', { id: `jld-halo-${this.mode}-${key}` });
      grad.append(
        svgEl('stop', { offset: '0%', 'stop-color': color, 'stop-opacity': '0.92' }),
        svgEl('stop', { offset: '55%', 'stop-color': color, 'stop-opacity': '0.52' }),
        svgEl('stop', { offset: '100%', 'stop-color': color, 'stop-opacity': '0' }),
      );
      defs.append(grad);
    };
    buildRadial('neutral', '#6e7787');
    for (const [id, st] of Object.entries(TRIBE_STYLES)) {
      buildRadial(id, st.fill);
    }

    const bankRings = buildBankClipRings();
    this.hasBankClips = Boolean(bankRings);
    if (bankRings) {
      for (const [bankKey, ring] of [['east', bankRings.eastRing], ['west', bankRings.westRing]] as const) {
        const bankClip = svgEl('clipPath', { id: `jld-bank-clip-${this.mode}-${bankKey}` });
        bankClip.append(svgEl('path', { d: pointsToPath(ring, true) }));
        defs.append(bankClip);
      }
    }

    for (const [id, tribe] of Object.entries(GEOM.tribes)) {
      if (tribe.kind !== 'cluster' || !tribe.halo?.mask?.length) continue;
      const clip = svgEl('clipPath', { id: `jld-halo-clip-${this.mode}-${id}` });
      clip.append(
        svgEl('path', {
          d: multiPolygonToPath(tribe.halo.mask),
          'clip-rule': 'evenodd',
        }),
      );
      defs.append(clip);
    }

    for (const [id, fillData] of Object.entries(GEOM.fills)) {
      if (!fillData.coordinates?.length) continue;
      const mask = svgEl('mask', {
        id: `jld-fill-mask-${this.mode}-${id}`,
        maskUnits: 'userSpaceOnUse',
        x: 0,
        y: 0,
        width: RELIEF_META.width,
        height: RELIEF_META.height,
      });
      mask.append(
        svgEl('rect', {
          x: 0,
          y: 0,
          width: RELIEF_META.width,
          height: RELIEF_META.height,
          fill: 'white',
        }),
      );
      for (const br of fillData.bridges ?? []) {
        if (!br.bridged || br.coordinates.length < 2) continue;
        const midLat = br.coordinates[0][1];
        const fadePx = Math.max(8, Math.min(84, metersToSvgRadius(br.coordinates[0][0], midLat, br.fadeM || 1500)));
        const brPath = pointsToPath(br.coordinates, false);
        const tiers: Array<[number, number]> = [
          [fadePx * 1.4, 0.18],
          [fadePx * 0.9, 0.28],
          [fadePx * 0.48, 0.42],
          [Math.max(4, fadePx * 0.2), 0.72],
        ];
        for (const [sw, op] of tiers) {
          mask.append(
            svgEl('path', {
              d: brPath,
              fill: 'none',
              stroke: '#000000',
              'stroke-width': sw.toFixed(1),
              'stroke-opacity': String(op),
              'stroke-linecap': 'round',
              'stroke-linejoin': 'round',
            }),
          );
        }
      }
      defs.append(mask);
    }

    this.svg.append(defs);

    const base = svgEl('g', { id: `layer-relief-${this.mode}`, class: 'jld-map-base', 'aria-hidden': 'true' });
    this.reliefImg = svgEl('image', {
      href: store.get().theme === 'dark' ? reliefDarkUrl : reliefUrl,
      x: 0,
      y: 0,
      width: RELIEF_META.width,
      height: RELIEF_META.height,
      preserveAspectRatio: 'none',
    });
    base.append(this.reliefImg);

    for (const id of ['mediterranean', 'galilee', 'dead-sea']) {
      const nat = GEOM.natural[id];
      if (!nat?.waterMask?.length) continue;
      base.append(
        svgEl('path', {
          class: 'jld-water-poly',
          'data-water-id': id,
          'data-map-kind': 'water',
          d: pointsToPath(nat.waterMask, true),
          fill: '#b7cfd9',
          'fill-opacity': id === 'mediterranean' ? '0.16' : '0.26',
          stroke: 'var(--jld-water, #5d879c)',
          'stroke-width': '1.2',
          'stroke-opacity': '0.68',
          'vector-effect': 'non-scaling-stroke',
        }),
      );
    }

    this.svg.append(base);
  }

  private getFrameSize(): { w: number; h: number } {
    const sr = this.svg.getBoundingClientRect();
    if (sr.width > 0 && sr.height > 0) {
      return { w: sr.width, h: sr.height };
    }
    const r = this.frame.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) {
      return { w: r.width, h: r.height };
    }
    return { w: 600, h: 500 };
  }

  private getAspect(): number {
    const { w, h } = this.getFrameSize();
    return h > 0 ? w / h : 1;
  }

  private getFrameBoundsCss(vb: ViewBoxRect = this.viewBox): LabelLayoutBounds {
    const { w, h } = this.getFrameSize();
    const scale = this.getScaleCssPerSvg(vb);
    const drawW = vb.w * scale;
    const drawH = vb.h * scale;
    const offsetX = (w - drawW) / 2;
    const offsetY = (h - drawH) / 2;
    return {
      minX: vb.x * scale + Math.max(0, -offsetX),
      minY: vb.y * scale + Math.max(0, -offsetY),
      maxX: vb.x * scale + Math.min(drawW, w - offsetX),
      maxY: vb.y * scale + Math.min(drawH, h - offsetY),
    };
  }

  private getScaleCssPerSvg(vb: ViewBoxRect = this.viewBox): number {
    const { w, h } = this.getFrameSize();
    return Math.min(w / vb.w, h / vb.h);
  }

  private domRectToLayoutCss(domR: DOMRect, frameR: DOMRect, scale: number, vb: ViewBoxRect = this.viewBox): ScreenBox | null {
    if (domR.width <= 0 || domR.height <= 0 || frameR.width <= 0 || frameR.height <= 0) return null;
    const drawW = vb.w * scale;
    const drawH = vb.h * scale;
    const offsetX = (frameR.width - drawW) / 2;
    const offsetY = (frameR.height - drawH) / 2;
    const ox = vb.x * scale - offsetX;
    const oy = vb.y * scale - offsetY;
    const il = Math.max(domR.left, frameR.left);
    const it = Math.max(domR.top, frameR.top);
    const ir = Math.min(domR.right, frameR.right);
    const ib = Math.min(domR.bottom, frameR.bottom);
    if (ir <= il || ib <= it) return null;
    return {
      left: ox + (il - frameR.left),
      top: oy + (it - frameR.top),
      right: ox + (ir - frameR.left),
      bottom: oy + (ib - frameR.top),
    };
  }

  private getUiBlockBoxesCss(includeLegend: boolean, vb: ViewBoxRect = this.viewBox, reserveToggle = true): ScreenBox[] {
    const fR = this.frame.getBoundingClientRect();
    if (fR.width <= 0 || fR.height <= 0) return [];
    const scale = this.getScaleCssPerSvg(vb);
    const blocks: ScreenBox[] = [];
    const targets: Array<Element | null> = [
      this.versionBtn,
      this.zoomStack,
      includeLegend ? this.legendBox : null,
      document.querySelector('.jld-coach:not([hidden])'),
      document.querySelector('.jld-peek:not([hidden])'),
    ];
    for (const elNode of targets) {
      if (!elNode) continue;
      const box = this.domRectToLayoutCss(elNode.getBoundingClientRect(), fR, scale, vb);
      if (box) blocks.push(box);
    }
    if (!includeLegend && reserveToggle) {
      // 保留左下角圖例收合鈕區域，避免符號／叢集點畫在「圖例 ▴」位置下
      const drawW = vb.w * scale;
      const drawH = vb.h * scale;
      const offsetX = (fR.width - drawW) / 2;
      const offsetY = (fR.height - drawH) / 2;
      const ox = vb.x * scale - offsetX;
      const oy = vb.y * scale - offsetY;
      const isMobile = window.innerWidth < 1024;
      const m = isMobile ? 6 : 10;
      const colW = 118;
      const colH = 34;
      blocks.push({
        left: ox + m,
        top: oy + fR.height - m - colH,
        right: ox + m + colW,
        bottom: oy + fR.height - m,
      });
    }
    return blocks;
  }

  syncSvgScale() {
    const scale = this.getScaleCssPerSvg();
    const inv = scale > 0 ? 1 / scale : 1;
    this.svg.style.setProperty('--jld-inv-zoom', inv.toFixed(5));
  }

  private applyViewBox(vb: ViewBoxRect) {
    this.viewBox = vb;
    this.svg.setAttribute('viewBox', `${vb.x.toFixed(2)} ${vb.y.toFixed(2)} ${vb.w.toFixed(2)} ${vb.h.toFixed(2)}`);
    this.syncSvgScale();
    this.queueLegendUpdate();
  }

  private animateTo(target: ViewBoxRect, immediate = false, onDone?: () => void) {
    const motionOff = document.documentElement.dataset.motion === 'off';
    if (immediate || motionOff) {
      this.targetViewBox = null;
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      this.applyViewBox(target);
      this.rerenderCurrent();
      onDone?.();
      return;
    }

    this.targetViewBox = target;
    if (this.rafId !== null) return;
    this.lastTick = performance.now();

    const step = (now: number) => {
      if (document.hidden || !this.targetViewBox) {
        this.rafId = null;
        return;
      }
      const rawDt = (now - this.lastTick) / 1000;
      this.lastTick = now;
      const dt = Math.min(Math.max(rawDt, 0), 0.25);
      const alpha = 1 - Math.exp(-9 * dt);
      const t = this.targetViewBox;
      const next: ViewBoxRect = {
        x: lerp(this.viewBox.x, t.x, alpha),
        y: lerp(this.viewBox.y, t.y, alpha),
        w: lerp(this.viewBox.w, t.w, alpha),
        h: lerp(this.viewBox.h, t.h, alpha),
      };
      const tol = Math.max(1.2, 0.8 / Math.max(0.1, this.getScaleCssPerSvg()));
      const done =
        Math.abs(next.x - t.x) < tol &&
        Math.abs(next.y - t.y) < tol &&
        Math.abs(next.w - t.w) < tol;
      if (done) {
        this.applyViewBox(t);
        this.targetViewBox = null;
        this.rafId = null;
        if (this.mode !== 'story') {
          this.rerenderCurrent();
        }
        onDone?.();
      } else {
        this.applyViewBox(next);
        if (this.mode !== 'story') {
          this.rerenderCurrent();
        }
        this.rafId = requestAnimationFrame(step);
      }
    };
    this.rafId = requestAnimationFrame(step);
  }

  private zoomAroundSvgPoint(svgX: number, svgY: number, factor: number) {
    this.manualZoomed = true;
    this.storyCache = null;
    this.clearHighlight();
    const oldVb = this.viewBox;
    const safeAspect = Math.max(0.35, Math.min(2.8, this.getAspect() || 1));
    const maxW = RELIEF_META.width * 1.45;
    const nw = Math.max(90, Math.min(maxW, oldVb.w * factor));
    const nh = nw / safeAspect;
    const rx = (svgX - oldVb.x) / oldVb.w;
    const ry = (svgY - oldVb.y) / oldVb.h;
    const nx = svgX - rx * nw;
    const ny = svgY - ry * nh;
    // 只在真正超出安全底圖範圍時夾限，正常縮放保持游標錨定零位移
    const minX = -nw * 0.35;
    const maxX = RELIEF_META.width - nw * 0.65;
    const minY = -nh * 0.35;
    const maxY = RELIEF_META.height - nh * 0.65;
    const clampedX = Math.max(minX, Math.min(maxX, nx));
    const clampedY = Math.max(minY, Math.min(maxY, ny));
    this.animateTo({ x: clampedX, y: clampedY, w: nw, h: nh }, true);
  }

  private zoomBy(factor: number) {
    const cx = this.viewBox.x + this.viewBox.w / 2;
    const cy = this.viewBox.y + this.viewBox.h / 2;
    this.zoomAroundSvgPoint(cx, cy, factor);
  }

  resetView() {
    this.manualZoomed = false;
    const bbox =
      this.mode === 'story' && this.lastStoryState
        ? this.lastStoryState.camera
        : this.lastAppState?.tab === 'split'
          ? STAGE_BBOX[this.lastAppState.stepperStage]
          : DEFAULT_WORKBENCH_BBOX;
    this.animateTo(bboxToViewBox(bbox, this.getAspect()), false);
  }

  focusStoryTribe(id: string) {
    if (!this.lastStoryState || !GEOM.tribes[id]) return;
    if (this.storyTribe === id) {
      this.storyTribe = null;
      this.manualZoomed = false;
      this.storyCache = null;
      this.applyViewBox(bboxToViewBox(this.lastStoryState.camera, this.getAspect()));
      this.renderStory(this.lastStoryState, true);
      return;
    }
    this.storyTribe = id;
    this.manualZoomed = false;
    this.storyCache = null;
    this.renderStory(this.lastStoryState);
  }

  private tribeCities(id: string) {
    return [...new Set([
      ...(GEOM.tribes[id]?.cityIds ?? []),
      ...(GEOM.tribes[id]?.placeIds ?? []).filter(pid => GEOM.places[pid]?.category === '城'),
      ...getTribeCityGroups(id).flatMap(group => group.cities.filter(city => city.kind !== 'landmark').map(city => city.placeId)),
    ])].filter(pid => getPlaceCoord(pid) && !isRegionLabelPlace(pid) && !NATURAL_BY_PLACE_ID.has(pid));
  }

  private tribeCamera(id: string): readonly [number, number, number, number] {
    const points = this.tribeCities(id).flatMap(pid => getPlaceCoord(pid) ? [getPlaceCoord(pid)!] : []);
    const t = GEOM.tribes[id];
    if (t?.label) points.push(t.label);
    if (!points.length) return LOT_CAMERA[id] ?? DEFAULT_WORKBENCH_BBOX;
    const xs = points.map(p => p[0]);
    const ys = points.map(p => p[1]);
    const padX = Math.max(0.12, (Math.max(...xs) - Math.min(...xs)) * 0.10);
    const padY = Math.max(0.12, (Math.max(...ys) - Math.min(...ys)) * 0.12);
    return [Math.min(...ys) - padY, Math.min(...xs) - padX, Math.max(...ys) + padY, Math.max(...xs) + padX];
  }

  private drawTribeCities(
    id: string, markers: SVGGElement, labels: LabelCandidate[], boxes: ScreenBox[],
    blockers: ScreenBox[], bounds: LabelLayoutBounds, scale: number, mobile: boolean, placed: Set<string>,
    mentionedIds?: ReadonlySet<string>,
    requiredIds?: ReadonlySet<string>,
  ) {
    const isFocusedTribe = this.mode === 'story' ? Boolean(this.storyTribe) : Boolean(this.lastAppState?.selectedTribeId);
    const groups: Array<{ node: SVGGElement; x: number; y: number; ids: string[]; near: string[] }> = [];
    const hidden: Array<{ id: string; x: number; y: number }> = [];
    const rankPid = (pid: string) =>
      requiredIds?.has(pid) ? 0 : mentionedIds?.has(pid) ? 1 : PRIORITY_PLACE_IDS.has(pid) ? 2 : 3;
    const cityIds = [...this.tribeCities(id)].sort((a, b) => rankPid(a) - rankPid(b));
    for (const pid of cityIds) {
      if (placed.has(pid)) continue;
      const [x, y] = project(...getPlaceCoord(pid)!);
      const atSite = groups.find(item => getCanonicalSiteKey(item.ids[0]) === getCanonicalSiteKey(pid));
      if (atSite) {
        atSite.ids.push(pid);
        placed.add(pid);
        continue;
      }
      const certainty = getPlaceCertainty(pid);
      const r = certainty === 'multi' ? 11 : 8.5;
      const pad = isFocusedTribe ? 2 : 3;
      const box = this.makeSymbolBox(x, y, scale, r, r, r, r);
      if (box.left < bounds.minX + 6 || box.right > bounds.maxX - 6 || box.top < bounds.minY + 6 || box.bottom > bounds.maxY - 6 ||
          boxes.some(b => boxesOverlap(b, box, pad)) || blockers.some(b => boxesOverlap(b, box, 4))) {
        hidden.push({ id: pid, x, y });
        continue;
      }
      const opts = { x, y, certainty, isMobile: mobile, placeId: pid, ariaLabel: getPlaceName(pid), clickable: false };
      const node = pid === 'place-leshem' ? createTakenMarker({ ...opts, action: '攻取' }) : this.createStandardPlaceMarker(opts);
      markers.append(node);
      groups.push({ node, x, y, ids: [pid], near: [] });
      boxes.push(box);
      placed.add(pid);
    }
    const stillHidden: Array<{ id: string; x: number; y: number }> = [];
    for (const city of hidden) {
      let bestItem: (typeof groups)[number] | undefined;
      let bestDistCss = Infinity;
      for (const item of groups) {
        if (item.near.length >= 3) continue;
        const distCss = Math.hypot((item.x - city.x) * scale, (item.y - city.y) * scale);
        if (distCss <= 12 && distCss < bestDistCss) {
          bestDistCss = distCss;
          bestItem = item;
        }
      }
      if (bestItem) {
        bestItem.near.push(city.id);
        placed.add(city.id);
      } else {
        stillHidden.push(city);
      }
    }
    // 總監 2026-12-03：城點一律畫在自己的座標上，不可為了擠進畫面而挪到別處（那等於改地理）。
    // 放不下、也併不進 3 個以內的叢集者不畫，名字留在「本幕地名」清單與點選說明。
    void stillHidden;
    for (const item of groups) {
      const name = formatMergedSiteName(item.ids);
      item.node.dataset.pointName = name;
      item.node.dataset.tribeCityIds = [...item.ids, ...item.near].join(' ');
      if (name.includes('／')) {
        item.node.dataset.pointKinds += ' same-site';
        const body = item.node.querySelector<SVGElement>('.jld-marker-body');
        if (body) body.dataset.mapKind += ' same-site';
      }
      const nearby = item.near.map(getPlaceName);
      this.addClusterPointNames(item.node, nearby);
      if (nearby.length) {
        const slot = pickClusterBadgeOffset(item.x * scale, item.y * scale, boxes, blockers, bounds);
        if (slot) {
          markers.append(buildClusterBadge(item.x, item.y, slot.dx, slot.dy, nearby));
          boxes.push(slot.box);
        }
      }
      const isReq = item.ids.some((pid) => requiredIds?.has(pid));
      const isMent = isReq || item.ids.some((pid) => mentionedIds?.has(pid));
      labels.push({ id: item.ids[0], text: name, x: item.x, y: item.y, priority: isReq ? 1 : isMent ? 2 : 4,
        variant: 'city', mentioned: isMent, requiredPlaceIds: isReq ? item.ids.filter((pid) => requiredIds?.has(pid)) : undefined,
        mustPlace: isReq, allowLeader: isFocusedTribe || isMent, symbolRadiusCss: getPlaceCertainty(item.ids[0]) === 'multi' ? 11 : 9 });
    }
  }

  focusBbox(bbox: readonly [number, number, number, number], immediate = false) {
    this.manualZoomed = false;
    this.animateTo(bboxToViewBox(bbox, this.getAspect()), immediate);
  }

  focusPointIfOutOfView(lon: number, lat: number) {
    const [px, py] = project(lon, lat);
    const padX = this.viewBox.w * 0.14;
    const padY = this.viewBox.h * 0.16;
    const inside =
      px >= this.viewBox.x + padX &&
      px <= this.viewBox.x + this.viewBox.w - padX &&
      py >= this.viewBox.y + padY &&
      py <= this.viewBox.y + this.viewBox.h - padY;
    if (!inside) {
      const target = clampViewBox(
        {
          x: px - this.viewBox.w / 2,
          y: py - this.viewBox.h / 2,
          w: this.viewBox.w,
          h: this.viewBox.h,
        },
        this.getAspect(),
      );
      this.animateTo(target, false);
    }
  }

  /** 10.3 經文↔地圖互動連動：滑過或點選地名時亮起或提示畫面外位置（絕不捲頁） */
  highlightPlace(placeId: string | null, mode: 'hover' | 'tap' = 'hover') {
    if (!placeId) {
      this.clearHighlight();
      return;
    }
    if (this.highlightTimer !== null) {
      window.clearTimeout(this.highlightTimer);
      this.highlightTimer = null;
    }
    this.linkedPlaceId = placeId;
    this.edgePillBtn.hidden = true;
    this.edgeTargetCoord = null;
    if (this.gInteractive) this.gInteractive.replaceChildren();
    this.queueLegendUpdate();

    const coord = getPlaceCoord(placeId);
    if (!coord) {
      this.showToast('位置還不確定，名冊裡有考證說明');
      return;
    }
    this.renderInteractiveHighlight(placeId);
    if (mode === 'tap') {
      this.highlightTimer = window.setTimeout(() => {
        this.clearHighlight();
      }, 3600);
    }
  }

  clearHighlight() {
    if (this.highlightTimer !== null) {
      window.clearTimeout(this.highlightTimer);
      this.highlightTimer = null;
    }
    this.linkedPlaceId = null;
    this.edgeTargetCoord = null;
    this.edgePillBtn.hidden = true;
    if (this.gInteractive) this.gInteractive.replaceChildren();
    this.queueLegendUpdate();
  }

  private renderInteractiveHighlight(placeId: string) {
    if (!this.gInteractive) return;
    this.gInteractive.replaceChildren();
    this.queueLegendUpdate();
    const coord = getPlaceCoord(placeId);
    if (!coord) return;

    const { w: fW, h: fH } = this.getFrameSize();
    const [px, py] = project(coord[0], coord[1]);
    const scr = this.svgToScreen(px, py);
    const margin = 16;
    const inView = scr.x >= margin && scr.x <= fW - margin && scr.y >= margin && scr.y <= fH - margin;

    if (!inView) {
      this.edgeTargetCoord = coord;
      const cx = fW / 2;
      const cy = fH / 2;
      const vx = scr.x - cx;
      const vy = scr.y - cy;
      const deg = (Math.atan2(vy, vx) * 180) / Math.PI;
      const arrow = arrowForAngle(deg);
      const pillLabel = `${arrow} ${getPlaceName(placeId)}`;
      const pillW = Math.max(66, Math.min(144, pillLabel.length * 13 + 30));
      const pillH = 30;
      const halfSpanW = fW / 2 - pillW / 2 - 12;
      const halfSpanH = fH / 2 - 26;
      const tx = Math.abs(vx) > 1e-4 ? halfSpanW / Math.abs(vx) : Infinity;
      const ty = Math.abs(vy) > 1e-4 ? halfSpanH / Math.abs(vy) : Infinity;
      const t = Math.min(tx, ty);
      const baseX = Math.max(pillW / 2 + 10, Math.min(fW - pillW / 2 - 10, cx + vx * t));
      const baseY = Math.max(46, Math.min(fH - 28, cy + vy * t));

      const scale = this.getScaleCssPerSvg();
      const drawW = this.viewBox.w * scale;
      const drawH = this.viewBox.h * scale;
      const offsetX = (fW - drawW) / 2;
      const offsetY = (fH - drawH) / 2;
      const ox = this.viewBox.x * scale - offsetX;
      const oy = this.viewBox.y * scale - offsetY;
      const toScreen = (b: ScreenBox): ScreenBox => ({
        left: b.left - ox,
        top: b.top - oy,
        right: b.right - ox,
        bottom: b.bottom - oy,
      });
      const labelScreen = this.lastPlacedLabelBoxesCss.map(toScreen);
      const symScreen = this.lastSymbolBoxesCss.map(toScreen);
      const uiScreen = this.getUiBlockBoxesCss(true).map(toScreen);

      const hits = (rx: number, ry: number, blockers: ScreenBox[]) => {
        const box: ScreenBox = { left: rx - pillW / 2, top: ry - pillH / 2, right: rx + pillW / 2, bottom: ry + pillH / 2 };
        return blockers.some((b) => boxesOverlap(box, b, 4));
      };

      let ex = baseX;
      let ey = baseY;
      const isHorizEdge = Math.abs(vy) >= Math.abs(vx);
      const tangShifts = [0, -34, 34, -68, 68, -102, 102, -138, 138];
      const normShifts = [0, -24, 24, -48, 48];
      let picked = false;
      for (const strict of [true, false]) {
        const blockers = strict ? [...uiScreen, ...labelScreen, ...symScreen] : [...uiScreen, ...labelScreen];
        for (const n of normShifts) {
          for (const d of tangShifts) {
            const rawX = baseX + (isHorizEdge ? d : (vx > 0 ? -Math.abs(n) : Math.abs(n)));
            const rawY = baseY + (isHorizEdge ? (vy > 0 ? -Math.abs(n) : Math.abs(n)) : d);
            const cxCand = Math.max(pillW / 2 + 10, Math.min(fW - pillW / 2 - 10, rawX));
            const cyCand = Math.max(46, Math.min(fH - 28, rawY));
            if (!hits(cxCand, cyCand, blockers)) {
              ex = cxCand;
              ey = cyCand;
              picked = true;
              break;
            }
          }
          if (picked) break;
        }
        if (picked) break;
      }

      this.edgePillBtn.textContent = pillLabel;
      this.edgePillBtn.style.left = `${ex.toFixed(0)}px`;
      this.edgePillBtn.style.top = `${ey.toFixed(0)}px`;
      this.edgePillBtn.style.transform = 'translate(-50%, -50%)';
      this.edgePillBtn.hidden = false;
      return;
    }

    this.edgePillBtn.hidden = true;
    const nat = NATURAL_HIGHLIGHT_BY_PLACE_ID.get(placeId);
    if (nat && (nat.kind === 'river' || nat.kind === 'valley')) {
      for (const line of naturalGeometryToPaths(nat)) {
        const d = pointsToPath(line, false);
        this.gInteractive.append(
          svgEl('path', {
            d,
            class: 'jld-mention-river-glow',
              'data-map-kind': 'river-mention',
            'stroke-width': '9',
          }),
          svgEl('path', {
            d,
            class: 'jld-river-line',
            stroke: 'var(--jld-mention-accent, #9e540f)',
            'stroke-width': '2.4',
          }),
        );
      }
    }

    const motionOff = document.documentElement.dataset.motion === 'off';
    const anchor = svgEl('g', { transform: `translate(${px.toFixed(2)}, ${py.toFixed(2)})`, 'data-map-kind': 'linked' });
    const scaled = svgEl('g', {
      class: 'jld-marker-group',
      style: 'transform: scale(var(--jld-inv-zoom, 1)); transform-origin: 0 0; transform-box: view-box;',
    });

    scaled.append(
      svgEl('circle', { r: '26', fill: `url(#jld-inter-aura-${this.mode})` }),
      svgEl('circle', { r: motionOff ? '18' : '10', class: 'jld-ripple-ring' }),
    );
    if (!nat || nat.kind === 'mountain') {
      scaled.append(
        svgEl('circle', {
          r: '7.5',
          fill: 'var(--jld-mention-accent, #9e540f)',
          stroke: 'var(--jld-mention-halo, #fff5db)',
          'stroke-width': '3',
        }),
      );
    }

    const lblText = getPlaceName(placeId);
    const placeLeft = scr.x > fW * 0.72;
    const lx = placeLeft ? -14 : 14;
    const ly = scr.y > fH - 26 ? -12 : scr.y < 24 ? 14 : 5;
    const lw = Math.max(24, lblText.length * 14.5 + 4);
    const ux1 = placeLeft ? lx - lw : lx;
    scaled.append(
      svgEl('line', {
        x1: ux1.toFixed(1),
        y1: (ly + 3.8).toFixed(1),
        x2: (ux1 + lw).toFixed(1),
        y2: (ly + 3.8).toFixed(1),
        class: 'jld-mention-underline jld-mention-underline--city',
      }),
      svgEl(
        'text',
        {
          x: lx.toFixed(1),
          y: ly.toFixed(1),
          'text-anchor': placeLeft ? 'end' : 'start',
          class: 'jld-map-label jld-map-label--city jld-label-city-mentioned',
        },
        lblText,
      ),
    );

    anchor.append(scaled);
    this.gInteractive.append(anchor);
  }

  private bindInteractions() {
    if (this.mode !== 'workbench') return;

    let dragging = false;
    let startX = 0;
    let startY = 0;
    let startVb: ViewBoxRect | null = null;
    const pointers = new Map<number, { x: number; y: number }>();
    let lastPinchDist = 0;

    this.frame.addEventListener('pointerdown', (e) => {
      if ((e.target as Element).closest('button, .jld-map-legend, .jld-marker-anchor, [data-point-name], .jld-seg-group')) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.frame.setPointerCapture(e.pointerId);
      if (pointers.size === 1) {
        dragging = true;
        startX = e.clientX;
        startY = e.clientY;
        startVb = { ...this.viewBox };
        this.frame.classList.add('is-panning');
      } else if (pointers.size === 2) {
        dragging = false;
        const pts = [...pointers.values()];
        lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      }
    });

    this.frame.addEventListener('pointermove', (e) => {
      if (!pointers.has(e.pointerId)) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2) {
        const pts = [...pointers.values()];
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (lastPinchDist > 10 && dist > 10) {
          const factor = Math.max(0.85, Math.min(1.18, lastPinchDist / dist));
          lastPinchDist = dist;
          const midX = (pts[0].x + pts[1].x) / 2;
          const midY = (pts[0].y + pts[1].y) / 2;
          const ctm = this.svg.getScreenCTM();
          if (ctm) {
            const pt = this.svg.createSVGPoint();
            pt.x = midX;
            pt.y = midY;
            const sp = pt.matrixTransform(ctm.inverse());
            this.zoomAroundSvgPoint(sp.x, sp.y, factor);
          } else {
            this.zoomBy(factor);
          }
        }
        return;
      }
      if (!dragging || !startVb) return;
      const scale = this.getScaleCssPerSvg();
      const dx = (e.clientX - startX) / scale;
      const dy = (e.clientY - startY) / scale;
      this.manualZoomed = true;
      this.storyCache = null;
      if (Math.hypot(e.clientX - startX, e.clientY - startY) > 6) this.clearHighlight();
      this.applyViewBox(clampViewBox({ ...startVb, x: startVb.x - dx, y: startVb.y - dy }, this.getAspect()));
    });

    const endPtr = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      if (pointers.size < 2) lastPinchDist = 0;
      if (pointers.size === 0) {
        dragging = false;
        startVb = null;
        this.frame.classList.remove('is-panning');
      }
    };
    this.frame.addEventListener('pointerup', endPtr);
    this.frame.addEventListener('pointercancel', endPtr);

    // P2D #7：一般滾輪讓頁面自然捲動並柔和提示；唯有 Ctrl / Cmd+滾輪或雙指捏合才以游標為錨點縮放
    this.frame.addEventListener(
      'wheel',
      (e) => {
        if ((e.target as Element).closest('.jld-map-legend')) return;
        if (!(e.ctrlKey || e.metaKey)) {
          this.showToast('按住 Ctrl 再滾動可以放大縮小');
          return;
        }
        e.preventDefault();
        const factor = e.deltaY > 0 ? 1.14 : 0.88;
        const ctm = this.svg.getScreenCTM();
        if (ctm) {
          const pt = this.svg.createSVGPoint();
          pt.x = e.clientX;
          pt.y = e.clientY;
          const sp = pt.matrixTransform(ctm.inverse());
          this.zoomAroundSvgPoint(sp.x, sp.y, factor);
        } else {
          this.zoomBy(factor);
        }
      },
      { passive: false },
    );
  }

  private onResize() {
    this.storyCache = null;
    if (!this.manualZoomed) {
      if (this.mode === 'story' && this.lastStoryState) {
        this.applyViewBox(bboxToViewBox(this.storyTribe ? this.tribeCamera(this.storyTribe) : this.lastStoryState.camera, this.getAspect()));
      } else if (this.mode === 'workbench' && this.lastAppState && !this.lastAppState.selectedPlaceId) {
        const bbox =
          this.lastAppState.selectedTribeId ? this.tribeCamera(this.lastAppState.selectedTribeId) : this.lastAppState.tab === 'split' ? STAGE_BBOX[this.lastAppState.stepperStage] : DEFAULT_WORKBENCH_BBOX;
        this.applyViewBox(bboxToViewBox(bbox, this.getAspect()));
      } else {
        this.applyViewBox(clampViewBox(this.viewBox, this.getAspect()));
      }
    } else {
      this.applyViewBox(clampViewBox(this.viewBox, this.getAspect()));
    }
    this.rerenderCurrent();
  }

  private rerenderCurrent() {
    if (this.mode === 'story' && this.lastStoryState) {
      this.renderStory(this.lastStoryState, true);
    } else if (this.mode === 'workbench' && this.lastAppState) {
      this.renderWorkbench(this.lastAppState);
    }
    if (this.linkedPlaceId) {
      this.renderInteractiveHighlight(this.linkedPlaceId);
    }
  }

  private queueLegendUpdate() {
    if (this.legendFrame !== null) return;
    this.legendFrame = requestAnimationFrame(() => {
      this.legendFrame = null;
      const frame = this.frame.getBoundingClientRect();
      if (!frame.width || !frame.height) return;
      const kinds = new Set<string>();
      for (const mark of this.svg.querySelectorAll<SVGElement>('[data-map-kind]')) {
        const bounds = mark.getBoundingClientRect();
        if ((bounds.width === 0 && bounds.height === 0) ||
            bounds.right < frame.left || bounds.left > frame.right ||
            bounds.bottom < frame.top || bounds.top > frame.bottom) continue;
        let painted = true;
        for (let node: Element | null = mark; node && node !== this.svg; node = node.parentElement) {
          if (node.getAttribute('opacity') === '0.00' || node.getAttribute('opacity') === '0' ||
              node.getAttribute('fill-opacity') === '0.00') {
            painted = false;
            break;
          }
        }
        if (painted) mark.dataset.mapKind?.split(' ').forEach((kind) => kinds.add(kind));
      }
      if (!this.edgePillBtn.hidden) kinds.add('edge');
      const showTerritoryNote = (this.lastStoryState?.scene === 17 || this.lastAppState?.tab === 'split' || this.lastAppState?.tab === 'taken') &&
        [...kinds].some((kind) => kind.startsWith('territory'));
      const signature = `${[...kinds].sort().join('|')}:${showTerritoryNote}`;
      if (this.legendSignature === signature) return;
      this.legendSignature = signature;
      const rows = legendRows(kinds);
      if (showTerritoryNote) {
        this.legendBody.replaceChildren(...rows, el('p', { className: 'jld-legend-note' },
          '上了顏色表示經文記的分地，不代表當時已經完全取得'));
      } else {
        this.legendBody.replaceChildren(...rows);
      }
    });
  }

  private addClusterPointNames(point: SVGGElement, names: string[]) {
    if (names.length) point.dataset.clusterNames = names.join('、');
  }

  private appendStoryMentionClusters(
    placeIds: readonly string[],
    markers: SVGGElement,
    occupied: ScreenBox[],
    blockers: ScreenBox[],
    bounds: LabelLayoutBounds,
    scale: number,
    placedLeaders: Seg2D[] = [],
  ) {
    const anchors = Array.from(markers.children).flatMap((node) => {
      if (!(node instanceof SVGElement)) return [];
      const id = node.dataset.placeId ?? node.dataset.pointId;
      const coordinates = id ? getPlaceCoord(id) : null;
      return id && coordinates ? [{ node, id, center: project(...coordinates), names: [] as string[] }] : [];
    });
    const drawn = new Set(anchors.map((anchor) => anchor.id));
    for (const id of new Set(placeIds)) {
      if (drawn.has(id) || NATURAL_BY_PLACE_ID.has(id) || isRegionLabelPlace(id)) continue;
      const coordinates = getPlaceCoord(id);
      if (!coordinates) continue;
      const [x, y] = project(...coordinates);
      if (x * scale < bounds.minX || x * scale > bounds.maxX || y * scale < bounds.minY || y * scale > bounds.maxY) continue;

      let nearest: (typeof anchors)[number] | undefined;
      let distanceCss = Infinity;
      for (const anchor of anchors) {
        if (anchor.names.length >= 3) continue;
        const deltaCss = Math.hypot((x - anchor.center[0]) * scale, (y - anchor.center[1]) * scale);
        if (deltaCss <= 12 && deltaCss < distanceCss) {
          nearest = anchor;
          distanceCss = deltaCss;
        }
      }
      if (!nearest) continue;
      const name = getPlaceName(id);
      if (!nearest.names.includes(name) && !nearest.node.dataset.pointName?.split('／').includes(name) &&
          !nearest.node.dataset.clusterNames?.split('、').includes(name)) nearest.names.push(name);
    }

    const occWithLeaders = [...occupied];
    for (const { node, center: [x, y], names } of anchors) {
      if (!names.length) continue;
      const capped = names.slice(0, 3);
      node.dataset.clusterNames = [node.dataset.clusterNames, ...capped].filter(Boolean).join('、');
      const slot = pickClusterBadgeOffset(x * scale, y * scale, occWithLeaders, blockers, bounds);
      if (!slot || placedLeaders.some((seg) => segmentIntersectsBox(seg, slot.box, 2))) continue;
      occWithLeaders.push(slot.box);
      occupied.push(slot.box);
      markers.append(buildClusterBadge(x, y, slot.dx, slot.dy, capped));
    }
  }

  private hidePointInfo() {
    this.pinnedPoint = null;
    this.pointInfo.hidden = true;
  }

  private bindPointDescriptions() {
    const points = this.dynamicLayer.querySelectorAll<SVGElement>('[data-point-name]');
    for (const point of points) {
      const name = point.dataset.pointName?.trim();
      if (!name) continue;
      const kinds = point.dataset.pointKinds?.split(' ') ?? [];
      const descriptions = kinds.map(legendText).filter(Boolean);
      if (point.querySelector('.jld-mention-ring')) descriptions.push(legendText('mentioned'));
      if (point.querySelector('.jld-selected-ring')) descriptions.push(legendText('selected'));
      const description = [...new Set(descriptions)].join(' · ');
      const grouped = point.dataset.clusterNames;
      const alternatives = point.classList.contains('is-static') && kinds.includes('city-multi')
        ? GEOM.places[point.dataset.placeId ?? '']?.alternatives?.map((site) => site.label).filter(Boolean)
        : undefined;
      const otherSites = alternatives?.length ? `另一說：${alternatives.join('、')}` : null;
      const details = [description, otherSites, grouped].filter(Boolean).join(' · ');
      point.setAttribute('aria-label', details ? `${name}（${details}）` : name);
      const show = () => {
        const frame = this.frame.getBoundingClientRect();
        const rect = (point.querySelector('.jld-marker-body') ?? point).getBoundingClientRect();
        this.pointInfo.replaceChildren(el('strong', null, name), details && el('span', null, details));
        this.pointInfo.hidden = false;
        const width = this.pointInfo.offsetWidth;
        const height = this.pointInfo.offsetHeight;
        this.pointInfo.style.left = `${Math.max(6, Math.min(frame.width - width - 6, rect.left + rect.width / 2 - frame.left - width / 2))}px`;
        const above = rect.top - frame.top - height - 9;
        this.pointInfo.style.top = `${Math.max(6, Math.min(frame.height - height - 6, above >= 6 ? above : rect.bottom - frame.top + 9))}px`;
      };
      point.addEventListener('pointerenter', (event) => {
        if (event.pointerType !== 'touch' && !this.pinnedPoint) show();
      });
      point.addEventListener('pointerleave', () => {
        if (!this.pinnedPoint) this.pointInfo.hidden = true;
      });
      point.addEventListener('focus', () => {
        if (point.matches(':focus-visible') && !this.pinnedPoint) show();
      });
      point.addEventListener('blur', () => {
        if (!this.pinnedPoint) this.pointInfo.hidden = true;
      });
      // Existing map buttons open the corresponding place card.
      if (point.getAttribute('role') !== 'button') {
        point.setAttribute('tabindex', '0');
        point.setAttribute('role', 'button');
        point.removeAttribute('aria-hidden');
        const toggle = () => {
          if (this.pinnedPoint === point) this.hidePointInfo();
          else {
            this.pinnedPoint = point;
            show();
          }
        };
        point.addEventListener('click', (event) => {
          event.stopPropagation();
          toggle();
        });
        point.addEventListener('keydown', (event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            event.stopPropagation();
            toggle();
          }
        });
      }
    }
  }

  private avoidLegendOverlap(
    occupiedBoxesCss: ScreenBox[],
    vb: ViewBoxRect = this.viewBox,
    strictAuto?: { drawnTribeIds?: readonly string[]; extraBoxesCss?: readonly ScreenBox[] },
  ) {
    const mobile = window.innerWidth < 1024;
    const collapsed = this.userLegendCollapsed ?? mobile;
    const { legendBox } = this;
    legendBox.classList.toggle('is-collapsed', collapsed);
    legendBox.classList.remove('is-right', 'is-narrow');
    legendBox.style.removeProperty('top');
    legendBox.style.removeProperty('bottom');
    legendBox.style.removeProperty('--legend-width');
    legendBox.style.removeProperty('--legend-limit');

    if (!collapsed) {
      legendBox.classList.add('is-measuring');
      const frame = this.frame.getBoundingClientRect();
      const scale = this.getScaleCssPerSvg(vb);
      const blockers = [
        ...occupiedBoxesCss,
        ...(strictAuto?.extraBoxesCss ?? []),
        ...this.getUiBlockBoxesCss(false, vb, false),
      ];
      const sizes = mobile ? [[290, 155], [225, 94], [185, 62]] : [[414, 158], [340, 122], [240, 104], [207, 65]];
      const surveyorsMoving = this.lastStoryState?.scene === 7 || this.lastStoryState?.scene === 9;
      const topPositions: Array<number | null> = [Math.floor(frame.height * 0.36), Math.floor(frame.height * 0.62)];
      topPositions.unshift(...(surveyorsMoving ? [54, null] : [null, 54]));
      const requireOpenSea = this.userLegendCollapsed === null && !mobile && Boolean(strictAuto);
      const medRing = WATER_POLYS_SVG[0]?.pts ?? [];
      const drawnTribes = strictAuto?.drawnTribeIds ?? [];
      const invScale = 1 / Math.max(0.05, scale);
      let placed = false;
      for (const [width, height] of sizes) {
        legendBox.classList.toggle('is-narrow', mobile || width < 300);
        legendBox.style.setProperty('--legend-width', `${width}px`);
        legendBox.style.setProperty('--legend-limit', `${height}px`);
        for (const top of topPositions) {
          if (top !== null && top + height + 50 > frame.height) continue;
          legendBox.style.top = top === null ? '' : `${top}px`;
          legendBox.style.bottom = top === null ? '' : 'auto';
          for (const right of [false, true]) {
            legendBox.classList.toggle('is-right', right);
            const box = this.domRectToLayoutCss(legendBox.getBoundingClientRect(), frame, scale, vb);
            if (!box || blockers.some((occupied) => boxesOverlap(box, occupied, 5))) continue;
            if (requireOpenSea) {
              const padSvg = 4 * invScale;
              const minSvgX = box.left * invScale - padSvg;
              const maxSvgX = box.right * invScale + padSvg;
              const minSvgY = box.top * invScale - padSvg;
              const maxSvgY = box.bottom * invScale + padSvg;
              let clearOfLand = true;
              outerSea: for (let ix = 0; ix <= 3; ix++) {
                const sx = minSvgX + ((maxSvgX - minSvgX) * ix) / 3;
                for (let iy = 0; iy <= 3; iy++) {
                  const sy = minSvgY + ((maxSvgY - minSvgY) * iy) / 3;
                  if (
                    (medRing.length > 0 && !pointInRingSvg(sx, sy, medRing)) ||
                    pointInRingSvg(sx, sy, WEST_BANK_POLY_SVG) ||
                    pointInRingSvg(sx, sy, EAST_BANK_POLY_SVG) ||
                    drawnTribes.some((tid) => isInsideTribeTerritorySvg(tid, sx, sy))
                  ) {
                    clearOfLand = false;
                    break outerSea;
                  }
                }
              }
              if (!clearOfLand) continue;
            }
            placed = true;
            break;
          }
          if (placed) break;
        }
        if (placed) break;
      }
      if (!placed) {
        legendBox.style.removeProperty('top');
        legendBox.style.removeProperty('bottom');
        legendBox.classList.remove('is-right');
        legendBox.classList.toggle('is-collapsed', this.userLegendCollapsed === null);
      }
    }
    this.syncLegendToggleLabel();
  }

  private svgToScreen(px: number, py: number): { x: number; y: number } {
    const frameR = this.frame.getBoundingClientRect();
    const scale = this.getScaleCssPerSvg();
    const drawW = this.viewBox.w * scale;
    const drawH = this.viewBox.h * scale;
    const offsetX = (frameR.width - drawW) / 2;
    const offsetY = (frameR.height - drawH) / 2;
    return {
      x: offsetX + (px - this.viewBox.x) * scale,
      y: offsetY + (py - this.viewBox.y) * scale,
    };
  }

  private makeSymbolBox(px: number, py: number, scale: number, leftExt: number, topExt: number, rightExt: number, bottomExt: number): ScreenBox {
    const cx = px * scale;
    const cy = py * scale;
    return { left: cx - leftExt, top: cy - topExt, right: cx + rightExt, bottom: cy + bottomExt };
  }

  /**
   * 10.1 自然水系、地形、山地與區域標籤層（全站 21 幕與三分頁樣式 100% 一致；提及地以底線與柔光標示）。
   */
  private renderNaturalLayer(opts: {
    gHydro: SVGGElement;
    gMarkers: SVGGElement;
    labels: LabelCandidate[];
    symbolBoxesCss: ScreenBox[];
    uiBlocksCss: ScreenBox[];
    scale: number;
    isMobile: boolean;
    mentionedNatIds: Set<string>;
    mentionedPlaceIds: Set<string>;
    selectedPlaceId: string | null;
    interactive: boolean;
    dimWater?: boolean;
  }) {
    const {
      gHydro,
      gMarkers,
      labels,
      symbolBoxesCss,
      uiBlocksCss,
      scale,
      isMobile,
      mentionedNatIds,
      mentionedPlaceIds,
      selectedPlaceId,
      interactive,
      dimWater,
    } = opts;
    const vb = this.targetViewBox ?? this.viewBox;
    const lodTier: 'overview' | 'regional' | 'zoomed' =
      vb.w > 220 ? 'overview' : vb.w >= 95 ? 'regional' : 'zoomed';
    const waterAlpha = dimWater ? 0.72 : 1;

    // 1. 河流與谷地線條 + 標籤（線寬全站不變，提及僅在底下襯柔和琥珀光帶）
    for (const [id, nat] of Object.entries(GEOM.natural)) {
      if (nat.kind !== 'river' && nat.kind !== 'valley') continue;
      if (nat.geometry.type === 'Point') {
        const pt = nat.geometry.coordinates as [number, number];
        const [px, py] = project(pt[0], pt[1]);
        const isSel = nat.placeIds.includes(selectedPlaceId ?? '');
        const isMentioned = mentionedNatIds.has(id) || isSel;
        const showThis = isMentioned || lodTier === 'zoomed' || (lodTier === 'regional' && REGIONAL_NATURAL_IDS.has(id));
        if (showThis) {
          labels.push({
            id: `nat-lbl-${id}`,
            text: nat.name,
            x: px,
            y: py,
            priority: isSel ? 1 : isMentioned ? 3 : 5,
            variant: 'valley',
            centerAnchor: true,
            mentioned: isMentioned,
            opacity: isMentioned ? 1 : 0.85,
          });
        }
        continue;
      }

      const lines = naturalGeometryToPaths(nat);
      if (!lines.length) continue;

      if (!nat.biblical) {
        for (const line of lines) {
          gHydro.append(svgEl('path', { d: pointsToPath(line, false), class: 'jld-water-silent', 'data-map-kind': 'river' }));
        }
        continue;
      }

      const isMentioned = mentionedNatIds.has(id) || nat.placeIds.includes(selectedPlaceId ?? '');
      const isMajor = id === 'jordan' || id === 'arnon' || id === 'arish';
      const isValley = nat.kind === 'valley';
      const strokeColor = isValley
        ? 'var(--jld-valley-line, #527687)'
        : isMajor
          ? 'var(--jld-river-major, #2f6b8a)'
          : 'var(--jld-river-minor, #3d738f)';
      const strokeWNum = isMajor ? 1.8 : isValley ? 1.3 : 1.4;
      const strokeOp = isMentioned ? '0.96' : (0.82 * waterAlpha).toFixed(2);

      for (const line of lines) {
        const d = pointsToPath(line, false);
        if (isMentioned) {
          let highlightPath = d;
          if (id === 'kishon' && this.lastStoryState?.scene === 12 && !interactive) {
            const [lon, lat] = getPlaceCoord('place-jokneam') ?? nat.label;
            const near = line.filter(([x, y]) => Math.hypot((x - lon) * 0.85, y - lat) <= 0.038);
            highlightPath = near.length > 1 ? pointsToPath(near, false) : '';
          }
          if (highlightPath) gHydro.append(
            svgEl('path', {
              d: highlightPath,
              'data-highlight-water': id,
              class: 'jld-mention-river-glow',
              'data-map-kind': 'river-mention',
              'stroke-width': String(strokeWNum + 5),
            }),
          );
        }
        gHydro.append(
          svgEl('path', {
            d,
            class: 'jld-river-line',
            'data-map-kind': isValley ? 'valley' : 'river',
            stroke: strokeColor,
            'stroke-width': String(strokeWNum),
            'stroke-opacity': strokeOp,
            'stroke-dasharray': isValley ? '5 4' : null,
          }),
        );
      }

      const showLabel =
        isMentioned ||
        MAJOR_NATURAL_IDS.has(id) ||
        (lodTier === 'regional' && REGIONAL_NATURAL_IDS.has(id)) ||
        lodTier === 'zoomed';
      if (!showLabel) continue;

      const anchorPt = pickVisibleLinePoint(lines, vb, nat.label, id === 'jordan');
      if (!anchorPt) continue;

      let altAnchorsSvg: Array<[number, number]> | undefined;
      if (id === 'jordan') {
        const minY = vb.y + vb.h * 0.14;
        const maxY = vb.y + vb.h * 0.86;
        const vis: Array<[number, number]> = [];
        for (const line of lines) {
          for (const [lon, lat] of line) {
            const [px, py] = project(lon, lat);
            if (px >= vb.x + 12 && px <= vb.x + vb.w - 12 && py >= minY && py <= maxY) {
              vis.push([px, py]);
            }
          }
        }
        if (vis.length >= 2) {
          const sampled: Array<[number, number]> = [];
          for (const t of [0.2, 0.35, 0.65, 0.8, 0.1, 0.9]) {
            const pt = vis[Math.min(vis.length - 1, Math.floor(t * vis.length))];
            if (Math.hypot(pt[0] - anchorPt[0], pt[1] - anchorPt[1]) >= 20 &&
                !sampled.some((q) => Math.hypot(q[0] - pt[0], q[1] - pt[1]) < 20)) {
              sampled.push(pt);
            }
          }
          if (sampled.length) altAnchorsSvg = sampled;
        }
      }

      labels.push({
        id: `nat-lbl-${id}`,
        text: nat.name,
        x: anchorPt[0],
        y: anchorPt[1],
        altAnchorsSvg,
        priority: 3,
        variant: id === 'jordan' ? 'water-major' : isValley ? 'valley' : 'water',
        centerAnchor: true,
        vertical: id === 'jordan',
        allowCrossBank: id === 'jordan',
        staysInPlace: id === 'arnon' || id === 'jabbok' || id === 'zered' || id === 'kanah',
        mentioned: isMentioned,
        opacity: isMentioned ? 1 : 0.9 * waterAlpha,
      });
    }

    // 2. 海與湖名稱
    for (const id of ['mediterranean', 'galilee', 'dead-sea']) {
      const nat = GEOM.natural[id];
      if (!nat?.waterMask?.length) continue;
      const isMentioned = mentionedNatIds.has(id) || nat.placeIds.includes(selectedPlaceId ?? '');

      const pt = id === 'mediterranean'
        ? pickSeaLabelPoint(nat.waterMask, vb, scale)
        : pickLakeCenterPoint(nat.waterMask, vb, scale);
      if (!pt) continue;

      labels.push({
        id: `nat-sea-${id}`,
        text: nat.name,
        x: pt[0],
        y: pt[1],
        priority: 3,
        variant: 'water-major',
        centerAnchor: true,
        vertical: id === 'dead-sea',
        mentioned: isMentioned,
        opacity: isMentioned ? 1 : 0.92 * waterAlpha,
        staysInPlace: true,
        allowOnWater: true,
      });
    }

    // 3. 山脈／山地符號與標籤
    for (const [id, nat] of Object.entries(GEOM.natural)) {
      const placeId = nat.placeIds[0] ?? id;
      if (nat.kind !== 'mountain' || isRegionLabelPlace(placeId)) continue;
      const isMentioned = mentionedNatIds.has(id) || nat.placeIds.includes(selectedPlaceId ?? '');
      const isSel = selectedPlaceId === placeId;
      const showThis = isMentioned || isSel || MAJOR_NATURAL_IDS.has(id) || lodTier !== 'overview';
      if (!showThis) continue;

      const [px, py] = project(nat.label[0], nat.label[1]);
      if (px < vb.x + 10 || px > vb.x + vb.w - 10 || py < vb.y + 10 || py > vb.y + vb.h - 10) continue;

      const isMajorMtn = MAJOR_NATURAL_IDS.has(id);
      const rHalf = isSel || isMentioned ? 15.5 : isMajorMtn ? 8 : 7;
      const symBox = this.makeSymbolBox(px, py, scale, rHalf, rHalf, rHalf, rHalf);
      const markerEl = createMountainMarker({
        x: px,
        y: py,
        major: isMajorMtn,
        selected: isSel,
        mentioned: isMentioned,
        isMobile,
        clickable: interactive,
        placeId: interactive ? placeId : undefined,
        ariaLabel: nat.name,
        onClick: interactive ? () => this.callbacks.onSelectPlace?.(placeId, nat.name) : undefined,
      });

      if (isSel || isMentioned) {
        if (!uiBlocksCss.some((u) => boxesOverlap(symBox, u, 3)) && !symbolBoxesCss.some((b) => boxesOverlap(symBox, b, 2))) {
          gMarkers.append(markerEl);
          symbolBoxesCss.push(symBox);
          labels.push({
            id: `nat-mtn-${id}`,
            text: nat.name,
            x: px,
            y: py,
            priority: isSel ? 1 : 3,
            variant: 'mtn',
            mentioned: isMentioned,
            symbolRadiusCss: 15,
          });
        }
      } else {
        labels.push({
          id: `nat-mtn-${id}`,
          text: nat.name,
          x: px,
          y: py,
          priority: 5,
          variant: 'mtn',
          symbolRadiusCss: isMajorMtn ? 7.5 : 6.5,
          attachedSymbol: { el: markerEl, rCss: rHalf + 0.5 },
        });
      }
    }

    // 4. 地區／曠野／平原純文字標籤
    for (const [pid, gp] of Object.entries(GEOM.places)) {
      if (!gp.placed || gp.lon === null || gp.lat === null) continue;
      if (!isRegionLabelPlace(pid)) continue;
      const isMentioned = mentionedPlaceIds.has(pid) || selectedPlaceId === pid;
      if (!isMentioned && lodTier === 'overview' && !['place-bashan', 'place-gilead', 'place-negeb', 'place-philistia', 'place-moab-land'].includes(pid)) {
        continue;
      }
      const [px, py] = project(gp.lon, gp.lat);
      if (px < vb.x + 18 || px > vb.x + vb.w - 18 || py < vb.y + 18 || py > vb.y + vb.h - 18) continue;

      labels.push({
        id: `nat-reg-${pid}`,
        text: gp.name,
        x: px,
        y: py,
        priority: selectedPlaceId === pid ? 1 : isMentioned ? 4 : 5,
        variant: 'region',
        centerAnchor: true,
        mentioned: isMentioned,
        opacity: isMentioned ? 0.94 : 0.72 * waterAlpha,
      });
    }
  }

  /**
   * 繪製支派填色／光暈＋界段；聚落小點延後到標籤放置完成後才繪製，確保零重疊。
   */
  private drawTribeTerritory(opts: {
    id: string;
    gFillsHalos: SVGGElement;
    gBoundaries: SVGGElement;
    labels: LabelCandidate[];
    pendingDots: SettlementDot[];
    pendingGapEnds?: PendingGapEnd[];
    fillOpacity: number;
    strokeOpacity: number;
    showName: boolean;
    lotNum?: number | null;
    forceNeutral?: boolean;
    labelPriority?: 0 | 1 | 2 | 3 | 4 | 5 | 6;
    labelShiftLat?: number;
    scale: number;
    interactive?: boolean;
    isSelectedTribe?: boolean;
    contextDim?: boolean;
    suppressLines?: boolean;
    suppressLineIds?: Set<string>;
    suppressDots?: boolean;
  }): { fillPath: SVGPathElement | null; haloG: SVGGElement | null; boundaryG: SVGGElement } | void {
    const {
      id,
      gFillsHalos,
      gBoundaries,
      labels,
      pendingDots,
      pendingGapEnds,
      fillOpacity,
      strokeOpacity,
      showName,
      lotNum = null,
      forceNeutral = false,
      labelPriority,
      labelShiftLat = 0,
      scale,
      interactive = false,
      isSelectedTribe = false,
      suppressLineIds,
    } = opts;

    const t = GEOM.tribes[id];
    const st = TRIBE_STYLES[id];
    if (!t || !st) return;

    const fill = forceNeutral ? '#6e7787' : st.fill;
    const stroke = forceNeutral
      ? 'var(--jld-neutral-stroke, #3e4249)'
      : isSelectedTribe
        ? 'var(--jld-select, #b53426)'
        : `var(--jld-t-${st.cssKey}-stroke, ${st.stroke})`;
    const fillData = GEOM.fills[id];
    const scene = interactive ? 0 : this.lastStoryState?.scene ?? 0;
    const territoryKind = isSelectedTribe ? 'territory-selected' : opts.contextDim ? 'territory-context' : forceNeutral
      ? scene < 8 ? 'territory-unassigned' : scene < 10 ? 'territory-seven' : 'territory-pending'
      : scene >= 6 && scene <= 17
        ? lotNum ? 'territory-revealed' : 'territory-early'
        : 'territory';

    const bankKey = EAST_BANK_TRIBES.has(id) ? 'east' : 'west';
    const bankClipAttr = this.hasBankClips ? `url(#jld-bank-clip-${this.mode}-${bankKey})` : undefined;
    const isDark = document.documentElement.dataset.theme === 'dark';
    const haloCap = isDark ? 0.22 : 0.26;

    let polyRef: SVGPathElement | null = null;
    let haloRef: SVGGElement | null = null;

    if (fillData && fillData.coordinates?.length > 0 && t.kind === 'polygon') {
      const fillWrap = svgEl('g', { 'clip-path': bankClipAttr });
      const polyEl = svgEl('path', {
        d: multiPolygonToPath(fillData.coordinates),
        'data-map-kind': territoryKind,
        fill,
        'fill-opacity': Math.min(0.44, fillOpacity).toFixed(2),
        'fill-rule': 'evenodd',
        stroke: 'none',
        mask: `url(#jld-fill-mask-${this.mode}-${id})`,
        style: interactive ? 'cursor: pointer;' : undefined,
      });
      if (interactive) {
        polyEl.addEventListener('click', () => this.callbacks.onSelectTribe?.(id, st.name));
      }
      polyRef = polyEl;
      fillWrap.append(polyEl);
      gFillsHalos.append(fillWrap);
    } else if (t.kind === 'cluster' && t.halo?.centers?.length) {
      // 10.4 城點光暈裝於支派容器內，固定 <= 0.26（暗色 0.22），絕不蓋住河線與界線
      const gradKey = forceNeutral ? 'neutral' : id;
      const bankWrap = svgEl('g', { 'clip-path': bankClipAttr });
      const groupOp = Math.max(0.08, Math.min(haloCap, fillOpacity * 1.1));
      const haloGroup = svgEl('g', {
        opacity: groupOp.toFixed(2),
        'clip-path': t.halo.mask?.length ? `url(#jld-halo-clip-${this.mode}-${id})` : undefined,
        style: `isolation: isolate;${interactive ? ' cursor: pointer;' : ''}`,
      });
      if (interactive) {
        haloGroup.addEventListener('click', () => this.callbacks.onSelectTribe?.(id, st.name));
      }
      haloRef = haloGroup;
      for (const [lon, lat] of t.halo.centers) {
        const [px, py] = project(lon, lat);
        const rSvg = metersToSvgRadius(lon, lat, t.halo.radiusM || 13000);
        haloGroup.append(
          svgEl('circle', {
            cx: px.toFixed(2),
            cy: py.toFixed(2),
            r: rSvg.toFixed(2),
            fill: `url(#jld-halo-${this.mode}-${gradKey})`,
            'data-map-kind': `${territoryKind} settlement-halo`,
          }),
        );
      }
      bankWrap.append(haloGroup);
      gFillsHalos.append(bankWrap);

      const dotOp = Math.max(0.25, Math.min(0.95, strokeOpacity)).toFixed(2);
      if (!opts.suppressDots) {
        const localSeen: Array<{ x: number; y: number }> = [];
        for (const placeId of [...(t.cityIds ?? []), ...(t.placeIds ?? [])]) {
          const point = getPlaceCoord(placeId);
          if (!point) continue;
          const [px, py] = project(point[0], point[1]);
          const cx = px * scale;
          const cy = py * scale;
          if (localSeen.some((o) => Math.hypot(o.x - cx, o.y - cy) < 16)) continue;
          localSeen.push({ x: cx, y: cy });
          pendingDots.push({
            px,
            py,
            fill,
            opacity: dotOp,
            placeId,
          });
        }
      }
    }

    const boundaryWrap = svgEl('g', { 'data-tribe-boundary': id });
    const parts = opts.suppressLines ? [] : PARTS_BY_TRIBE.get(id) ?? [];
    const baseStrokeW = isSelectedTribe ? 3.0 : forceNeutral ? 1.8 : fillOpacity <= 0.11 ? 1.7 : 2.2;
    const useCasing = strokeOpacity >= 0.45 && !forceNeutral;
    for (const part of parts) {
      if (suppressLineIds?.has(part.id)) continue;
      const selectedBoundary = this.lastAppState?.selectedSegmentId;
      const coastEstimate = part.id === 'seg-asher-sea/coast';
      const reubenShore = part.id === 'seg-reuben-jordan/east-shore';
      const segmentActive = interactive && (coastEstimate && selectedBoundary === 'seg-asher-sea' || reubenShore && selectedBoundary === 'seg-reuben-jordan');
      const isDashed = part.drawing === 'dashed' || coastEstimate;
      const coords = part.coords;
      const southBay = part.id === 'seg-judah-salt/west-shore';
      const reaches: [number, number][][] = [[]];
      for (let i = 0; i < coords.length; i++) {
        if (southBay && i > 0 && Math.abs(coords[i][0] - coords[i - 1][0]) > 0.045 &&
            Math.abs(coords[i][1] - coords[i - 1][1]) < 0.003) reaches.push([]);
        reaches.at(-1)!.push(coords[i]);
      }
      const dStr = reaches.filter(reach => reach.length > 1).map(reach => pointsToPath(reach, false)).join(' ');
      if (useCasing && !coastEstimate) {
        boundaryWrap.append(
          svgEl('path', {
            d: dStr,
            class: 'jld-boundary-casing',
            'stroke-width': (baseStrokeW + 1.5).toFixed(1),
            'stroke-opacity': Math.min(0.84, strokeOpacity * 0.72).toFixed(2),
            'stroke-dasharray': isDashed ? '7 5' : null,
          }),
        );
      }
      const segLine = svgEl('path', {
        d: dStr,
        fill: 'none',
        stroke: segmentActive ? 'var(--jld-select)' : stroke,
        'data-boundary-part': part.id,
        'data-map-kind': `${coastEstimate ? 'boundary-estimate' : isDashed ? 'boundary-dashed' : 'boundary-solid'}${reubenShore ? ' reuben-shore' : ''}${isSelectedTribe || segmentActive ? ' boundary-selected' : ''}`,
        'stroke-width': String(baseStrokeW + (segmentActive ? 2 : 0)),
        'stroke-opacity': (coastEstimate ? strokeOpacity * 0.56 : strokeOpacity).toFixed(2),
        'stroke-dasharray': isDashed ? '7 5' : null,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
        'vector-effect': 'non-scaling-stroke',
        style: interactive ? 'cursor: pointer;' : 'pointer-events: none;',
        ...(interactive && (coastEstimate || reubenShore) ? {
          'data-segment-id': coastEstimate ? 'seg-asher-sea' : 'seg-reuben-jordan',
          tabindex: 0, role: 'button', 'aria-label': coastEstimate ? '亞設的海岸' : '流便地業的西緣',
        } : {}),
      });
      if (interactive) {
        segLine.addEventListener('click', (e) => {
          e.stopPropagation();
          if (coastEstimate || reubenShore) {
            this.callbacks.onSelectSegment?.(coastEstimate ? 'seg-asher-sea' : 'seg-reuben-jordan', coastEstimate ? '亞設的海岸' : '流便地業的西緣');
          } else this.callbacks.onSelectTribe?.(id, st.name);
        });
        segLine.addEventListener('keydown', e => {
          if ((e.key === 'Enter' || e.key === ' ') && segLine.hasAttribute('data-segment-id')) {
            e.preventDefault();
            segLine.dispatchEvent(new MouseEvent('click', { bubbles: true }));
          }
        });
      }
      if (segmentActive) {
        const anchor = pickVisibleLinePoint([part.coords], this.viewBox, part.coords[0], false);
        if (anchor) labels.push({ id: `sel-${selectedBoundary}`, text: segLine.getAttribute('aria-label')!, x: anchor[0], y: anchor[1],
          variant: 'selected', priority: 1, allowLeader: true, symbolRadiusCss: 4 });
      }
      boundaryWrap.append(segLine);
    }
    if (!forceNeutral && !opts.suppressLines) {
      for (const gapPt of OPEN_GAP_ENDS_BY_TRIBE.get(id) ?? []) {
        if (suppressLineIds?.has(gapPt.partId)) continue;
        const [gx, gy] = project(gapPt.lon, gapPt.lat);
        if (pendingGapEnds) {
          pendingGapEnds.push({ px: gx, py: gy, stroke, opacity: strokeOpacity, targetGroup: boundaryWrap });
        } else {
          boundaryWrap.append(renderGapEndCapSvg(gx, gy, stroke, strokeOpacity));
        }
      }
    }
    gBoundaries.append(boundaryWrap);

    if (showName && t.label) {
      const activeVb = this.targetViewBox ?? this.viewBox;
      const padSvg = 10 / Math.max(0.05, scale);
      const inActiveVb = (pt: readonly [number, number]) =>
        pt[0] >= activeVb.x + padSvg &&
        pt[0] <= activeVb.x + activeVb.w - padSvg &&
        pt[1] >= activeVb.y + padSvg &&
        pt[1] <= activeVb.y + activeVb.h - padSvg;

      const shiftedRaw = project(t.label[0], t.label[1] + labelShiftLat);
      const shiftedValid = isInsideTribeTerritorySvg(id, shiftedRaw[0], shiftedRaw[1]) ? shiftedRaw : null;
      const allAnchors = TERRITORY_ANCHORS_SVG.get(id) ?? [];
      const rawOrderedAnchors: Array<[number, number]> = [];
      if (shiftedValid && inActiveVb(shiftedValid)) rawOrderedAnchors.push(shiftedValid);
      for (const a of allAnchors) {
        if (inActiveVb(a) && !rawOrderedAnchors.some((q) => Math.hypot(q[0] - a[0], q[1] - a[1]) < 4)) {
          rawOrderedAnchors.push(a);
        }
      }
      const isMobileViewport = window.innerWidth < 1024;
      const isS17Mobile = scene === 17 && isMobileViewport && !this.storyTribe;
      const anchorMaxX =
        id === 'allot-asher' && isMobileViewport && !this.storyTribe
          ? project(isS17Mobile ? 35.34 : 35.26, 33.0)[0]
          : id === 'allot-zebulun' && isS17Mobile
            ? project(35.34, 32.7)[0]
            : Infinity;
      const anchorMinX =
        id === 'allot-issachar' && isS17Mobile
          ? project(35.37, 32.56)[0]
          : id === 'allot-naphtali' && isS17Mobile
            ? project(35.36, 33.0)[0]
            : -Infinity;
      const asherNorthMaxY = id === 'allot-asher' && isS17Mobile ? project(35.2, 32.88)[1] : Infinity;
      const filteredAnchors =
        anchorMaxX < Infinity || anchorMinX > -Infinity || asherNorthMaxY < Infinity
          ? rawOrderedAnchors.filter(([ax, ay]) => ax <= anchorMaxX && ax >= anchorMinX && ay <= asherNorthMaxY)
          : rawOrderedAnchors;
      const orderedAnchors = filteredAnchors.length ? filteredAnchors : rawOrderedAnchors;
      if (orderedAnchors.length > 0) {
        const [lx, ly] = orderedAnchors[0];
        const mustShowTribe = Boolean(lotNum) || (labelPriority ?? 2) <= 2;
        labels.push({
          id: `lbl-${id}`,
          text: st.name.replace(/（.+）/, ''),
          subBadge: lotNum ? `第${['一', '二', '三', '四', '五', '六', '七'][lotNum - 1]}鬮` : undefined,
          x: lx,
          y: ly,
          priority:
            labelPriority === 0
              ? 0
              : isS17Mobile
                ? (id === 'allot-asher' || id === 'allot-naphtali'
                    ? 1
                    : id === 'allot-zebulun' || id === 'allot-issachar'
                      ? 2
                      : 1)
                : scene === 17 && id === 'allot-naphtali'
                  ? 1
                  : scene === 17 && lotNum
                    ? 2
                    : labelPriority ?? 2,
          variant: 'tribe',
          centerAnchor: true,
          allowLeader: (scene === 2 && showName) || (scene >= 10 && scene <= 16 && labelPriority === 0),
          mustPlace: mustShowTribe,
          altAnchorsSvg: orderedAnchors.slice(1),
          containsCenterSvg: (sx, sy) =>
            sx <= anchorMaxX &&
            sx >= anchorMinX &&
            isInsideTribeTerritorySvg(id, sx, sy) &&
            isInsideTribeTerritorySvg(id, sx + 8, sy) &&
            isInsideTribeTerritorySvg(id, sx - 8, sy) &&
            isInsideTribeTerritorySvg(id, sx, sy + 8) &&
            isInsideTribeTerritorySvg(id, sx, sy - 8),
          allowCalloutBoxSvg: (minX, minY, maxX, maxY) =>
            isTribeCalloutBoxAllowedSvg(id, minX, minY, maxX, maxY),
          preferredCalloutAnglesDeg: PREFERRED_CALLOUT_ANGLES[id],
          opacity: Math.max(0.7, Math.min(1, fillOpacity * 2.6)),
        });
      }
    }
    return { fillPath: polyRef, haloG: haloRef, boundaryG: boundaryWrap };
  }

  /** 將所有聚落背景點在最後繪入 #layer-markers，避開符號、勘地人、標籤與 UI 浮層。 */
  private flushClusterDots(
    pendingDots: SettlementDot[],
    gMarkers: SVGGElement,
    allOccupiedCss: ScreenBox[],
    uiBlocksCss: ScreenBox[],
    scale: number,
    isMobile: boolean,
    vb: ViewBoxRect = this.viewBox,
    placedLeaders: Seg2D[] = [],
  ) {
    const dotR = isMobile ? 5.2 : 4.5;
    const dotBoxHalf = dotR + 4.5;
    const drawnBoxes: ScreenBox[] = [];

    for (const d of pendingDots) {
      if (d.px < vb.x + 4 || d.px > vb.x + vb.w - 4 || d.py < vb.y + 4 || d.py > vb.y + vb.h - 4) continue;
      const cx = d.px * scale;
      const cy = d.py * scale;
      const box: ScreenBox = {
        left: cx - dotBoxHalf,
        top: cy - dotBoxHalf,
        right: cx + dotBoxHalf,
        bottom: cy + dotBoxHalf,
      };
      if (uiBlocksCss.some((u) => boxesOverlap(box, u, 5))) continue;
      if (allOccupiedCss.some((b) => boxesOverlap(box, b, 5))) continue;
      if (placedLeaders.some((seg) => segmentIntersectsBox(seg, box, 2))) continue;
      if (drawnBoxes.some((b) => boxesOverlap(box, b, 4))) continue;

      drawnBoxes.push(box);
      const dotAnchor = svgEl('g', {
        transform: `translate(${d.px.toFixed(2)}, ${d.py.toFixed(2)})`,
        opacity: d.opacity,
        'data-map-kind': 'settlement-dot',
        'data-point-kinds': 'settlement-dot',
        'data-point-name': getPlaceName(d.placeId),
        'data-point-id': d.placeId,
      });
      const dotScaled = svgEl('g', {
        class: 'jld-marker-group',
        style: 'transform: scale(var(--jld-inv-zoom, 1)); transform-origin: 0 0; transform-box: view-box;',
      });
      dotScaled.append(
        svgEl('circle', { r: dotR + 4, class: 'jld-marker-hitbox' }),
        svgEl('circle', {
          r: dotR,
          fill: d.fill,
          stroke: 'var(--jld-halo, #fbfaf7)',
          'stroke-width': '1.8',
        }),
      );
      dotAnchor.append(dotScaled);
      gMarkers.append(dotAnchor);
    }
    return drawnBoxes;
  }

  /** 將斷口端點記號在標籤、城點、勘地人、叢集點與 UI 面板確認後才繪出，相撞時自動避讓略過。 */
  private flushGapEndCaps(
    pendingGapEnds: PendingGapEnd[],
    allOccupiedCss: ScreenBox[],
    uiBlocksCss: ScreenBox[],
    scale: number,
    frameBounds: LabelLayoutBounds,
    vb: ViewBoxRect = this.viewBox,
    placedLeaders: Seg2D[] = [],
  ) {
    const capHalf = 4.2;
    const drawnBoxes: ScreenBox[] = [];
    for (const item of pendingGapEnds) {
      if (item.px < vb.x + 6 || item.px > vb.x + vb.w - 6 || item.py < vb.y + 6 || item.py > vb.y + vb.h - 6) continue;
      const cx = item.px * scale;
      const cy = item.py * scale;
      const box: ScreenBox = {
        left: cx - capHalf,
        top: cy - capHalf,
        right: cx + capHalf,
        bottom: cy + capHalf,
      };
      if (
        box.left < frameBounds.minX + 5 ||
        box.right > frameBounds.maxX - 5 ||
        box.top < frameBounds.minY + 5 ||
        box.bottom > frameBounds.maxY - 5
      ) {
        continue;
      }
      if (uiBlocksCss.some((u) => boxesOverlap(box, u, 2.5))) continue;
      if (allOccupiedCss.some((b) => boxesOverlap(box, b, 1.5))) continue;
      if (placedLeaders.some((seg) => segmentIntersectsBox(seg, box, 2))) continue;
      if (drawnBoxes.some((b) => boxesOverlap(box, b, 2))) continue;
      drawnBoxes.push(box);
      item.targetGroup.append(renderGapEndCapSvg(item.px, item.py, item.stroke, item.opacity));
    }
  }

  /** 將勘地人配置在最近且不互撞、不蓋住符號或標籤、並受限在允許陸域的安全位置 */
  private placeSurveyorNonOverlapping(
    targetPx: number,
    targetPy: number,
    scale: number,
    occupiedBoxesCss: ScreenBox[],
    uiBlocksCss: ScreenBox[],
    frameBoundsCss: LabelLayoutBounds,
    halfW = 3.2,
    halfH = 5.0,
    surveyorBoxesCss: ScreenBox[] = [],
    constraintFn: (px: number, py: number) => boolean = isDryWestBankSvg,
    maxRing = 48,
    allowOverlapFallback = false,
    placedLeaders: Seg2D[] = [],
  ): { px: number; py: number; box: ScreenBox } | null {
    const inv = 1 / Math.max(0.05, scale);
    let safePx = targetPx;
    let safePy = targetPy;
    if (!constraintFn(targetPx, targetPy)) {
      const [wx, wy] = clampToDryWestBankSvg(targetPx, targetPy);
      if (constraintFn(wx, wy)) {
        safePx = wx;
        safePy = wy;
      } else {
        outerClamp: for (let step = 8; step <= 420; step += 10) {
          for (let deg = 0; deg < 360; deg += 20) {
            const rad = (deg * Math.PI) / 180;
            const cx = wx + Math.cos(rad) * step;
            const cy = wy + Math.sin(rad) * step;
            if (constraintFn(cx, cy)) {
              safePx = cx;
              safePy = cy;
              break outerClamp;
            }
          }
        }
      }
    }
    const cx0 = safePx * scale;
    const cy0 = safePy * scale;

    const testAt = (
      cx: number,
      cy: number,
      checkOccupied: boolean,
      checkSurveyors: boolean,
      occPad = 3,
    ): ScreenBox | null => {
      const box: ScreenBox = { left: cx - halfW, top: cy - halfH, right: cx + halfW, bottom: cy + halfH };
      if (
        box.left < frameBoundsCss.minX + 8 ||
        box.right > frameBoundsCss.maxX - 8 ||
        box.top < frameBoundsCss.minY + 8 ||
        box.bottom > frameBoundsCss.maxY - 8
      ) {
        return null;
      }
      if (!constraintFn(cx * inv, cy * inv)) return null;
      if (uiBlocksCss.some((u) => boxesOverlap(box, u, 3))) return null;
      if (placedLeaders.some((seg) => segmentIntersectsBox(seg, box, 2))) return null;
      if (checkOccupied && occupiedBoxesCss.some((b) => boxesOverlap(box, b, occPad))) return null;
      if (checkSurveyors && surveyorBoxesCss.some((b) => boxesOverlap(box, b, 1))) return null;
      return box;
    };

    const direct = testAt(cx0, cy0, true, true);
    if (direct) return { px: safePx, py: safePy, box: direct };

    // 第一輪：在半徑 maxRing 內嚴格避讓所有標籤、符號與其他勘地人
    for (let ring = 6; ring <= Math.max(maxRing, 140); ring += 6) {
      for (let deg = 0; deg < 360; deg += 20) {
        const rad = (deg * Math.PI) / 180;
        const cx = cx0 + Math.cos(rad) * ring;
        const cy = cy0 + Math.sin(rad) * ring;
        const b = testAt(cx, cy, true, true);
        if (b) return { px: cx * inv, py: cy * inv, box: b };
      }
    }
    if (!allowOverlapFallback) return null;

    // 第二輪：掃描視窗內全區允許陸域，優先找不重疊且不蓋字的新位置（21 人絕不消失）
    const minGx = frameBoundsCss.minX + halfW + 10;
    const maxGx = frameBoundsCss.maxX - halfW - 10;
    const minGy = frameBoundsCss.minY + halfH + 10;
    const maxGy = frameBoundsCss.maxY - halfH - 10;
    const gridCandidates: Array<{ cx: number; cy: number; dist: number }> = [];
    for (let gy = minGy; gy <= maxGy; gy += 10) {
      for (let gx = minGx; gx <= maxGx; gx += 10) {
        gridCandidates.push({ cx: gx, cy: gy, dist: Math.hypot(gx - cx0, gy - cy0) });
      }
    }
    gridCandidates.sort((a, b) => a.dist - b.dist);
    for (const occPad of [2, 0.5] as const) {
      for (const g of gridCandidates) {
        const b = testAt(g.cx, g.cy, true, true, occPad);
        if (b) return { px: g.cx * inv, py: g.cy * inv, box: b };
      }
    }
    // 第三輪：允許同伴適度重疊但不壓字／不越界
    for (const g of gridCandidates) {
      const b = testAt(g.cx, g.cy, true, false, 1);
      if (b) return { px: g.cx * inv, py: g.cy * inv, box: b };
    }
    return {
      px: safePx,
      py: safePy,
      box: { left: cx0 - halfW, top: cy0 - halfH, right: cx0 + halfW, bottom: cy0 + halfH },
    };
  }

  private relocateLevite(
    x: number, y: number, half: number, scale: number, boxes: ScreenBox[], blockers: ScreenBox[],
    bounds: LabelLayoutBounds, connectors: SVGGElement, placedLeaders: Seg2D[] = [],
  ) {
    const west = isOnOwnBankSvg('allot-judah', x, y);
    const alternate = this.placeSurveyorNonOverlapping(x, y, scale, boxes, blockers, bounds, half, half, [],
      (px, py) => !isPointWaterSvg(px, py) && isOnOwnBankSvg(west ? 'allot-judah' : 'allot-gad', px, py), 28, false, placedLeaders);
    if (!alternate) return null;
    connectors.append(svgEl('line', { x1: x, y1: y, x2: alternate.px, y2: alternate.py,
      stroke: 'var(--jld-ink-3)', 'stroke-width': 1, 'vector-effect': 'non-scaling-stroke',
      'data-map-kind': 'relocated-city' }));
    return alternate;
  }

  private buildGatherTargets(sx: number, sy: number, scale: number, mapW: number, isMobile: boolean): {
    positions: Array<[number, number]>;
    clusterBoxCss: ScreenBox;
  } {
    const dims = surveyorDimensions(mapW, isMobile);
    const inv = 1 / Math.max(0.05, scale);
    const rows = [5, 6, 5, 5]; // 5 + 6 + 5 + 5 = 21 位勘地人緊密排在示羅西／西南側（絕不跨過約但河）
    const dx = mapW <= 440 ? 4.8 : isMobile ? 5.2 : 6.0;
    const dy = mapW <= 440 ? 6.4 : isMobile ? 6.8 : 7.8;
    const offsetXCss = mapW <= 440 ? -32 : isMobile ? -34 : -36;
    const offsetYCss = 0;
    const cx = sx * scale + offsetXCss;
    const cy = sy * scale + offsetYCss;
    const positions: Array<[number, number]> = [];
    let minL = Infinity;
    let minT = Infinity;
    let maxR = -Infinity;
    let maxB = -Infinity;
    for (let rIdx = 0; rIdx < rows.length; rIdx++) {
      const count = rows[rIdx];
      const pyCss = cy + (rIdx - 1.5) * dy;
      for (let cIdx = 0; cIdx < count; cIdx++) {
        const pxCss = cx + (cIdx - (count - 1) * 0.5) * dx;
        const [gx, gy] = clampToDryWestBankSvg(pxCss * inv, pyCss * inv);
        const gxCss = gx * scale;
        const gyCss = gy * scale;
        positions.push([gx, gy]);
        minL = Math.min(minL, gxCss - dims.halfW);
        minT = Math.min(minT, gyCss - dims.halfH);
        maxR = Math.max(maxR, gxCss + dims.halfW);
        maxB = Math.max(maxB, gyCss + dims.halfH);
      }
    }
    return {
      positions,
      clusterBoxCss: { left: minL - 3, top: minT - 3, right: maxR + 3, bottom: maxB + 3 },
    };
  }

  private updateStoryDynamicProgress(s: number, p: number) {
    const cache = this.storyCache;
    if (!cache) return;

    if (s === 2 && cache.s2TribeNodes.length > 0) {
      for (const item of cache.s2TribeNodes) {
        const t = clamp01((p - item.startP) / 0.25);
        const fillOp = item.targetFillOp * t;
        if (item.fillPath) item.fillPath.setAttribute('fill-opacity', Math.min(0.44, fillOp).toFixed(2));
        if (item.haloG) item.haloG.setAttribute('opacity', Math.min(0.26, fillOp * 1.1).toFixed(2));
        if (item.boundaryG) item.boundaryG.setAttribute('opacity', t.toFixed(2));
      }
      return;
    }

    if ((s === 7 || s === 9) && cache.surveyorNodes.length > 0) {
      const { scale, frameBounds, staticSymbolBoxesCss, lockedLabelBoxesCss, uiBaseCss, survDims, surveyorNodes, surveyorSpecs, shilohGlowEl } = cache;
      const travelBlockerBoxes = [...staticSymbolBoxesCss, ...lockedLabelBoxesCss];
      const placedInFrame: ScreenBox[] = [];

      for (let i = 0; i < surveyorNodes.length; i++) {
        const spec = surveyorSpecs[i];
        const node = surveyorNodes[i];
        if (!spec || !node) continue;

        let px = spec.spreadX;
        let py = spec.spreadY;
        let op = 1;

        if (s === 7) {
          if (p <= 0.12) {
            px = spec.gx;
            py = spec.gy;
          } else {
            const stagger = (i % 7) * 0.017;
            const e = easeInOutCubic(clamp01((p - 0.12 - stagger) / (0.76 - stagger)));
            [px, py] = clampToDryWestBankSvg(lerp(spec.gx, spec.spreadX, e), lerp(spec.gy, spec.spreadY, e));
            if (e < 0.999) {
              const dodged = this.placeSurveyorNonOverlapping(px, py, scale, travelBlockerBoxes, uiBaseCss, frameBounds, survDims.halfW, survDims.halfH, placedInFrame, isDryWestBankSvg, 42, true);
              if (dodged) {
                px = dodged.px;
                py = dodged.py;
                placedInFrame.push(dodged.box);
              } else {
                px = spec.spreadX;
                py = spec.spreadY;
              }
            }
          }
        } else {
          if (p <= 0.08) {
            px = spec.spreadX;
            py = spec.spreadY;
          } else if (p >= 0.85) {
            px = spec.gx;
            py = spec.gy;
            op = p >= 0.88 ? lerp(1, 0.72, clamp01((p - 0.88) / 0.12)) : 1;
          } else {
            const stagger = (i % 7) * 0.015;
            const e = easeInOutCubic(clamp01((p - 0.08 - stagger) / (0.77 - stagger)));
            [px, py] = clampToDryWestBankSvg(lerp(spec.spreadX, spec.gx, e), lerp(spec.spreadY, spec.gy, e));
            const dodged = this.placeSurveyorNonOverlapping(px, py, scale, travelBlockerBoxes, uiBaseCss, frameBounds, survDims.halfW, survDims.halfH, placedInFrame, isDryWestBankSvg, 42, true);
            if (dodged) {
              px = dodged.px;
              py = dodged.py;
              placedInFrame.push(dodged.box);
            } else {
              px = spec.spreadX;
              py = spec.spreadY;
            }
          }
        }
        node.setAttribute('transform', `translate(${px.toFixed(2)}, ${py.toFixed(2)})`);
        node.setAttribute('opacity', op.toFixed(3));
      }
      if (shilohGlowEl instanceof SVGElement) {
        shilohGlowEl.style.display = s === 9 && p >= 0.85 ? '' : 'none';
      }
      return;
    }

    if (s >= 10 && s <= 16) {
      const motionOff = document.documentElement.dataset.motion === 'off';
      const show = motionOff || p >= 0.15;
      for (const elNode of cache.lotNeutralEls) {
        (elNode as SVGElement).style.display = show ? 'none' : '';
      }
      for (const elNode of cache.lotColorEls) {
        (elNode as SVGElement).style.display = show ? '' : 'none';
      }
      if (cache.lotLabelEl instanceof SVGElement) {
        cache.lotLabelEl.style.display = show ? '' : 'none';
      }
      if (show) {
        const fadeIn = motionOff ? 1 : clamp01((p - 0.15) / 0.4);
        for (const lp of cache.lotRevealPaths) {
          lp.el.setAttribute('fill-opacity', lerp(0.28, lp.targetOp, fadeIn).toFixed(2));
        }
        for (const lc of cache.lotRevealClusters) {
          lc.el.setAttribute('opacity', lerp(0.22, lc.targetOp, fadeIn).toFixed(2));
        }
      }
      return;
    }

    if (s === 20 && cache.s20LeviteNodes.length > 0) {
      const motionOff = document.documentElement.dataset.motion === 'off';
      const visibleGroups = motionOff ? 4 : Math.min(4, Math.floor(p * 4) + 1);
      for (const item of cache.s20LeviteNodes) {
        item.el.setAttribute('opacity', item.clanIdx >= visibleGroups ? '0.20' : '1');
      }
    }
  }

  renderStory(state: StoryRenderState, skipCamera = false) {
    const prevScene = this.lastStoryState?.scene;
    if (prevScene !== undefined && prevScene !== state.scene) {
      if (this.storyTribe) this.manualZoomed = false;
      this.storyTribe = null;
    }
    this.lastStoryState = state;
    const focusTribe = this.storyTribe;
    const aspect = this.getAspect();
    const camera = focusTribe ? [...this.tribeCamera(focusTribe)] : [...state.camera];
    const camKey = camera.map((v) => v.toFixed(3)).join(',');
    const camChanged = camKey !== this.lastStoryCamKey;
    const targetCameraVb = bboxToViewBox(camera as [number, number, number, number], aspect);
    const switchingCamera = !skipCamera && (prevScene !== state.scene || camChanged || (focusTribe !== null && !this.storyCache)) && !this.manualZoomed;
    this.lastStoryCamKey = camKey;
    if (switchingCamera) {
      this.animateTo(targetCameraVb, false);
    } else if (this.viewBox.w === RELIEF_META.width && prevScene === undefined) {
      this.applyViewBox(targetCameraVb);
    }

    const motionOff = document.documentElement.dataset.motion === 'off';
    const p = motionOff ? 1 : clamp01(state.progress);
    const s = state.scene;
    const isMobile = window.innerWidth < 1024;
    const { w: frameW, h: frameH } = this.getFrameSize();
    const layoutVb = (!skipCamera && !this.manualZoomed)
      ? (switchingCamera ? targetCameraVb : (this.targetViewBox ?? this.viewBox))
      : this.viewBox;
    const theme = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
    const vbKey = `${layoutVb.x.toFixed(1)},${layoutVb.y.toFixed(1)},${layoutVb.w.toFixed(1)},${layoutVb.h.toFixed(1)}`;
    const cacheKey = `${s}|${vbKey}|${frameW.toFixed(0)}x${frameH.toFixed(0)}|${isMobile ? 1 : 0}|${motionOff ? 'off' : 'on'}|${theme}|${this.userLegendCollapsed ?? 'auto'}`;

    if (this.storyCache && this.storyCache.key === cacheKey) {
      this.updateStoryDynamicProgress(s, p);
      this.queueLegendUpdate();
      return;
    }

    const scale = this.getScaleCssPerSvg(layoutVb);
    const frameBounds = this.getFrameBoundsCss(layoutVb);

    this.dynamicLayer.replaceChildren();
    this.hidePointInfo();
    this.edgePillBtn.hidden = true;

    const gFillsHalos = svgEl('g', { id: `layer-fills-halos-${this.mode}` });
    const gHydro = svgEl('g', { id: `layer-hydro-${this.mode}` });
    const gBoundaries = svgEl('g', { id: `layer-boundaries-${this.mode}` });
    const gMarkers = svgEl('g', { id: `layer-markers-${this.mode}` });
    const gInteractive = svgEl('g', { id: `layer-interactive-${this.mode}` });
    this.gInteractive = gInteractive;

    const labels: LabelCandidate[] = [];
    const symbolBoxesCss: ScreenBox[] = [];
    const uiBaseCss = this.getUiBlockBoxesCss(false, layoutVb);
    const plottedPlaceIds = new Set<string>();
    const pendingDots: SettlementDot[] = [];
    const pendingGapEnds: PendingGapEnd[] = [];

    const canPlaceSymbol = (box: ScreenBox, allowCornerSkip = true): boolean => {
      if (
        box.left < frameBounds.minX + 4 ||
        box.right > frameBounds.maxX - 4 ||
        box.top < frameBounds.minY + 4 ||
        box.bottom > frameBounds.maxY - 4
      ) {
        return false;
      }
      if (allowCornerSkip && uiBaseCss.some((u) => boxesOverlap(box, u, 5))) return false;
      return !symbolBoxesCss.some((b) => boxesOverlap(box, b, 3));
    };

    // 提及地點與自然地標（第 17 幕七鬮總覽與第 21 幕結語不隨機亮起城名）
    const activeMentions = s === 17 || s === 21
      ? []
      : selectCappedMentions(state.mentionedPlaceIds, layoutVb, scale, isMobile ? 6 : 9);
    if (s === 16 && !activeMentions.includes('place-leshem') && getPlaceCoord('place-leshem')) {
      activeMentions.push('place-leshem');
    }
    const required = new Set(focusTribe ? [] : state.requiredPlaceIds ?? []);
    const mentionedPlaceSet = new Set([...activeMentions, ...required]);
    const mentionedNatIds = new Set<string>();
    for (const pid of mentionedPlaceSet) {
      const nat = NATURAL_BY_PLACE_ID.get(pid);
      if (nat) mentionedNatIds.add(nat.id);
    }

    const prevTarget = this.targetViewBox;
    this.targetViewBox = layoutVb;
    this.renderNaturalLayer({
      gHydro,
      gMarkers,
      labels,
      symbolBoxesCss,
      uiBlocksCss: uiBaseCss,
      scale,
      isMobile,
      mentionedNatIds,
      mentionedPlaceIds: mentionedPlaceSet,
      selectedPlaceId: null,
      interactive: false,
    });
    this.targetViewBox = prevTarget;

    if (s === 1) {
      for (const u of GEOM.unconquered) {
        const isNorth = u.id === 'unconq-sidonians' || u.id === 'unconq-lebanon';
        if (u.ring && u.ring.length > 0) {
          gFillsHalos.append(
            svgEl('path', {
              d: pointsToPath(u.ring, true),
              fill: `url(#jld-hatch-${this.mode})`,
              'data-map-kind': 'unconquered-hatch',
              'fill-opacity': isNorth ? '0.85' : '1',
              stroke: 'none',
            }),
          );
        } else if (u.label) {
          const [ux, uy] = project(u.label[0], u.label[1]);
          gFillsHalos.append(
            svgEl('circle', {
              cx: ux.toFixed(1),
              cy: uy.toFixed(1),
              r: '120',
              fill: `url(#jld-hatch-${this.mode})`,
              mask: `url(#jld-hatch-soft-${this.mode})`,
              'data-map-kind': 'unconquered-hatch',
            }),
          );
        }
        if (u.label) {
          if (u.id === 'unconq-sidonians' && mentionedPlaceSet.has('place-sidon')) continue;
          if (u.id === 'unconq-lebanon' && labels.some((l) => l.text === '利巴嫩')) continue;
          const [lx, ly] = project(u.label[0], u.label[1]);
          const isLebReq = u.id === 'unconq-lebanon' && required.has('place-lebanon');
          labels.push({
            id: u.id,
            text: isLebReq ? '利巴嫩' : u.name,
            x: lx,
            y: ly,
            priority: isLebReq ? 1 : 2,
            variant: 'unconq',
            centerAnchor: true,
            mustPlace: isLebReq,
            requiredPlaceIds: isLebReq ? ['place-lebanon'] : undefined,
          });
        }
      }
      const hamathCoord = getPlaceCoord('place-lebo-hamath');
      if (hamathCoord && !mentionedPlaceSet.has('place-lebo-hamath')) {
        const [hx, hy] = project(hamathCoord[0], hamathCoord[1]);
        const padSvg = 10 / Math.max(0.05, scale);
        if (hx >= layoutVb.x + padSvg && hx <= layoutVb.x + layoutVb.w - padSvg && hy >= layoutVb.y + padSvg && hy <= layoutVb.y + layoutVb.h - padSvg) {
          labels.push({
            id: 'hamath-dir',
            text: '哈馬口',
            x: hx,
            y: hy,
            priority: 2,
            variant: 'unconq',
            centerAnchor: true,
          });
        }
      }
    }

    const drawnTribeIds = new Set<string>();
    const drawStoryTribe = (
      id: string,
      fillOpacity: number,
      strokeOpacity: number,
      showName: boolean,
      lotNum: number | null = null,
      forceNeutral = false,
      labelShiftLat = 0,
      labelPriority?: 0 | 1 | 2 | 3 | 4 | 5 | 6,
    ) => {
      drawnTribeIds.add(id);
      return this.drawTribeTerritory({
        id,
        gFillsHalos,
        gBoundaries,
        labels,
        pendingDots,
        pendingGapEnds,
        fillOpacity,
        strokeOpacity,
        showName,
        lotNum,
        forceNeutral,
        labelPriority,
        labelShiftLat,
        scale,
      });
    };

    const s2TribeNodes: NonNullable<MapView['storyCache']>['s2TribeNodes'] = [];
    if (s === 2) {
      const specs2: Array<{ id: string; startP: number; targetFillOp: number }> = [
        { id: 'allot-reuben', startP: 0.05, targetFillOp: 0.36 },
        { id: 'allot-gad', startP: 0.33, targetFillOp: 0.36 },
        { id: 'allot-manasseh-east', startP: 0.62, targetFillOp: 0.34 },
      ];
      for (const spec of specs2) {
        const res = drawStoryTribe(spec.id, spec.targetFillOp, 0.9, true, null, false, 0, 0);
        if (res) {
          s2TribeNodes.push({
            id: spec.id,
            startP: spec.startP,
            targetFillOp: spec.targetFillOp,
            fillPath: res.fillPath,
            haloG: res.haloG,
            boundaryG: res.boundaryG,
          });
        }
      }
    }

    if (s === 3) {
      for (const id of ['allot-reuben', 'allot-gad', 'allot-manasseh-east']) drawStoryTribe(id, 0.22, 0.6, false);
      const heb = getPlaceCoord('place-hebron');
      if (heb) {
        plottedPlaceIds.add('place-hebron');
        const [hx, hy] = project(heb[0], heb[1]);
        const box = this.makeSymbolBox(hx, hy, scale, 18, 18, 18, 18);
        if (canPlaceSymbol(box, false)) {
          gMarkers.append(createCityMarker({ x: hx, y: hy, isMobile, selected: true, certainty: getPlaceCertainty('place-hebron'), clickable: false, placeId: 'place-hebron', ariaLabel: '希伯崙' }));
          symbolBoxesCss.push(box);
          labels.push({ id: 'hebron', text: '希伯崙', x: hx, y: hy, priority: 0, variant: 'selected', symbolRadiusCss: 18, mustPlace: true, requiredPlaceIds: ['place-hebron'] });
        }
      }
      const gil = getPlaceCoord('place-gilgal');
      if (gil) {
        plottedPlaceIds.add('place-gilgal');
        const [gx, gy] = project(gil[0], gil[1]);
        const isMent = mentionedPlaceSet.has('place-gilgal');
        const r = isMent ? 12 : 9.5;
        const box = this.makeSymbolBox(gx, gy, scale, r, r, r, r);
        if (canPlaceSymbol(box, false)) {
          gMarkers.append(createCityMarker({ x: gx, y: gy, isMobile, clickable: false, mentioned: isMent, certainty: getPlaceCertainty('place-gilgal'), placeId: 'place-gilgal', ariaLabel: '吉甲' }));
          symbolBoxesCss.push(box);
          labels.push({ id: 'gilgal', text: '吉甲', x: gx, y: gy, priority: 0, variant: 'city', mentioned: isMent, symbolRadiusCss: r, mustPlace: true, requiredPlaceIds: ['place-gilgal'] });
        }
      }
    }

    if (s === 4) {
      for (const id of ['allot-reuben', 'allot-gad', 'allot-manasseh-east']) drawStoryTribe(id, 0.2, 0.55, false);
      drawStoryTribe('allot-judah', 0.36, 0.95, true, null, false, 0, 0);
      for (const pid of ['place-jerusalem', 'place-hebron', 'place-debir', 'place-beersheba']) {
        const coord = getPlaceCoord(pid);
        if (!coord) continue;
        plottedPlaceIds.add(pid);
        const [px, py] = project(coord[0], coord[1]);
        const isMent = mentionedPlaceSet.has(pid);
        const certainty = getPlaceCertainty(pid);
        const r = isMent ? 12 : certainty === 'multi' ? 11 : 9;
        const box = this.makeSymbolBox(px, py, scale, r, r, r, r);
        if (!canPlaceSymbol(box)) continue;
        gMarkers.append(createCityMarker({ x: px, y: py, isMobile, clickable: false, mentioned: isMent, certainty, placeId: pid, ariaLabel: getPlaceName(pid) }));
        symbolBoxesCss.push(box);
        labels.push({
          id: pid,
          text: getPlaceName(pid),
          x: px,
          y: py,
          priority: 4,
          variant: 'city',
          mentioned: isMent,
          symbolRadiusCss: r,
        });
      }
    }

    if (s === 5) {
      for (const id of ['allot-reuben', 'allot-gad', 'allot-manasseh-east']) drawStoryTribe(id, 0.18, 0.5, false);
      drawStoryTribe('allot-judah', 0.2, 0.55, true);
      drawStoryTribe('allot-ephraim', 0.36, 0.95, true, null, false, 0, 0);
      drawStoryTribe('allot-manasseh-west', 0.36, 0.95, true, null, false, 0, 0);
    }

    const survDims = surveyorDimensions(frameW, isMobile);
    let shilohGlowEl: Element | null = null;
    let gatherInfo: { positions: Array<[number, number]>; clusterBoxCss: ScreenBox } | null = null;
    const gSurveyors = s >= 6 && s <= 9 ? svgEl('g', { id: `layer-surveyors-${this.mode}` }) : null;
    const surveyorNodes: SVGGElement[] = [];

    if (s >= 6 && s <= 9) {
      for (const id of ['allot-reuben', 'allot-gad', 'allot-manasseh-east', 'allot-judah', 'allot-ephraim', 'allot-manasseh-west']) {
        drawStoryTribe(id, 0.24, 0.85, true, null, false, s === 8 && id === 'allot-judah' ? 0.18 : 0);
      }

      const partitioned = s >= 8;
      const northUnclaimed = ['allot-zebulun', 'allot-issachar', 'allot-asher', 'allot-naphtali'];
      if (!partitioned) {
        const ringPath = (ring: readonly (readonly [number, number])[]) => ring.map(([x,y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)},${y.toFixed(2)}`).join(' ') + ' Z';
        const west = ringPath(WEST_BANK_POLY_SVG);
        const mask = svgEl('mask', { id: 'jld-survey-unassigned', maskUnits: 'userSpaceOnUse', x: 0, y: 0, width: RELIEF_META.width, height: RELIEF_META.height });
        mask.append(svgEl('path', { d: west, fill: 'white' }));
        for (const id of ['allot-judah','allot-ephraim','allot-manasseh-west']) {
          for (const poly of TERRITORY_POLYS_SVG.get(id) ?? []) {
            mask.append(svgEl('path', { d: poly.map(ringPath).join(' '), 'fill-rule': 'evenodd', fill: 'black' }));
          }
        }
        for (const water of WATER_POLYS_SVG) mask.append(svgEl('path', { d: ringPath(water.pts), fill: 'black' }));
        gFillsHalos.prepend(mask, svgEl('path', { d: west, mask: 'url(#jld-survey-unassigned)', fill: '#6e7787',
          'fill-opacity': 0.22, 'data-map-kind': 'territory-unassigned' }));
      } else {
        for (const id of [...northUnclaimed, 'allot-benjamin', 'allot-simeon', 'allot-dan']) {
          drawStoryTribe(id, 0.32, 0.9, false, null, true);
        }
      }

      const shilohCoord = getPlaceCoord('place-shiloh');
      if (shilohCoord) {
        plottedPlaceIds.add('place-shiloh');
        const [sx, sy] = project(shilohCoord[0], shilohCoord[1]);
        const r = s === 9 ? 16 : 13.5;
        const box = this.makeSymbolBox(sx, sy, scale, r, r, r, r);
        if (canPlaceSymbol(box, false)) {
          const shilohMarker = createShilohTentMarker({ x: sx, y: sy, isMobile, clickable: false, placeId: 'place-shiloh', ariaLabel: '示羅', glow: s === 9 && p >= 0.85 });
          shilohGlowEl = shilohMarker.querySelector('.jld-shiloh-glow');
          gMarkers.append(shilohMarker);
          symbolBoxesCss.push(box);
          labels.push({ id: 'shiloh', text: '示羅', x: sx, y: sy, priority: 0, variant: 'city', symbolRadiusCss: 14, mustPlace: true, requiredPlaceIds: ['place-shiloh'] });
        }

        if (s === 7 || s === 9) {
          gatherInfo = this.buildGatherTargets(sx, sy, scale, frameW, isMobile);
          symbolBoxesCss.push(gatherInfo.clusterBoxCss);
        } else if (s === 8) {
          const s8SurvBoxes: ScreenBox[] = [];
          for (let i = 0; i < GEOM.survey.length; i++) {
            const [tx, ty] = project(GEOM.survey[i][0], GEOM.survey[i][1]);
            const placedSurv = this.placeSurveyorNonOverlapping(tx, ty, scale, symbolBoxesCss, uiBaseCss, frameBounds, survDims.halfW, survDims.halfH, s8SurvBoxes, isSurveyorSpreadAllowedSvg, 44, true);
            if (!placedSurv) continue;
            s8SurvBoxes.push(placedSurv.box);
            gSurveyors?.append(createSurveyorMarker(placedSurv.px, placedSurv.py, isMobile, 0.34, survDims.haloW, frameW));
          }
          symbolBoxesCss.push(...s8SurvBoxes);
        }
      }
    }

    const lotRevealPaths: NonNullable<MapView['storyCache']>['lotRevealPaths'] = [];
    const lotRevealClusters: NonNullable<MapView['storyCache']>['lotRevealClusters'] = [];
    const lotNeutralEls: SVGElement[] = [];
    const lotColorEls: SVGElement[] = [];
    let lotLabelId: string | null = null;
    if (s >= 10 && s <= 17 && !focusTribe) {
      const revealedCount = s === 17 ? 7 : s - 9;
      for (const id of ['allot-reuben', 'allot-gad', 'allot-manasseh-east', 'allot-judah', 'allot-ephraim', 'allot-manasseh-west']) {
        const isJudahForSimeon = s === 11 && id === 'allot-judah';
        drawStoryTribe(id, isJudahForSimeon ? 0.24 : 0.17, isJudahForSimeon ? 0.85 : 0.78,
          isJudahForSimeon || (s === 10 && ['allot-judah','allot-ephraim'].includes(id)));
      }

      if (s < 17) {
        const shilohCoord = getPlaceCoord('place-shiloh');
        if (shilohCoord) {
          plottedPlaceIds.add('place-shiloh');
          const [sx, sy] = project(shilohCoord[0], shilohCoord[1]);
          const box = this.makeSymbolBox(sx, sy, scale, 13.5, 13.5, 13.5, 13.5);
          if (canPlaceSymbol(box)) {
            gMarkers.append(createShilohTentMarker({ x: sx, y: sy, isMobile, clickable: false, placeId: 'place-shiloh', ariaLabel: '示羅' }));
            symbolBoxesCss.push(box);
            labels.push({ id: 'shiloh', text: '示羅', x: sx, y: sy, priority: 4, variant: 'city', symbolRadiusCss: 14 });
          }
        }
      }

      for (let i = 0; i < LOT_TRIBE_ORDER.length; i++) {
        const id = LOT_TRIBE_ORDER[i];
        const lotNum = i + 1;
        const isCurrent = s < 17 && lotNum === revealedCount;
        const isPastOrAll = lotNum < revealedCount || s === 17;

        if (isCurrent) {
          drawnTribeIds.add(id);
          const neutralRes = this.drawTribeTerritory({
            id,
            gFillsHalos,
            gBoundaries,
            labels,
            pendingDots,
            fillOpacity: 0.30,
            strokeOpacity: 0.86,
            showName: false,
            lotNum: null,
            forceNeutral: true,
            scale,
            suppressDots: true,
          });
          if (neutralRes) {
            if (neutralRes.fillPath) lotNeutralEls.push(neutralRes.fillPath);
            if (neutralRes.haloG) lotNeutralEls.push(neutralRes.haloG);
            lotNeutralEls.push(neutralRes.boundaryG);
          }

          const targetOp = id === 'allot-benjamin' ? 0.38 : 0.32;
          const colorRes = drawStoryTribe(id, targetOp, 0.95, true, lotNum, false, 0, 0);
          lotLabelId = `lbl-${id}`;
          if (colorRes) {
            if (colorRes.fillPath) {
              lotColorEls.push(colorRes.fillPath);
              lotRevealPaths.push({ el: colorRes.fillPath, targetOp });
            }
            if (colorRes.haloG) {
              lotColorEls.push(colorRes.haloG);
              lotRevealClusters.push({ el: colorRes.haloG, targetOp: Math.min(0.26, targetOp * 1.1) });
            }
            lotColorEls.push(colorRes.boundaryG);
          }
        } else if (!isPastOrAll) {
          drawStoryTribe(id, 0.30, 0.86, false, null, true);
        } else {
          const targetOp = id === 'allot-benjamin' ? 0.38 : 0.32;
          const s17Shift = s === 17 ? (id === 'allot-zebulun' ? -0.03 : id === 'allot-issachar' ? -0.03 : 0) : 0;
          const s17Prio = id === 'allot-naphtali' || id === 'allot-benjamin' || id === 'allot-simeon' || id === 'allot-dan' ? 0 : 1;
          drawStoryTribe(id, targetOp, 0.95, true, lotNum, false, s17Shift, s === 17 ? s17Prio : 3);
        }
      }
    }

    if (s === 18) {
      for (const id of Object.keys(GEOM.tribes)) {
        drawStoryTribe(id, 0.14, 0.85, false);
      }
      const tsCoord = getPlaceCoord('place-timnath-serah');
      if (tsCoord) {
        plottedPlaceIds.add('place-timnath-serah');
        const [tx, ty] = project(tsCoord[0], tsCoord[1]);
        const box = this.makeSymbolBox(tx, ty, scale, 18, 18, 18, 18);
        if (canPlaceSymbol(box, false)) {
          gMarkers.append(createCityMarker({ x: tx, y: ty, isMobile, selected: true, certainty: getPlaceCertainty('place-timnath-serah'), clickable: false, placeId: 'place-timnath-serah', ariaLabel: '亭拿西拉' }));
          symbolBoxesCss.push(box);
          labels.push({ id: 'timnath', text: '亭拿西拉', x: tx, y: ty, priority: 0, variant: 'selected', symbolRadiusCss: 18, mustPlace: true, requiredPlaceIds: ['place-timnath-serah'] });
        }
      }
      const shilohCoord = getPlaceCoord('place-shiloh');
      if (shilohCoord) {
        plottedPlaceIds.add('place-shiloh');
        const [sx, sy] = project(shilohCoord[0], shilohCoord[1]);
        const box = this.makeSymbolBox(sx, sy, scale, 15, 15, 15, 15);
        if (canPlaceSymbol(box, false)) {
          gMarkers.append(createShilohTentMarker({ x: sx, y: sy, isMobile, clickable: false, placeId: 'place-shiloh', ariaLabel: '示羅' }));
          symbolBoxesCss.push(box);
          labels.push({ id: 'shiloh', text: '示羅', x: sx, y: sy, priority: 0, variant: 'city', symbolRadiusCss: 15, mustPlace: true, requiredPlaceIds: ['place-shiloh'] });
        }
      }
    }

    if (s === 19) {
      for (const id of Object.keys(GEOM.tribes)) {
        drawStoryTribe(id, 0.16, 0.85, false);
      }
      for (const refCity of SAMPLES.refuges) {
        const lev = SAMPLES.leviteCities.find((c) => c.placeId === refCity.placeId);
        const coord = getPlaceCoord(refCity.placeId);
        if (!lev || !coord) continue;
        plottedPlaceIds.add(refCity.placeId);
        const [rx, ry] = project(coord[0], coord[1]);
        const box = this.makeSymbolBox(rx, ry, scale, 14, 14, 14, 14);
        if (!canPlaceSymbol(box, false)) continue;
        gMarkers.append(createRefugeMarker({ x: rx, y: ry, isMobile, clickable: false, placeId: refCity.placeId, ariaLabel: getPlaceName(refCity.placeId) }));
        symbolBoxesCss.push(box);
        labels.push({ id: refCity.placeId, text: getPlaceName(refCity.placeId), x: rx, y: ry, priority: 0, variant: 'city', mustPlace: true, requiredPlaceIds: [refCity.placeId], symbolRadiusCss: 14 });
      }
    }

    const s20LeviteNodes: NonNullable<MapView['storyCache']>['s20LeviteNodes'] = [];
    if (s === 20) {
      for (const id of Object.keys(GEOM.tribes)) {
        drawStoryTribe(id, 0.10, 0.80, false);
      }
      const clanOrder = ['亞倫子孫', '哥轄其餘的子孫', '革順', '米拉利'];
      const visibleGroups = Math.min(4, Math.floor(p * 4) + 1);
      const seenSiteKeys = new Set<string>();
      const levItems20 = GEOM.levite
        .map((l) => {
          const pid = l.grantId.replace('grant-', 'place-');
          const coord = l.lon !== null && l.lat !== null ? ([l.lon, l.lat] as [number, number]) : getPlaceCoord(pid);
          if (!coord) return null;
          const siteKey = `${l.clan}:${getCanonicalSiteKey(pid)}`;
          if (seenSiteKeys.has(siteKey)) return null;
          seenSiteKeys.add(siteKey);
          const clanIdx = clanOrder.indexOf(l.clan);
          const faded = clanIdx >= visibleGroups;
          const r = l.refuge ? 15 : getPlaceCertainty(pid) === 'multi' ? 10 : 8.5;
          return {
            l,
            pid,
            name: formatMergedSiteName([pid, ...getSameSiteIds(pid)]),
            clanIdx,
            faded,
            lon: coord[0],
            lat: coord[1],
            halfW: r,
            halfH: r,
            priority: l.refuge ? 0 : 3,
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      const grouped20 = clusterByScreenDist(levItems20, scale, isMobile ? 18 : 17, item => item.l.clan);
      const refugeGroups = grouped20.filter((g) => g.anchor.l.refuge);
      const otherGroups = grouped20.filter((g) => !g.anchor.l.refuge);
      const refugePreLabels: LabelCandidate[] = [];
      const pushLeviteGroup = ({ anchor: item, hiddenItems }: (typeof grouped20)[number], occForCheck: ScreenBox[]) => {
        let [lx, ly] = project(item.lon, item.lat);
        let box = this.makeSymbolBox(lx, ly, scale, item.halfW, item.halfH, item.halfW, item.halfH);
        const blocked =
          box.left < frameBounds.minX + 4 ||
          box.right > frameBounds.maxX - 4 ||
          box.top < frameBounds.minY + 4 ||
          box.bottom > frameBounds.maxY - 4 ||
          (!item.l.refuge && uiBaseCss.some((u) => boxesOverlap(box, u, 5))) ||
          occForCheck.some((b) => boxesOverlap(box, b, item.l.refuge ? 3 : 2));
        if (blocked) {
          const alternate = this.relocateLevite(lx, ly, item.halfW, scale, occForCheck, uiBaseCss, frameBounds, gBoundaries);
          if (!alternate) return;
          ({ px: lx, py: ly, box } = alternate);
        }
        plottedPlaceIds.add(item.pid);
        for (const sid of getSameSiteIds(item.pid)) plottedPlaceIds.add(sid);
        const markerEl = createLeviteMarker({ x: lx, y: ly, clan: item.l.clan, refuge: item.l.refuge, faded: item.faded, certainty: getPlaceCertainty(item.pid), isMobile, clickable: false, placeId: item.pid, ariaLabel: item.name, merged: item.name.includes('／') });
        s20LeviteNodes.push({ el: markerEl, clanIdx: item.clanIdx });
        gMarkers.append(markerEl);
        this.addClusterPointNames(markerEl, hiddenItems.map((hidden) => hidden.name));
        symbolBoxesCss.push(box);
        occForCheck.push(box);
        if (hiddenItems.length > 0) {
          const badgeSlot = pickClusterBadgeOffset(lx * scale, ly * scale, occForCheck, uiBaseCss, frameBounds);
          if (badgeSlot) {
            symbolBoxesCss.push(badgeSlot.box);
            occForCheck.push(badgeSlot.box);
            gMarkers.append(buildClusterBadge(lx, ly, badgeSlot.dx, badgeSlot.dy, hiddenItems.map((hidden) => hidden.name), item.l.clan, hiddenItems.map(hidden => hidden.l.grantId)));
          }
        }
        if (item.l.refuge) {
          const cand: LabelCandidate = {
            id: item.l.grantId,
            text: item.name,
            x: lx,
            y: ly,
            priority: 0,
            mustPlace: true,
            requiredPlaceIds: [item.pid],
            variant: 'city',
            symbolRadiusCss: item.halfW,
          };
          labels.push(cand);
          refugePreLabels.push(cand);
        }
      };
      const occS20 = [...symbolBoxesCss];
      for (const grp of refugeGroups) pushLeviteGroup(grp, occS20);
      const reservedRefugeBoxes = layoutLabels(
        refugePreLabels,
        scale,
        occS20,
        frameBounds,
        uiBaseCss,
        isMobile,
        undefined,
        WATER_POLYS_SVG,
        classifyBankZoneSvg,
      ).placedBoxesCss;
      occS20.push(...reservedRefugeBoxes);
      for (const grp of otherGroups) pushLeviteGroup(grp, occS20);
    }

    if (s === 21) {
      for (const id of Object.keys(GEOM.tribes)) {
        drawStoryTribe(id, 0.26, 0.94, true);
      }
    }

    if (focusTribe) {
      for (const id of Object.keys(GEOM.tribes)) {
        const active = id === focusTribe;
        if (active) drawnTribeIds.add(id);
        this.drawTribeTerritory({ id, gFillsHalos, gBoundaries, labels, pendingDots, pendingGapEnds,
          fillOpacity: active ? 0.40 : 0.06, strokeOpacity: active ? 0.95 : 0.24,
          showName: active, lotNum: active ? TRIBE_STYLES[id]?.lot : null, scale,
          isSelectedTribe: active, contextDim: !active, suppressDots: active });
      }
    }
    // 先預留當幕支派主角（第 10–16 幕當鬮支派＋鬮次、第 2 幕河東三支派）標籤位置，次要城點不可搶占其空間
    const preReservedTribes =
      !focusTribe && s >= 10 && s <= 16 && lotLabelId
        ? labels.filter((l) => l.id === lotLabelId)
        : !focusTribe && s === 2
          ? labels.filter((l) => l.variant === 'tribe' && l.priority === 0)
          : [];
    const protagonistPreBoxes = preReservedTribes.length
      ? layoutLabels(
          preReservedTribes,
          scale,
          symbolBoxesCss,
          frameBounds,
          uiBaseCss,
          isMobile,
          undefined,
          WATER_POLYS_SVG,
          classifyBankZoneSvg,
        ).placedBoxesCss
      : [];

    // 其餘當幕提及已定位城點（無框琥珀外環＋底線；示羅固定用會幕記號；第 1 幕非利士優先放全五城）
    const philistine5 = ['place-gaza', 'place-ashkelon', 'place-ashdod', 'place-gath', 'place-ekron'] as const;
    const philistineSet = new Set<string>(philistine5);
    const isS1Philistia = s === 1 && state.progress < 0.45;
    const mentionLoopIds = focusTribe
      ? []
      : isS1Philistia
        ? [...new Set([...philistine5, ...required, ...activeMentions])]
        : [...required, ...activeMentions.filter(id => !required.has(id))];
    for (const pid of mentionLoopIds) {
      if (plottedPlaceIds.has(pid)) continue;
      if (NATURAL_BY_PLACE_ID.has(pid) || isRegionLabelPlace(pid)) continue;
      const coord = getPlaceCoord(pid);
      if (!coord) continue;
      const [px, py] = project(coord[0], coord[1]);
      const certainty = getPlaceCertainty(pid);
      const isShiloh = pid === 'place-shiloh' || getSameSiteIds(pid).includes('place-shiloh');
      const isPhilistineDot = isS1Philistia && philistineSet.has(pid);
      const r = isPhilistineDot ? (pid === 'place-gath' ? 12.5 : 8.5) : isShiloh ? 15 : certainty === 'multi' ? 14 : 11.5;
      const labelSymR = isPhilistineDot ? (certainty === 'multi' ? 14 : 10.5) : r;
      const isLeshem16 = s === 16 && pid === 'place-leshem';
      const box = this.makeSymbolBox(px, py, scale, r, r, r, r);
      const canPhilistinePlace =
        isPhilistineDot &&
        box.left >= frameBounds.minX + 4 &&
        box.right <= frameBounds.maxX - 4 &&
        box.top >= frameBounds.minY + 4 &&
        box.bottom <= frameBounds.maxY - 4 &&
        !uiBaseCss.some((u) => boxesOverlap(box, u, 4)) &&
        !symbolBoxesCss.some((b) => boxesOverlap(box, b, 1.5));
      if (isPhilistineDot ? !canPhilistinePlace : !canPlaceSymbol(box, !isLeshem16 || isShiloh)) continue;
      if (!isPhilistineDot && !isLeshem16 && !required.has(pid) && protagonistPreBoxes.some((b) => boxesOverlap(box, b, 3))) continue;
      if (isPhilistineDot) plottedPlaceIds.add(pid);
      gMarkers.append(
        (pid === 'place-leshem' ? (opts: MarkerOptions) => createTakenMarker({ ...opts, action: '攻取' }) : (opts: MarkerOptions & { isShiloh?: boolean }) => this.createStandardPlaceMarker(opts))({
          x: px,
          y: py,
          isMobile,
          clickable: false,
          mentioned: true,
          certainty,
          placeId: pid,
          ariaLabel: getPlaceName(pid),
          isShiloh,
        }),
      );
      symbolBoxesCss.push(box);
      labels.push({
        id: isShiloh ? 'shiloh' : `mention-${pid}`,
        text: getPlaceName(pid),
        x: px,
        y: py,
        priority: isPhilistineDot || isLeshem16 ? 0 : isShiloh ? 2 : 4,
        variant: 'city',
        mentioned: true,
        symbolRadiusCss: labelSymR,
        mustPlace: isPhilistineDot || isLeshem16 || undefined,
        requiredPlaceIds: isPhilistineDot || isLeshem16 ? [pid] : undefined,
      });
    }

    const lotFocus = focusTribe ?? (s >= 10 && s <= 16 ? LOT_TRIBE_ORDER[s - 10] : null);
    const cityBlockers = protagonistPreBoxes.length ? [...uiBaseCss, ...protagonistPreBoxes] : uiBaseCss;
    if (lotFocus) this.drawTribeCities(lotFocus, gMarkers, labels, symbolBoxesCss, cityBlockers, frameBounds, scale, isMobile, plottedPlaceIds, mentionedPlaceSet, required);

    const [reliefMinLon, reliefMinLat, reliefMaxLon, reliefMaxLat] = RELIEF_META.image_bbox;
    const inReliefBounds = (coord: readonly [number, number]) =>
      coord[0] >= reliefMinLon && coord[0] <= reliefMaxLon && coord[1] >= reliefMinLat && coord[1] <= reliefMaxLat;
    const framePadSvg = 6 / Math.max(0.05, scale);
    const inLayoutFrameSvg = (sx: number, sy: number) =>
      sx >= layoutVb.x + framePadSvg && sx <= layoutVb.x + layoutVb.w - framePadSvg &&
      sy >= layoutVb.y + framePadSvg && sy <= layoutVb.y + layoutVb.h - framePadSvg;
    const outOfFrameEdgeIds: string[] = [];

    const markRequiredLabel = (pid: string) => {
      const nat = NATURAL_BY_PLACE_ID.get(pid);
      const name = getPlaceName(pid);
      const known = labels.find(label => label.id === pid || label.id === `mention-${pid}` ||
        label.text === name || (nat && (label.id === `nat-lbl-${nat.id}` || label.id === `nat-sea-${nat.id}`)));
      if (known) {
        known.requiredPlaceIds = [...(known.requiredPlaceIds ?? []), pid];
        if (nat) known.text = [...new Set(known.requiredPlaceIds.map(getPlaceName))].join('／');
        const keepTop = pid === 'place-jerusalem' && s === 10;
        known.priority = (keepTop ? 0 : Math.min(known.priority, 1)) as 0 | 1 | 2 | 3 | 4 | 5 | 6;
        known.mustPlace = true;
        return;
      }
      const coord = getPlaceCoord(pid);
      if (!coord) return;
      const [x, y] = project(...coord);
      if (!inReliefBounds(coord) || !inLayoutFrameSvg(x, y)) {
        outOfFrameEdgeIds.push(pid);
        return;
      }
      labels.push({ id: `required-${pid}`, text: name, x, y, priority: 1, variant: 'region',
        centerAnchor: true, allowLeader: false, mustPlace: true, requiredPlaceIds: [pid] });
    };
    required.forEach(markRequiredLabel);

    // 先依符號、本幕經文地點與已畫支派範圍避讓圖例位置，再讀取包含圖例在內的全部浮層矩形
    const legendAvoidBoxes = [...symbolBoxesCss];
    const legendExtraBoxes: ScreenBox[] = [];
    for (const pid of mentionedPlaceSet) {
      const coord = getPlaceCoord(pid);
      if (!coord) continue;
      const [px, py] = project(coord[0], coord[1]);
      legendExtraBoxes.push(this.makeSymbolBox(px, py, scale, 18, 14, 18, 14));
    }
    for (const lbl of labels) {
      if (lbl.variant === 'water' || lbl.variant === 'water-major') continue;
      legendExtraBoxes.push(this.makeSymbolBox(lbl.x, lbl.y, scale, 18, 12, 18, 12));
    }
    if (s === 17 && !focusTribe) {
      for (const tid of LOT_TRIBE_ORDER) {
        const tc = GEOM.tribes[tid]?.label;
        if (!tc) continue;
        const [tx, ty] = project(tc[0], tc[1]);
        legendAvoidBoxes.push(this.makeSymbolBox(tx, ty, scale, 34, 24, 34, 24));
      }
    }
    this.avoidLegendOverlap(legendAvoidBoxes, layoutVb, {
      drawnTribeIds: [...drawnTribeIds],
      extraBoxesCss: legendExtraBoxes,
    });
    const uiAllCss = this.getUiBlockBoxesCss(true, layoutVb);
    this.legendBox.classList.remove('is-measuring');

    const preferIds = prevScene === s ? this.lastPlacedLabelIds : undefined;
    const lblRes = layoutLabels(labels, scale, symbolBoxesCss, frameBounds, uiAllCss, isMobile, preferIds, WATER_POLYS_SVG, classifyBankZoneSvg);
    for (const symEl of lblRes.attachedSymbols) {
      gMarkers.append(symEl);
    }

    // 底圖範圍外或目前鏡頭外的關鍵方向標示（如西南角的「↙ 埃及」，絕不放進迦南境內）
    const placedEdgeIds = new Set<string>();
    const edgePriority = new Set(['place-egypt', 'place-lebo-hamath', 'place-shihor', 'place-brook-of-egypt']);
    const edgeTargets = [...new Set(outOfFrameEdgeIds)].filter((pid) => edgePriority.has(pid)).slice(0, 2);
    if (edgeTargets.length > 0 && !focusTribe) {
      const gEdgeDirs = svgEl('g', { class: 'jld-edge-dirs-layer' });
      const edgeFontSize = isMobile ? 14 : 13;
      const vcx = layoutVb.x + layoutVb.w / 2;
      const vcy = layoutVb.y + layoutVb.h / 2;
      const minBx = frameBounds.minX + 10;
      const maxBx = frameBounds.maxX - 10;
      const minBy = frameBounds.minY + 10;
      const maxBy = frameBounds.maxY - 10;
      const edgeOccupied = [...symbolBoxesCss, ...lblRes.placedBoxesCss];
      const placedLabelTexts = new Set(
        Array.from(lblRes.el.querySelectorAll('.jld-map-label')).map((n) => n.textContent?.trim() ?? ''),
      );
      const placedEdgeTexts = new Set<string>();

      for (const pid of edgeTargets) {
        const edgeName = getPlaceName(pid);
        if (placedLabelTexts.has(edgeName) || placedEdgeTexts.has(edgeName)) continue;
        const coord = getPlaceCoord(pid);
        if (!coord) continue;
        const [px, py] = project(coord[0], coord[1]);
        const vx = px - vcx;
        const vy = py - vcy;
        const deg = (Math.atan2(vy, vx) * 180) / Math.PI;
        const arrow = arrowForAngle(deg);
        const text = `${arrow} ${edgeName}`;
        const boxW = Math.ceil(text.length * edgeFontSize * 0.92 + 12);
        const boxH = Math.ceil(edgeFontSize + 8);
        const halfW = boxW / 2;
        const halfH = boxH / 2;
        const cxMid = (minBx + maxBx) / 2;
        const cyMid = (minBy + maxBy) / 2;
        const spanX = Math.max(20, (maxBx - minBx) / 2 - halfW);
        const spanY = Math.max(20, (maxBy - minBy) / 2 - halfH);
        const tx = Math.abs(vx) > 1e-4 ? spanX / Math.abs(vx) : Infinity;
        const ty = Math.abs(vy) > 1e-4 ? spanY / Math.abs(vy) : Infinity;
        const t = Math.min(tx, ty);
        const rawCx = cxMid + vx * t;
        const rawCy = cyMid + vy * t;

        const tangentOffsets = [0, 22, -22, 44, -44, 68, -68];
        const horizontalEdge = Math.abs(vy) * spanX >= Math.abs(vx) * spanY;
        let chosen: { cx: number; cy: number; box: ScreenBox } | null = null;
        for (const off of tangentOffsets) {
          const cx = Math.max(minBx + halfW, Math.min(maxBx - halfW, rawCx + (horizontalEdge ? off : 0)));
          const cy = Math.max(minBy + halfH, Math.min(maxBy - halfH, rawCy + (horizontalEdge ? 0 : off)));
          const b: ScreenBox = { left: cx - halfW, top: cy - halfH, right: cx + halfW, bottom: cy + halfH };
          if (uiAllCss.some((u) => boxesOverlap(b, u, 4))) continue;
          if (edgeOccupied.some((o) => boxesOverlap(b, o, 4))) continue;
          if (lblRes.placedLeadersCss.some((seg) => segmentIntersectsBox(seg, b, 3))) continue;
          chosen = { cx, cy, box: b };
          break;
        }
        if (!chosen) continue;
        edgeOccupied.push(chosen.box);
        lblRes.placedBoxesCss.push(chosen.box);
        placedEdgeIds.add(pid);
        placedEdgeTexts.add(edgeName);

        const invScale = 1 / Math.max(0.05, scale);
        const gItem = svgEl('g', {
          class: 'jld-edge-dir',
          'data-edge-dir': pid,
          'data-scripture-places': pid,
          transform: `translate(${(chosen.cx * invScale).toFixed(2)}, ${(chosen.cy * invScale).toFixed(2)})`,
        });
        const scaled = svgEl('g', {
          style: 'transform: scale(var(--jld-inv-zoom, 1)); transform-origin: 0 0; transform-box: view-box;',
        });
        scaled.append(
          svgEl('rect', {
            class: 'jld-edge-dir-pill',
            x: (-halfW).toFixed(1),
            y: (-halfH).toFixed(1),
            width: boxW.toFixed(1),
            height: boxH.toFixed(1),
            rx: '4',
          }),
          svgEl('text', {
            class: 'jld-edge-dir-text',
            x: '0',
            y: (edgeFontSize * 0.36).toFixed(1),
            'text-anchor': 'middle',
            'font-size': String(edgeFontSize),
          }, text),
        );
        gItem.append(scaled);
        gEdgeDirs.append(gItem);
      }
      if (gEdgeDirs.childElementCount > 0) lblRes.el.append(gEdgeDirs);
    }

    const allOccAfterLabels = [...symbolBoxesCss, ...lblRes.placedBoxesCss];
    const dotBoxes = this.flushClusterDots(pendingDots, gMarkers, allOccAfterLabels, uiAllCss, scale, isMobile, layoutVb, lblRes.placedLeadersCss);
    const gapOccCss = [...allOccAfterLabels, ...dotBoxes];

    const surveyorSpecs: NonNullable<MapView['storyCache']>['surveyorSpecs'] = [];
    if ((s === 7 || s === 9) && gSurveyors && gatherInfo) {
      const placedSpreadBoxes = [...allOccAfterLabels, ...dotBoxes];
      const placedSpreadSurveyors: ScreenBox[] = [];
      for (let i = 0; i < GEOM.survey.length; i++) {
        const [gx, gy] = gatherInfo.positions[i] ?? [0, 0];
        const [tx, ty] = project(GEOM.survey[i][0], GEOM.survey[i][1]);
        const placedSpread = this.placeSurveyorNonOverlapping(tx, ty, scale, placedSpreadBoxes, uiAllCss, frameBounds, survDims.halfW, survDims.halfH, placedSpreadSurveyors, isSurveyorSpreadAllowedSvg, 44, true, lblRes.placedLeadersCss);
        if (!placedSpread) continue;
        const spreadX = placedSpread.px;
        const spreadY = placedSpread.py;
        placedSpreadSurveyors.push(placedSpread.box);
        gapOccCss.push(placedSpread.box);
        surveyorSpecs.push({ gx, gy, tx, ty, spreadX, spreadY });
        const node = createSurveyorMarker(gx, gy, isMobile, 1, survDims.haloW, frameW);
        surveyorNodes.push(node);
        gSurveyors.append(node);
      }
    }

    if (s !== 17 && s !== 20 && s !== 21 && state.mentionedPlaceIds) {
      this.appendStoryMentionClusters(state.mentionedPlaceIds, gMarkers, gapOccCss, uiAllCss, frameBounds, scale, lblRes.placedLeadersCss);
    }
    this.flushGapEndCaps(pendingGapEnds, gapOccCss, uiAllCss, scale, frameBounds, layoutVb, lblRes.placedLeadersCss);

    const labelledPlaceIds = new Set<string>(placedEdgeIds);
    for (const node of lblRes.el.querySelectorAll<SVGElement>('[data-lbl-id]')) {
      const lblId = node.dataset.lblId ?? '';
      if (lblId.startsWith('required-')) labelledPlaceIds.add(lblId.slice('required-'.length));
      else if (lblId.startsWith('mention-')) labelledPlaceIds.add(lblId.slice('mention-'.length));
      else if (lblId.startsWith('place-')) labelledPlaceIds.add(lblId);
      const reqAttr = node.getAttribute('data-scripture-places');
      if (reqAttr) {
        for (const pid of reqAttr.split(/[\s,]+/).filter(Boolean)) labelledPlaceIds.add(pid);
      }
      const txt = node.textContent ?? '';
      for (const pid of required) {
        if (txt.includes(getPlaceName(pid))) labelledPlaceIds.add(pid);
      }
    }
    if (focusTribe) {
      for (const pid of plottedPlaceIds) labelledPlaceIds.add(pid);
    }
    this.callbacks.onStoryPlaceSummary?.({
      scene: s,
      labelledPlaceIds,
      requiredPlaceIds: focusTribe ? this.tribeCities(focusTribe) : (state.requiredPlaceIds ?? []),
    });

    this.lastPlacedLabelBoxesCss = lblRes.placedBoxesCss;
    this.lastSymbolBoxesCss = symbolBoxesCss;
    this.lastPlacedLabelIds = new Set(lblRes.placedIds);

    this.storyCache = {
      key: cacheKey,
      scale,
      frameBounds,
      staticSymbolBoxesCss: [...symbolBoxesCss, ...dotBoxes],
      lockedLabelBoxesCss: lblRes.placedBoxesCss,
      uiBaseCss: uiAllCss,
      isMobile,
      mapWidthCss: frameW,
      survDims,
      shilohGlowEl,
      surveyorsLayer: gSurveyors,
      surveyorNodes,
      surveyorSpecs,
      lotRevealPaths,
      lotRevealClusters,
      lotNeutralEls,
      lotColorEls,
      lotLabelId,
      lotLabelEl: lotLabelId ? lblRes.el.querySelector(`[data-lbl-id="${lotLabelId}"]`) : null,
      s20LeviteNodes,
      s2TribeNodes,
    };

    this.dynamicLayer.append(
      gFillsHalos,
      gHydro,
      gBoundaries,
      gMarkers,
      lblRes.el,
      ...(gSurveyors ? [gSurveyors] : []),
      gInteractive,
    );

    this.updateStoryDynamicProgress(s, p);
    this.bindPointDescriptions();
    this.queueLegendUpdate();
  }

  private createStandardPlaceMarker(
    opts: MarkerOptions & { fill?: string; glow?: boolean; isShiloh?: boolean },
  ): SVGGElement {
    const isShiloh = Boolean(
      opts.isShiloh ||
      opts.placeId === 'place-shiloh' ||
      (opts.placeId && getSameSiteIds(opts.placeId).includes('place-shiloh')),
    );
    if (isShiloh) {
      return createShilohTentMarker(opts);
    }
    return createCityMarker(opts);
  }

  renderWorkbench(state: AppState, focusStage = false) {
    const prevTab = this.lastAppState?.tab;
    const prevStage = this.lastAppState?.stepperStage;
    const prevTribe = this.lastAppState?.selectedTribeId;
    const prevSegment = this.lastAppState?.selectedSegmentId;
    this.lastAppState = state;

    if (state.selectedTribeId && prevTribe !== state.selectedTribeId) {
      this.manualZoomed = false;
      this.applyViewBox(bboxToViewBox(this.tribeCamera(state.selectedTribeId), this.getAspect()));
    } else if (state.selectedSegmentId && prevSegment !== state.selectedSegmentId) {
      const coordinates = BOUNDARY_FC.features.flatMap(part => String(part.id).startsWith(state.selectedSegmentId + '/') && part.geometry?.type === 'LineString' ? part.geometry.coordinates as [number, number][] : []);
      if (coordinates.length) {
        const x = coordinates.map(p => p[0]);
        const y = coordinates.map(p => p[1]);
        this.applyViewBox(bboxToViewBox([Math.min(...y)-0.13, Math.min(...x)-0.13, Math.max(...y)+0.13, Math.max(...x)+0.13], this.getAspect()));
      }
    } else if ((prevTribe && !state.selectedTribeId && !state.selectedPlaceId) || focusStage || (prevTab !== state.tab && !state.selectedPlaceId && !this.manualZoomed) || (state.tab === 'split' && prevStage !== state.stepperStage)) {
      const bbox = state.tab === 'split' ? STAGE_BBOX[state.stepperStage] : DEFAULT_WORKBENCH_BBOX;
      this.animateTo(bboxToViewBox(bbox, this.getAspect()), false);
    } else if (this.viewBox.w === RELIEF_META.width && !prevTab) {
      this.applyViewBox(bboxToViewBox(DEFAULT_WORKBENCH_BBOX, this.getAspect()));
    }

    const isMobile = window.innerWidth < 1024;
    const scale = this.getScaleCssPerSvg();
    const isOverview = this.viewBox.w > 220;
    const frameBounds = this.getFrameBoundsCss();

    const activeInSvg = document.activeElement instanceof SVGElement && this.svg.contains(document.activeElement)
      ? document.activeElement
      : null;
    const activeRestoreSelector = activeInSvg?.getAttribute('data-place-id')
      ? `[data-place-id="${activeInSvg.getAttribute('data-place-id')}"]`
      : activeInSvg?.getAttribute('data-segment-id')
        ? `[data-segment-id="${activeInSvg.getAttribute('data-segment-id')}"]`
        : null;

    this.dynamicLayer.replaceChildren();
    this.hidePointInfo();
    this.edgePillBtn.hidden = true;

    const gFillsHalos = svgEl('g', { id: `layer-fills-halos-${this.mode}` });
    const gHydro = svgEl('g', { id: `layer-hydro-${this.mode}` });
    const gBoundaries = svgEl('g', { id: `layer-boundaries-${this.mode}` });
    const gMarkers = svgEl('g', { id: `layer-markers-${this.mode}` });
    const gInteractive = svgEl('g', { id: `layer-interactive-${this.mode}` });
    this.gInteractive = gInteractive;

    const labels: LabelCandidate[] = [];
    const symbolBoxesCss: ScreenBox[] = [];
    const uiBaseCss = this.getUiBlockBoxesCss(false);
    const pendingDots: SettlementDot[] = [];
    const pendingGapEnds: PendingGapEnd[] = [];

    const canPlaceSymbol = (box: ScreenBox, isSelected = false): boolean => {
      if (
        box.left < frameBounds.minX + 4 ||
        box.right > frameBounds.maxX - 4 ||
        box.top < frameBounds.minY + 4 ||
        box.bottom > frameBounds.maxY - 4
      ) {
        return false;
      }
      if (!isSelected && uiBaseCss.some((u) => boxesOverlap(box, u, 5))) return false;
      return !symbolBoxesCss.some((b) => boxesOverlap(box, b, 3));
    };

    const isTaken = state.tab === 'taken';
    const isLive = state.tab === 'live';
    const showKanah = state.tab === 'split';
    const tribeFillOp = isTaken ? 0.05 : isLive ? (state.showTribes && state.showLevite ? 0.10 : state.showTribes ? 0.28 : 0.03) : 0.34;
    const tribeStrokeOp = isTaken ? 0.78 : isLive && !state.showTribes ? 0.62 : 0.88;

    const wbMentionNat = new Set<string>();
    const wbMentionPlaces = new Set<string>();
    if (state.selectedSegmentId?.startsWith('seg-kanah')) wbMentionNat.add('kanah');
    if (state.selectedTribeId && GEOM.tribes[state.selectedTribeId]) {
      for (const pid of GEOM.tribes[state.selectedTribeId].placeIds ?? []) {
        if (isRegionLabelPlace(pid)) wbMentionPlaces.add(pid);
      }
    }
    if (state.selectedPlaceId) {
      wbMentionPlaces.add(state.selectedPlaceId);
      const nat = NATURAL_HIGHLIGHT_BY_PLACE_ID.get(state.selectedPlaceId);
      if (nat) wbMentionNat.add(nat.id);
    }

    this.renderNaturalLayer({
      gHydro,
      gMarkers,
      labels,
      symbolBoxesCss,
      uiBlocksCss: uiBaseCss,
      scale,
      isMobile,
      mentionedNatIds: wbMentionNat,
      mentionedPlaceIds: wbMentionPlaces,
      selectedPlaceId: state.selectedPlaceId,
      interactive: true,
      dimWater: isTaken,
    });

    // 10.2 若選中地點為「大概在這一帶」且具 spanKm，在 Layer 2 畫出淡半透明範圍虛線圈
    if (state.selectedPlaceId) {
      const selGp = GEOM.places[state.selectedPlaceId];
      const selCert = getPlaceCertainty(state.selectedPlaceId);
      const selCoord = getPlaceCoord(state.selectedPlaceId);
      if (selCert === 'area' && selGp?.spanKm && selGp.spanKm > 0 && selCoord) {
        const [sx, sy] = project(selCoord[0], selCoord[1]);
        const rSvg = metersToSvgRadius(selCoord[0], selCoord[1], selGp.spanKm * 1000);
        gFillsHalos.append(
          svgEl('circle', {
            cx: sx.toFixed(2),
            cy: sy.toFixed(2),
            r: Math.max(8, rSvg).toFixed(2),
            'data-map-kind': 'area-outline',
            fill: 'var(--jld-ink-3, #575b63)',
            'fill-opacity': '0.08',
            stroke: 'var(--jld-city-approx-stroke, #464e5a)',
            'stroke-width': '1.5',
            'stroke-dasharray': '4 3',
            'vector-effect': 'non-scaling-stroke',
          }),
        );
      }
    }

    const donorTribeHighlight = new Set<string>();
    if (isLive && state.selectedPlaceId) {
      const lev = SAMPLES.leviteCities.find((c) => c.placeId === state.selectedPlaceId);
      if (lev) lev.donors.forEach((d) => donorTribeHighlight.add(d));
    }

    const kanahFeatureList = BOUNDARY_FC.features
      .filter((feat) => feat.geometry?.type === 'LineString' && String(feat.id ?? '').startsWith('seg-kanah-'))
      .map((feat) => ({
        id: String(feat.id),
        coords: feat.geometry && feat.geometry.type === 'LineString' ? (feat.geometry.coordinates as [number, number][]) : [],
        dashed: GEOM.parts[String(feat.id)]?.drawing === 'dashed',
      }));
    const suppressKanahParts = new Set<string>(
      showKanah ? kanahFeatureList.map((k) => k.id) : [],
    );

    for (const [id] of Object.entries(GEOM.tribes)) {
      const st = TRIBE_STYLES[id];
      if (!st) continue;
      const isSelectedTribe = state.selectedTribeId === id;
      const isDonorHighlight = donorTribeHighlight.has(id);
      const activeDim = state.tab === 'split' && state.stepperStage === 'east' && st.stage !== '河東';
      const opFill = isSelectedTribe ? 0.40 : state.selectedTribeId ? 0.06 : activeDim ? 0.12 : isDonorHighlight ? 0.14 : tribeFillOp;
      const opStroke = isSelectedTribe ? 0.95 : state.selectedTribeId ? 0.24 : isDonorHighlight ? 0.72 : tribeStrokeOp;

      this.drawTribeTerritory({
        id,
        gFillsHalos,
        gBoundaries,
        labels,
        pendingDots,
        pendingGapEnds,
        fillOpacity: opFill,
        strokeOpacity: opStroke,
        showName: state.selectedTribeId ? isSelectedTribe : !isTaken && (isLive ? state.showTribes : true),
        lotNum: isSelectedTribe && st.lot ? st.lot : null,
        labelPriority: isLive && state.showRefuge ? 4 : 2,
        scale,
        interactive: true,
        isSelectedTribe,
        contextDim: !!state.selectedTribeId && !isSelectedTribe,
        suppressDots: isSelectedTribe,
        suppressLineIds: suppressKanahParts,
      });
    }

    if (showKanah) {
      const kanahDefs: Array<{
        id: string;
        label: string;
        parts: Array<{ coords: [number, number][]; dashed: boolean }>;
        disconnect?: boolean;
      }> = [
        {
          id: 'seg-kanah-01',
          label: '加拿河第一段',
          parts: kanahFeatureList
            .filter((k) => k.id.startsWith('seg-kanah-01/'))
            .map((k) => ({ coords: k.coords, dashed: true })),
          disconnect: true,
        },
        {
          id: 'seg-kanah-03',
          label: '加拿河第三段',
          parts: kanahFeatureList
            .filter((k) => k.id.startsWith('seg-kanah-03/'))
            .map((k) => ({ coords: k.coords, dashed: k.dashed })),
        },
        {
          id: 'seg-kanah-04',
          label: '加拿河第四段',
          parts: kanahFeatureList
            .filter((k) => k.id.startsWith('seg-kanah-04/'))
            .map((k) => ({ coords: k.coords, dashed: true })),
          disconnect: true,
        },
      ];

      // seg-kanah-02：書17:9「下到加拿河的南邊」為側向標示，沿資料河道南側畫側帶並標側別
      const kanahNat = GEOM.natural['kanah'];
      const kanahLines = kanahNat ? naturalGeometryToPaths(kanahNat) : [];
      if (kanahLines.length > 0) {
        const isSideSel = state.selectedSegmentId === 'seg-kanah-02';
        const sideGroup = svgEl('g', {
          class: 'jld-seg-group',
          tabindex: '0',
          role: 'button',
          'data-segment-id': 'seg-kanah-02',
          'aria-label': '界線：加拿河第二段（南歸以法蓮）',
        });
        const southOffsetSvg = 5.5 / Math.max(0.1, scale);
        for (const line of kanahLines) {
          const offsetPath = line
            .map(([lo, la], idx) => {
              const [sx, sy] = project(lo, la);
              return `${idx === 0 ? 'M' : 'L'}${sx.toFixed(2)},${(sy + southOffsetSvg).toFixed(2)}`;
            })
            .join(' ');
          if (isSideSel) {
            sideGroup.append(svgEl('path', { d: offsetPath, class: 'jld-seg-halo-sel', 'stroke-dasharray': '4 4' }));
          }
          sideGroup.append(svgEl('path', { d: offsetPath, class: 'jld-seg-focus' }));
          sideGroup.append(
            svgEl('path', {
              d: offsetPath,
              class: 'jld-seg-line',
              'data-map-kind': isSideSel ? 'kanah-side boundary-selected' : 'kanah-side',
              stroke: isSideSel ? '#b53426' : '#79963d',
              'stroke-width': isSideSel ? '3.4' : '1.8',
              'stroke-dasharray': '3 4',
              'stroke-opacity': isSideSel ? '0.96' : '0.68',
            }),
          );
          sideGroup.append(svgEl('path', { d: offsetPath, class: 'jld-seg-hit' }));
        }
        sideGroup.addEventListener('click', (e) => {
          e.stopPropagation();
          this.callbacks.onSelectSegment?.('seg-kanah-02', '加拿河第二段');
        });
        sideGroup.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            e.stopPropagation();
            this.callbacks.onSelectSegment?.('seg-kanah-02', '加拿河第二段');
          }
        });
        gBoundaries.append(sideGroup);

        if (isSideSel || !isOverview) {
          const anchorSvg = pickVisibleLinePoint(kanahLines, this.viewBox, kanahNat.label, false);
          if (anchorSvg) {
            labels.push({
              id: 'kanah-side-south',
              text: '南歸以法蓮',
              x: anchorSvg[0],
              y: anchorSvg[1] + 14 / Math.max(0.1, scale),
              priority: isSideSel ? 1 : 5,
              variant: 'region',
              centerAnchor: true,
              opacity: isSideSel ? 1 : 0.85,
            });
          }
        }
      }

      for (const seg of kanahDefs) {
        const isSel = state.selectedSegmentId === seg.id;
        const segGroup = svgEl('g', {
          class: 'jld-seg-group',
          tabindex: '0',
          role: 'button',
          'data-segment-id': seg.id,
          'aria-label': `界線：${seg.label}`,
        });
        for (const ptItem of seg.parts) {
          const d = pointsToPath(ptItem.coords, false);
          const dashAttr = seg.disconnect ? '2 6' : ptItem.dashed ? '7 5' : null;
          if (isSel) {
            segGroup.append(svgEl('path', { d, class: 'jld-seg-halo-sel', 'stroke-dasharray': dashAttr }));
          }
          segGroup.append(svgEl('path', { d, class: 'jld-seg-focus' }));
          const segStroke = isSel ? '#b53426' : 'var(--jld-t-manasseh-w-stroke, #2d5840)';
          segGroup.append(
            svgEl('path', {
              d,
              class: 'jld-boundary-casing',
              'stroke-width': isSel ? '6.0' : seg.disconnect ? '3.4' : '4.0',
              'stroke-dasharray': dashAttr,
              'stroke-opacity': '0.72',
            }),
          );
          segGroup.append(
            svgEl('path', {
              d,
              class: 'jld-seg-line',
              'data-map-kind': `${seg.disconnect ? 'boundary-gap' : ptItem.dashed ? 'boundary-dashed' : 'boundary-solid'}${isSel ? ' boundary-selected' : ''}`,
              stroke: segStroke,
              'stroke-width': isSel ? '4.5' : seg.disconnect ? '1.9' : '2.4',
              'stroke-dasharray': dashAttr,
              'stroke-opacity': isSel ? '1' : '0.9',
            }),
          );
          if (seg.disconnect && ptItem.coords.length >= 2) {
            const p0 = project(ptItem.coords[0][0], ptItem.coords[0][1]);
            const p1 = project(ptItem.coords[ptItem.coords.length - 1][0], ptItem.coords[ptItem.coords.length - 1][1]);
            pendingGapEnds.push({ px: p0[0], py: p0[1], stroke: segStroke, opacity: 0.92, targetGroup: segGroup });
            pendingGapEnds.push({ px: p1[0], py: p1[1], stroke: segStroke, opacity: 0.92, targetGroup: segGroup });
          }
          segGroup.append(svgEl('path', { d, class: 'jld-seg-hit' }));
        }
        segGroup.addEventListener('click', (e) => {
          e.stopPropagation();
          this.callbacks.onSelectSegment?.(seg.id, seg.label);
        });
        segGroup.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            e.stopPropagation();
            this.callbacks.onSelectSegment?.(seg.id, seg.label);
          }
        });
        gBoundaries.append(segGroup);
      }
    }

    // 分頁：土地怎麼分
    if (state.selectedTribeId) {
      this.drawTribeCities(state.selectedTribeId, gMarkers, labels, symbolBoxesCss, uiBaseCss, frameBounds, scale, isMobile, new Set());
    }
    if (state.tab === 'split' && !state.selectedTribeId) {
      const candidateIds = new Set<string>([
        'place-gezer',
        'place-debir',
        'place-shiloh',
        'place-gilgal',
        'place-hebron',
        'place-timnath-serah',
        'place-jerusalem',
        'place-tappuah-ephraim',
        'place-heshbon',
        'place-aroer-arnon',
      ]);
      if (state.selectedPlaceId && !NATURAL_BY_PLACE_ID.has(state.selectedPlaceId)) {
        candidateIds.add(state.selectedPlaceId);
      }

      const siteGroups = new Map<string, string[]>();
      for (const pid of candidateIds) {
        const gp = GEOM.places[pid];
        if (isRegionLabelPlace(pid) || gp?.category === '山') continue;
        if (!getPlaceCoord(pid)) continue;
        const sk = getCanonicalSiteKey(pid);
        const arr = siteGroups.get(sk) ?? [];
        if (!arr.includes(pid)) arr.push(pid);
        siteGroups.set(sk, arr);
      }

      const cityItems = [...siteGroups.values()]
        .map((groupIds) => {
          const pid = state.selectedPlaceId && groupIds.includes(state.selectedPlaceId) ? state.selectedPlaceId : groupIds[0];
          const coord = getPlaceCoord(pid);
          if (!coord) return null;
          const isSel = Boolean(state.selectedPlaceId && groupIds.includes(state.selectedPlaceId));
          const isShiloh = groupIds.includes('place-shiloh');
          const certainty = getPlaceCertainty(pid);
          const half = isSel ? 18 : isShiloh ? 15 : certainty === 'multi' ? 12 : 9.5;
          const name = groupIds.length > 1 ? formatMergedSiteName(groupIds) : getPlaceName(pid);
          const isDanLeshem = state.selectedTribeId === 'allot-dan' && groupIds.includes('place-leshem');
          return {
            pid,
            groupIds,
            name,
            lon: coord[0],
            lat: coord[1],
            isSel,
            certainty,
            halfW: half,
            halfH: half,
            priority: (isSel ? 1 : isDanLeshem ? 3 : pid === 'place-gezer' || pid === 'place-debir' || pid === 'place-shiloh' ? 4 : 6) as 1 | 3 | 4 | 6,
            render: (px: number, py: number) =>
              this.createStandardPlaceMarker({
                x: px,
                y: py,
                placeId: pid,
                selected: isSel,
                certainty,
                isMobile,
                ariaLabel: name,
                merged: name.includes('／'),
                isShiloh,
                onClick: () => this.callbacks.onSelectPlace?.(pid, name),
              }),
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      const placedSplitIds = new Set<string>();
      const grouped = clusterByScreenDist(cityItems, scale, isMobile ? 24 : 20);
      for (const { anchor: item, hiddenItems } of grouped) {
        const [px, py] = project(item.lon, item.lat);
        const box = this.makeSymbolBox(px, py, scale, item.halfW, item.halfH, item.halfW, item.halfH);
        if (!canPlaceSymbol(box, item.isSel)) continue;
        const marker = item.render(px, py);
        this.addClusterPointNames(marker, hiddenItems.map((hidden) => hidden.name));
        gMarkers.append(marker);
        symbolBoxesCss.push(box);
        for (const gid of item.groupIds) placedSplitIds.add(gid);

        if (hiddenItems.length > 0) {
          const badgeSlot = pickClusterBadgeOffset(px * scale, py * scale, symbolBoxesCss, uiBaseCss, frameBounds);
          if (badgeSlot) {
            symbolBoxesCss.push(badgeSlot.box);
            gMarkers.append(buildClusterBadge(px, py, badgeSlot.dx, badgeSlot.dy, hiddenItems.map((hidden) => hidden.name)));
          }
        }
        if (item.isSel || item.priority <= 4 || !isOverview) {
          labels.push({
            id: item.pid,
            text: item.name,
            x: px,
            y: py,
            priority: item.isSel ? 1 : item.priority,
            variant: item.isSel ? 'selected' : 'city',
            symbolRadiusCss: item.halfW,
          });
        }
      }
      void placedSplitIds;
    }

    // 分頁：人怎麼住
    if (state.tab === 'live') {
      const levBySite = new Map<string, Array<{
        meta: (typeof SAMPLES.leviteCities)[number];
        coord: [number, number];
        faded: boolean;
        isSel: boolean;
      }>>();
      for (const meta of SAMPLES.leviteCities) {
        const gl = GEOM.levite.find((x) => x.grantId === meta.id);
        const coord = gl && gl.lon !== null && gl.lat !== null
          ? ([gl.lon, gl.lat] as [number, number])
          : getPlaceCoord(meta.placeId);
        if (!coord) continue;
        if (!(state.showLevite || (state.showRefuge && meta.refuge))) continue;
        const faded = Boolean(state.leviteClan && state.leviteClan !== meta.clan);
        const siteIds = getSameSiteIds(meta.placeId);
        const isSel = Boolean(state.selectedPlaceId && siteIds.includes(state.selectedPlaceId));
        const sk = `${meta.clan}:${getCanonicalSiteKey(meta.placeId)}`;
        const arr = levBySite.get(sk) ?? [];
        arr.push({ meta, coord, faded, isSel });
        levBySite.set(sk, arr);
      }

      const levItems = [...levBySite.values()].map((group) => {
        const primary = group.find((g) => g.isSel) ?? group.find((g) => !g.faded) ?? group[0];
        const meta = primary.meta;
        const coord = primary.coord;
        const isSel = group.some((g) => g.isSel);
        const faded = group.every((g) => g.faded);
        const isRefuge = group.some((g) => g.meta.refuge);
        const certainty = getPlaceCertainty(meta.placeId);
        const half = isSel ? 17 : isRefuge ? 14 : certainty === 'multi' ? 11.5 : 9.5;
        const placeIds = [...new Set(group.map((g) => g.meta.placeId))];
        const labelText = placeIds.length > 1 ? formatMergedSiteName(placeIds) : meta.name;
        const activePriority = isSel ? 1 : !faded ? (isRefuge ? 2 : 3) : isRefuge ? 5 : 6;
        return {
          grantId: meta.id,
          name: labelText,
          clan: meta.clan,
          refuge: isRefuge,
          lon: coord[0],
          lat: coord[1],
          placeId: meta.placeId,
          siteIds: getSameSiteIds(meta.placeId),
          isSel,
          faded,
          certainty,
          halfW: half,
          halfH: half,
          priority: activePriority,
          render: (px: number, py: number) =>
            createLeviteMarker({
              x: px,
              y: py,
              placeId: meta.placeId,
              clan: meta.clan,
              refuge: state.showRefuge && isRefuge,
              selected: isSel,
              faded,
              certainty,
              isMobile,
              merged: labelText.includes('／'),
              ariaLabel: `${labelText}（${meta.clan}${isRefuge ? '，逃城' : ''}）`,
              onClick: () => this.callbacks.onSelectPlace?.(meta.placeId, labelText),
            }),
        };
      });

      const renderedSiteKeys = new Set(levItems.map((x) => getCanonicalSiteKey(x.placeId)));
      const activeLevItems = state.leviteClan ? levItems.filter((x) => !x.faded) : levItems;
      const fadedLevItems = state.leviteClan ? levItems.filter((x) => x.faded) : [];

      const groupedActive = clusterByScreenDist(activeLevItems, scale, isMobile ? 21 : 18, item => item.clan);
      for (const { anchor: l, hiddenItems } of groupedActive) {
        let [px, py] = project(l.lon, l.lat);
        let box = this.makeSymbolBox(px, py, scale, l.halfW, l.halfH, l.halfW, l.halfH);
        if (!canPlaceSymbol(box, l.isSel || l.refuge)) {
          if (px < this.viewBox.x || px > this.viewBox.x + this.viewBox.w || py < this.viewBox.y || py > this.viewBox.y + this.viewBox.h) continue;
          const alternate = this.relocateLevite(px, py, l.halfW, scale, symbolBoxesCss, uiBaseCss, frameBounds, gBoundaries);
          if (!alternate) continue;
          ({ px, py, box } = alternate);
        }
        const marker = l.render(px, py);
        this.addClusterPointNames(marker, hiddenItems.map((hidden) => hidden.name));
        gMarkers.append(marker);
        symbolBoxesCss.push(box);

        if (hiddenItems.length > 0 && !l.faded) {
          const badgeSlot = pickClusterBadgeOffset(px * scale, py * scale, symbolBoxesCss, uiBaseCss, frameBounds);
          if (badgeSlot) {
            symbolBoxesCss.push(badgeSlot.box);
            gMarkers.append(buildClusterBadge(px, py, badgeSlot.dx, badgeSlot.dy, hiddenItems.map((hidden) => hidden.name), l.clan, hiddenItems.map(hidden => hidden.grantId)));
          }
        }
        const showLabel = l.isSel || l.refuge || Boolean(state.leviteClan && !l.faded) || !isOverview;
        if (showLabel) {
          labels.push({
            id: l.grantId,
            text: l.name,
            x: px,
            y: py,
            priority: l.isSel ? 1 : l.refuge ? 2 : state.leviteClan && !l.faded ? 3 : 6,
            variant: l.isSel ? 'selected' : 'city',
            opacity: l.faded ? 0.28 : 1,
            symbolRadiusCss: l.halfW,
          });
        }
      }

      // 篩選單一組別時，其餘半透明點只在空隙繪出，絕不吞併或遮住亮起組別的城
      for (const l of fadedLevItems) {
        const [px, py] = project(l.lon, l.lat);
        const box = this.makeSymbolBox(px, py, scale, l.halfW, l.halfH, l.halfW, l.halfH);
        if (!canPlaceSymbol(box, false)) continue;
        gMarkers.append(l.render(px, py));
        symbolBoxesCss.push(box);
        if (l.isSel || (l.refuge && state.showRefuge)) {
          labels.push({
            id: l.grantId,
            text: l.name,
            x: px,
            y: py,
            priority: l.isSel ? 1 : 5,
            variant: l.isSel ? 'selected' : 'city',
            opacity: 0.42,
            symbolRadiusCss: l.halfW,
          });
        }
      }

      if (
        state.selectedPlaceId &&
        !renderedSiteKeys.has(getCanonicalSiteKey(state.selectedPlaceId)) &&
        !NATURAL_BY_PLACE_ID.has(state.selectedPlaceId) &&
        !isRegionLabelPlace(state.selectedPlaceId)
      ) {
        const coord = getPlaceCoord(state.selectedPlaceId);
        if (coord) {
          const [px, py] = project(coord[0], coord[1]);
          const name = getPlaceName(state.selectedPlaceId);
          const box = this.makeSymbolBox(px, py, scale, 18, 18, 18, 18);
          if (canPlaceSymbol(box, true)) {
            gMarkers.append(
              this.createStandardPlaceMarker({
                x: px,
                y: py,
                placeId: state.selectedPlaceId,
                selected: true,
                certainty: getPlaceCertainty(state.selectedPlaceId),
                isMobile,
                ariaLabel: name,
                onClick: () => this.callbacks.onSelectPlace?.(state.selectedPlaceId!, name),
              }),
            );
            symbolBoxesCss.push(box);
            labels.push({ id: state.selectedPlaceId, text: name, x: px, y: py, priority: 1, variant: 'selected', symbolRadiusCss: 18 });
          }
        }
      }
    }

    // 分頁：實際取得多少
    if (state.tab === 'taken') {
      for (const u of GEOM.unconquered) {
        if (u.ring && u.ring.length > 0) {
          gFillsHalos.append(
            svgEl('path', {
              d: pointsToPath(u.ring, true),
              fill: `url(#jld-hatch-${this.mode})`,
              'data-map-kind': 'unconquered-hatch',
              stroke: 'var(--jld-unconq, #783c2a)',
              'stroke-width': '1.8',
              'stroke-dasharray': '6 5',
              'stroke-opacity': '0.92',
              'vector-effect': 'non-scaling-stroke',
            }),
          );
        } else if (u.label) {
          const [ux, uy] = project(u.label[0], u.label[1]);
          gFillsHalos.append(
            svgEl('circle', {
              cx: ux.toFixed(1),
              cy: uy.toFixed(1),
              r: '110',
              fill: `url(#jld-hatch-${this.mode})`,
              mask: `url(#jld-hatch-soft-${this.mode})`,
              'data-map-kind': 'unconquered-hatch',
            }),
          );
        }
        if (u.label) {
          const [lx, ly] = project(u.label[0], u.label[1]);
          labels.push({ id: `taken-${u.id}`, text: u.name, x: lx, y: ly, priority: 2, variant: 'unconq', centerAnchor: true });
        }
      }

      const bySite = new Map<string, { placeIds: string[]; jos?: TakenRecord; jdg?: TakenRecord; judgesRefOnly?: boolean }>();
      for (const rec of TAKEN_RECORDS) {
        if (rec.kind === '未得之地' || (rec.book === '士' && !state.showJudges1)) continue;
        const cat = GEOM.places[rec.placeId]?.category;
        if (isRegionLabelPlace(rec.placeId) || cat === '山' || cat === '海' || cat === '河') continue;
        const sk = getCanonicalSiteKey(rec.placeId);
        const entry = bySite.get(sk) ?? { placeIds: [] };
        if (!entry.placeIds.includes(rec.placeId)) entry.placeIds.push(rec.placeId);
        if (rec.book === '書') entry.jos = rec;
        else entry.jdg = rec;
        bySite.set(sk, entry);
      }

      if (state.showJudges1) {
        for (const extraPid of ['place-bezek', 'place-arad', 'place-city-of-palms']) {
          const coord = getPlaceCoord(extraPid);
          if (!coord) continue;
          const sk = getCanonicalSiteKey(extraPid);
          const entry = bySite.get(sk) ?? { placeIds: [], judgesRefOnly: true };
          for (const sid of getSameSiteIds(extraPid)) {
            if (!entry.placeIds.includes(sid)) entry.placeIds.push(sid);
          }
          entry.judgesRefOnly = !entry.jos && !entry.jdg;
          bySite.set(sk, entry);
        }
      }

      const KEY_TAKEN_IDS = new Set([
        'place-gezer', 'place-jerusalem', 'place-leshem', 'place-megiddo', 'place-gaza',
        'place-acco', 'place-ahlab', 'place-aphik', 'place-bezek', 'place-arad', 'place-city-of-palms', 'place-jericho',
      ]);

      const takenItems = [...bySite.values()]
        .map((group) => {
          const placeId = state.selectedPlaceId && group.placeIds.includes(state.selectedPlaceId)
            ? state.selectedPlaceId
            : group.jos?.placeId ?? group.jdg?.placeId ?? group.placeIds[0];
          const coord = getPlaceCoord(placeId);
          if (!coord) return null;

          const primary = group.jos ?? group.jdg;
          const secondaryAction = primary && primary.actions.length > 1 ? primary.actions[1].action : null;
          const allSummary = primary
            ? primary.actions.map((a) => (a.tribeLabel ? `${a.tribeLabel}・${a.actionLabel}` : a.actionLabel)).join('；')
            : '約書亞死後的記載（士師記第1章）';
          const isSel = Boolean(state.selectedPlaceId && group.placeIds.includes(state.selectedPlaceId));
          const hasBadge = Boolean(group.jos && group.jdg) || Boolean(secondaryAction);
          const certainty = getPlaceCertainty(placeId);
          const baseHalf = certainty === 'multi' ? (isMobile ? 12 : 11) : (isMobile ? 8.5 : 7.5);
          const halfW = isSel ? 18 : hasBadge ? 17 : baseHalf;
          const halfH = halfW;
          const displayName = group.placeIds.length > 1 ? formatMergedSiteName(group.placeIds) : getPlaceName(placeId);
          const isKeyTaken = group.placeIds.some((id) => KEY_TAKEN_IDS.has(id));
          return {
            placeId,
            groupIds: group.placeIds,
            displayName,
            hasJudgesOverlay: Boolean(group.jos && group.jdg),
            lon: coord[0],
            lat: coord[1],
            isSel,
            certainty,
            halfW,
            halfH,
            priority: isSel ? 1 : isKeyTaken ? 2 : 3,
            render: (px: number, py: number) =>
              primary
                ? createTakenMarker({
                    x: px,
                    y: py,
                    placeId,
                    action: primary.action,
                    secondaryAction,
                    judgesOnly: !group.jos && Boolean(group.jdg),
                    judgesBadgeAction: group.jos && group.jdg ? group.jdg.action : null,
                    selected: isSel,
                    certainty,
                    isMobile,
                    merged: displayName.includes('／'),
                    ariaLabel: `${displayName}（${allSummary}）`,
                    onClick: () => this.callbacks.onSelectPlace?.(placeId, displayName),
                  })
                : createCityMarker({
                    x: px,
                    y: py,
                    placeId,
                    selected: isSel,
                    mentioned: true,
                    fill: 'var(--jld-judges, #8c5616)',
                    judges: true,
                    certainty,
                    isMobile,
                    merged: displayName.includes('／'),
                    ariaLabel: `${displayName}（${allSummary}）`,
                    onClick: () => this.callbacks.onSelectPlace?.(placeId, displayName),
                  }),
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      const grouped = clusterByScreenDist(takenItems, scale, isMobile ? 19 : 16.5);
      for (const { anchor: item, hiddenItems } of grouped) {
        const [px, py] = project(item.lon, item.lat);
        const cx = px * scale;
        const cy = py * scale;
        const topExt = item.hasJudgesOverlay ? 19 : item.halfH;
        const rightExt = item.hasJudgesOverlay ? 19 : item.halfW;
        const box: ScreenBox = { left: cx - item.halfW, top: cy - topExt, right: cx + rightExt, bottom: cy + item.halfH };
        if (!canPlaceSymbol(box, item.isSel)) continue;
        const marker = item.render(px, py);
        this.addClusterPointNames(marker, hiddenItems.map((hidden) => hidden.displayName));
        gMarkers.append(marker);
        symbolBoxesCss.push(box);

        if (hiddenItems.length > 0) {
          const badgeSlot = pickClusterBadgeOffset(cx, cy, symbolBoxesCss, uiBaseCss, frameBounds);
          if (badgeSlot) {
            symbolBoxesCss.push(badgeSlot.box);
            gMarkers.append(buildClusterBadge(px, py, badgeSlot.dx, badgeSlot.dy, hiddenItems.map((hidden) => hidden.displayName)));
          }
        }
        labels.push({
          id: `taken-lbl-${item.placeId}`,
          text: item.displayName,
          x: px,
          y: py,
          priority: item.isSel ? 1 : item.priority === 2 ? 2 : 6,
          variant: item.isSel ? 'selected' : 'city',
          symbolRadiusCss: item.halfW,
        });
      }

      for (const refPid of ['place-shiloh', 'place-bethel']) {
        if (bySite.has(getCanonicalSiteKey(refPid))) continue;
        const coord = getPlaceCoord(refPid);
        if (!coord) continue;
        const name = getPlaceName(refPid);
        const [px, py] = project(coord[0], coord[1]);
        const isSel = state.selectedPlaceId === refPid;
        const isShiloh = refPid === 'place-shiloh';
        const half = isSel ? 18 : isShiloh ? 15 : 10;
        const box = this.makeSymbolBox(px, py, scale, half, half, half, half);
        if (!canPlaceSymbol(box, isSel)) continue;
        gMarkers.append(
          this.createStandardPlaceMarker({
            x: px,
            y: py,
            placeId: refPid,
            selected: isSel,
            certainty: getPlaceCertainty(refPid),
            isMobile,
            ariaLabel: name,
            isShiloh,
            onClick: () => this.callbacks.onSelectPlace?.(refPid, name),
          }),
        );
        symbolBoxesCss.push(box);
        labels.push({ id: `ref-${refPid}`, text: name, x: px, y: py, priority: isSel ? 1 : 6, variant: isSel ? 'selected' : 'city', symbolRadiusCss: half });
      }

      if (
        state.selectedPlaceId &&
        !bySite.has(getCanonicalSiteKey(state.selectedPlaceId)) &&
        state.selectedPlaceId !== 'place-shiloh' &&
        state.selectedPlaceId !== 'place-bethel' &&
        !NATURAL_BY_PLACE_ID.has(state.selectedPlaceId) &&
        !isRegionLabelPlace(state.selectedPlaceId)
      ) {
        const coord = getPlaceCoord(state.selectedPlaceId);
        if (coord) {
          const [px, py] = project(coord[0], coord[1]);
          const name = getPlaceName(state.selectedPlaceId);
          const box = this.makeSymbolBox(px, py, scale, 18, 18, 18, 18);
          if (canPlaceSymbol(box, true)) {
            gMarkers.append(
              this.createStandardPlaceMarker({
                x: px,
                y: py,
                placeId: state.selectedPlaceId,
                selected: true,
                certainty: getPlaceCertainty(state.selectedPlaceId),
                isMobile,
                ariaLabel: name,
                onClick: () => this.callbacks.onSelectPlace?.(state.selectedPlaceId!, name),
              }),
            );
            symbolBoxesCss.push(box);
            labels.push({ id: `taken-sel-${state.selectedPlaceId}`, text: name, x: px, y: py, priority: 1, variant: 'selected', symbolRadiusCss: 18 });
          }
        }
      }
    }

    // 10.2 選中具候補說法的城（底璧或任何 alternatives.length > 0 之城）：揭開虛線候補點＋「另一說」
    if (state.selectedPlaceId) {
      const selId = state.selectedPlaceId;
      const selGp = GEOM.places[selId];
      const canPlaceAlt = (altBox: ScreenBox, mainPx: number, mainPy: number): boolean => {
        if (
          altBox.left < frameBounds.minX + 4 ||
          altBox.right > frameBounds.maxX - 4 ||
          altBox.top < frameBounds.minY + 4 ||
          altBox.bottom > frameBounds.maxY - 4
        ) {
          return false;
        }
        if (uiBaseCss.some((u) => boxesOverlap(altBox, u, 3))) return false;
        const innerCore: ScreenBox = {
          left: mainPx * scale - 9,
          top: mainPy * scale - 9,
          right: mainPx * scale + 9,
          bottom: mainPy * scale + 9,
        };
        if (boxesOverlap(altBox, innerCore, 2)) return false;
        return !symbolBoxesCss.some((b) => {
          const isMainSelBox =
            Math.abs((b.left + b.right) * 0.5 - mainPx * scale) < 1.5 &&
            Math.abs((b.top + b.bottom) * 0.5 - mainPy * scale) < 1.5;
          return !isMainSelBox && boxesOverlap(altBox, b, 2);
        });
      };
      if (selGp?.placed && (selGp.alternatives?.length ?? 0) > 0 && selGp.lon !== null && selGp.lat !== null) {
        const mainCoord: [number, number] = [selGp.lon, selGp.lat];
        const [mpx, mpy] = project(mainCoord[0], mainCoord[1]);
        for (const alt of selGp.alternatives!.slice(0, 4)) {
          if (!alt.coordinate) continue;
          const [ax, ay] = project(alt.coordinate[0], alt.coordinate[1]);
          const altBox = this.makeSymbolBox(ax, ay, scale, 7, 7, 7, 7);
          if (!canPlaceAlt(altBox, mpx, mpy)) continue;
          gBoundaries.append(
            svgEl('path', {
              d: pointsToPath([mainCoord, alt.coordinate], false),
              fill: 'none',
              stroke: 'var(--jld-city-approx-stroke, #575b63)',
              'stroke-width': '1.4',
              'stroke-dasharray': '2 5',
              'data-map-kind': 'alternative-line',
              'stroke-opacity': '0.65',
              'vector-effect': 'non-scaling-stroke',
            }),
          );
          gMarkers.append(createAltCandidateMarker({ x: ax, y: ay, clickable: false, isMobile, ariaLabel: alt.label ?? getPlaceName(state.selectedPlaceId) }));
          symbolBoxesCss.push(altBox);
          labels.push({
            id: `alt-${alt.id}`,
            text: alt.label ? `另一說：${alt.label}` : '另一說',
            x: ax,
            y: ay,
            priority: 4,
            variant: 'alt',
            symbolRadiusCss: 8,
          });
        }
      }
    }

    this.avoidLegendOverlap(symbolBoxesCss, this.viewBox, {
      drawnTribeIds: state.selectedTribeId ? [state.selectedTribeId] : Object.keys(GEOM.tribes),
      extraBoxesCss: labels
        .filter((lbl) => lbl.variant !== 'water' && lbl.variant !== 'water-major')
        .map((lbl) => this.makeSymbolBox(lbl.x, lbl.y, scale, 18, 12, 18, 12)),
    });
    const uiAllCss = this.getUiBlockBoxesCss(true);
    this.legendBox.classList.remove('is-measuring');

    const lblRes = layoutLabels(labels, scale, symbolBoxesCss, frameBounds, uiAllCss, isMobile, this.lastPlacedLabelIds, WATER_POLYS_SVG, classifyBankZoneSvg);
    for (const symEl of lblRes.attachedSymbols) {
      gMarkers.append(symEl);
    }

    const allOccAfterLabels = [...symbolBoxesCss, ...lblRes.placedBoxesCss];
    const dotBoxes = this.flushClusterDots(pendingDots, gMarkers, allOccAfterLabels, uiAllCss, scale, isMobile, this.viewBox, lblRes.placedLeadersCss);
    this.flushGapEndCaps(pendingGapEnds, [...allOccAfterLabels, ...dotBoxes], uiAllCss, scale, frameBounds, this.viewBox, lblRes.placedLeadersCss);

    this.lastPlacedLabelBoxesCss = lblRes.placedBoxesCss;
    this.lastSymbolBoxesCss = symbolBoxesCss;
    this.lastPlacedLabelIds = new Set(lblRes.placedIds);

    this.dynamicLayer.append(
      gFillsHalos,
      gHydro,
      gBoundaries,
      gMarkers,
      lblRes.el,
      gInteractive,
    );
    this.bindPointDescriptions();
    this.queueLegendUpdate();
    if (activeRestoreSelector) {
      this.dynamicLayer.querySelector<SVGElement>(activeRestoreSelector)?.focus({ preventScroll: true });
    }
  }

}
