import versesRaw from '../data/verses.json';
import samplesRaw from '../../spec/samples.json';
import geomRaw from '../data/geometry-v1.json';
import hydroRaw from '../data/hydro.json';
import contentRaw from '../data/content.json';
import entriesRaw from '../data/entries.json';
import reliefMetaRaw from '../../public/relief/relief-v1.json';
import placesYamlRaw from '../../spec/places.yaml?raw';
import citiesYamlRaw from '../../spec/lists/cities.yaml?raw';
import eventsYamlRaw from '../../spec/lists/events.yaml?raw';
import scenePlacesYamlRaw from '../../spec/lists/scene-places.yaml?raw';
import type { ContentCard, LeviteCity, Allotment, RefugeCity, PlaceRelation, Evidence, Clan } from '../data/types';

export const VERSES = versesRaw as Record<string, string>;

export const SAMPLES = samplesRaw as unknown as {
  allotments: Allotment[];
  leviteCities: LeviteCity[];
  refuges: RefugeCity[];
  hebron: PlaceRelation[];
  enclaves: { id: string; holder: string; hosts: string[]; names: string[]; ref: string };
  evidence: Evidence[];
};

export const EVIDENCE_BY_ID = new Map<string, Evidence>(
  SAMPLES.evidence.map((e) => [e.id, e]),
);

export function formatEvidenceCitation(ev: Evidence): string {
  if (ev.source === '和合本') return `（${ev.ref}）`;
  if (ev.source === 'CT') return `（黃迦勒・${ev.ref}）`;
  if (ev.source === 'GT') return `（${ev.subsource ? `拾穗・${ev.subsource}` : '拾穗'}・${ev.ref}）`;
  if (ev.source === 'KC') return `（KingComments・${ev.ref}）`;
  if (ev.source === 'BH') return `（BibleHub・${ev.ref}）`;
  return `（${ev.source}・${ev.ref}）`;
}

export interface GeoTribeHalo {
  centers: [number, number][];
  radiusM: number;
  mask: [number, number][][][];
}

export interface GeoTribe {
  name: string;
  kind: 'polygon' | 'cluster';
  ring: [number, number][];
  points: [number, number][];
  label: [number, number];
  placeIds?: string[];
  cityIds?: string[];
  contextPlaceIds?: string[];
  segmentIds?: string[];
  halo?: GeoTribeHalo;
}

export interface GeoFillBridge {
  bridged: boolean;
  coordinates: [number, number][];
  fromPart: string | null;
  toPart: string | null;
  controlIds: string[];
  lengthKm: number;
  fadeM: number;
}

export interface GeoFill {
  coordinates: [number, number][][][];
  bridges: GeoFillBridge[];
  reason?: string;
}

export interface GeoPart {
  drawing: 'solid' | 'dashed';
  hydroId: string | null;
  ownerSides: Record<string, unknown>;
}

export interface GeoSegment {
  id: string;
  owners: Array<{ allotmentId: string; ref: string }>;
  drawing: string;
  partIds: string[];
  placeIds: string[];
  side: string | null;
  from: string | null;
  to: string | null;
  partial: boolean;
  gapEndpoints?: string[];
  label: string;
  direction: string;
  reason: string;
  verses?: { ref: string; quote: string }[];
}

export interface GeoNatural {
  id: string;
  name: string;
  kind: 'river' | 'valley' | 'sea' | 'lake' | 'mountain';
  biblical: boolean;
  refs: string[];
  placeIds: string[];
  aliases: string[];
  geometry: {
    type: 'LineString' | 'MultiLineString' | 'Point';
    coordinates: unknown;
  };
  label: [number, number];
  waterMask?: [number, number][];
  confidence?: string;
  note?: string;
}

export interface GeoUnconq {
  id: string;
  name: string;
  ring: [number, number][];
  label: [number, number] | null;
  ref: string;
}

export interface GeoPlaceAlt {
  id: string;
  label?: string;
  coordinate: [number, number];
}

export interface SameSiteEvidenceItem {
  source: string;
  author?: string | null;
  file?: string;
  line?: number;
  ref?: string;
  quote: string;
  ancientId?: string;
}

export interface GeoPlace {
  name: string;
  category?: string;
  refs?: string[];
  aliases?: string[];
  placed?: boolean;
  labelOnly?: boolean;
  sameSiteAs?: string[];
  sameSiteEvidence?: SameSiteEvidenceItem[];
  lon: number | null;
  lat: number | null;
  mode?: string;
  confidence?: string;
  reason?: string;
  spanKm?: number;
  alternatives?: GeoPlaceAlt[];
}

export function getSameSiteIds(placeId: string): string[] {
  const gp = GEOM.places[placeId];
  const out = [placeId];
  for (const sid of gp?.sameSiteAs ?? []) {
    if (sid && !out.includes(sid)) out.push(sid);
  }
  return out;
}

export function getCanonicalSiteKey(placeId: string): string {
  const ids = getSameSiteIds(placeId);
  ids.sort();
  return ids[0] ?? placeId;
}

export function formatSameSiteQuoteAttr(ev: SameSiteEvidenceItem): string {
  const who =
    ev.source === 'CT'
      ? '黃迦勒'
      : ev.source === 'GT'
        ? ev.author
          ? `拾穗・${ev.author}`
          : '拾穗'
        : ev.source === 'BH'
          ? 'BibleHub'
          : ev.source === 'OpenBible'
            ? 'OpenBible.info'
            : ev.source;
  return ev.ref ? `（${who}・${ev.ref}）` : `（${who}）`;
}

export type PlaceCertainty = 'exact' | 'area' | 'multi' | 'unplaced';

export function getPlaceCertainty(placeId: string): PlaceCertainty {
  const gp = GEOM.places[placeId];
  if (gp) {
    if (gp.placed === false) return 'unplaced';
    if ((gp.alternatives?.length ?? 0) > 0) return 'multi';
    if (gp.mode === '一帶' || gp.confidence === '低') return 'area';
    return 'exact';
  }
  return getPlaceCoord(placeId) ? 'exact' : 'unplaced';
}

export function isRegionLabelPlace(placeId: string): boolean {
  const gp = GEOM.places[placeId];
  if (gp) {
    return Boolean(gp.labelOnly || gp.category === '地區' || gp.category === '曠野');
  }
  const sp = PLACE_BY_ID.get(placeId);
  return Boolean(sp && (sp.category === '地區' || sp.category === '曠野'));
}

export interface GeoLevite {
  grantId: string;
  name: string;
  clan: Clan;
  refuge: boolean;
  lon: number | null;
  lat: number | null;
}

export const GEOM = geomRaw as unknown as {
  version: string;
  tribes: Record<string, GeoTribe>;
  fills: Record<string, GeoFill>;
  parts: Record<string, GeoPart>;
  segments: Record<string, GeoSegment>;
  segmentGeometry: {
    type: string;
    objects: { boundaryParts: unknown };
  };
  natural: Record<string, GeoNatural>;
  unconquered: GeoUnconq[];
  places: Record<string, GeoPlace>;
  levite: GeoLevite[];
  survey: [number, number][];
  valleyTrials?: {
    kanah?: Array<{ id: string; p95M: number; possibleValleySwitch: boolean }>;
  };
  sources?: Record<string, { name: string; version?: string; license?: string; attribution?: string; url?: string }>;
};

export const HYDRO = hydroRaw as unknown as {
  type: 'FeatureCollection';
  features: Array<{
    type: 'Feature';
    id: string;
    properties?: { id?: string; name?: string; kind?: string };
    geometry: {
      type: 'LineString' | 'MultiLineString';
      coordinates: unknown;
    };
  }>;
};

export interface SpecPlace {
  id: string;
  name: string;
  aliases: string[];
  refs: string[];
  aliasRefs?: Record<string, string[]>;
  allRefs: string[];
  category: string;
  ob: string | null;
  entry: { type: string; name: string } | null;
  note?: string;
}

export const SPEC_PLACES: SpecPlace[] = (JSON.parse(placesYamlRaw) as { places: SpecPlace[] }).places;
export const PLACE_BY_ID = new Map<string, SpecPlace>(SPEC_PLACES.map((p) => [p.id, p]));

export interface CityGroupItem {
  tribeId: string;
  group: string;
  order: number;
  placeId: string;
  ref: string;
  kind?: 'city' | 'landmark';
}

export interface CityGroup {
  id: string;
  name: string;
  tribeId: string;
  ref: string;
  countRef?: string;
  statedCountText?: string;
  statedCountValue?: number;
  countOnly?: boolean;
  aggregatePlaceId?: string;
  cities: CityGroupItem[];
}

export const CITY_GROUPS: CityGroup[] = (JSON.parse(citiesYamlRaw) as { groups: CityGroup[] }).groups;

export function getTribeCityGroups(tribeId: string): CityGroup[] {
  return CITY_GROUPS.filter((g) => g.tribeId === tribeId);
}

export type TakenAction = '同住' | '服苦' | '仍有存留' | '攻取';

export interface RawEventItem {
  placeId: string | null;
  tribeId: string | null;
  ref: string;
  kind: string;
  quote: string;
  book: '書' | '士';
  placeName?: string;
}

export interface TakenActionDetail {
  action: TakenAction;
  actionLabel: string;
  kind: string;
  tribeId: string | null;
  tribeLabel: string;
  refs: string[];
}

export interface TakenRecord {
  id: string;
  placeId: string;
  name: string;
  book: '書' | '士';
  tribeId: string | null;
  tribeLabel: string;
  action: TakenAction;
  actionLabel: string;
  kind: string;
  refs: string[];
  quotes: Array<{ ref: string; quote: string }>;
  actions: TakenActionDetail[];
}

const RAW_EVENTS: RawEventItem[] = (JSON.parse(eventsYamlRaw) as { events: RawEventItem[] }).events;

function mapEventAction(kind: string): { action: TakenAction; label: string } {
  if (kind === '做苦工') return { action: '服苦', label: '當地人做苦工' };
  if (kind === '攻取') return { action: '攻取', label: '攻取下來' };
  if (kind === '存留') return { action: '仍有存留', label: '還有亞衲人留下' };
  if (kind === '未得之地') return { action: '仍有存留', label: '未得之地' };
  return { action: '同住', label: '當地人仍住在當中' };
}

export interface ScenePlaceItem {
  placeId: string;
  category: string;
  natural: boolean;
  firstRef: string;
}

const SCENE_PLACES_LIST = (JSON.parse(scenePlacesYamlRaw) as {
  scenes: Array<{ scene: number; id: string; ref: string; places: ScenePlaceItem[] }>;
}).scenes;

export const SCENE_PLACES = new Map<string, ScenePlaceItem[]>(
  SCENE_PLACES_LIST.map((s) => [s.id, s.places]),
);

export const MODERN_NATURAL_NAMES: Record<string, string[]> = {
  jordan: ['約旦河'],
  mediterranean: ['地中海'],
  galilee: ['加利利海'],
  'dead-sea': ['死海'],
  kishon: ['基順河'],
  kanah: ['瓦迪卡納', 'Wadi Qana'],
  arish: ['瓦迪阿里什', 'Wadi el-Arish'],
  arnon: ['穆吉布谷', 'Wadi Mujib'],
  jabbok: ['扎爾卡河', 'Zarqa'],
  zered: ['哈薩谷', 'Wadi Hasa'],
  sorek: ['梭烈溪'],
  besor: ['比梭谷'],
  hinnom: ['欣嫩谷'],
};

export const NATURAL_BY_PLACE_ID = new Map<string, GeoNatural>();
export const NATURAL_HIGHLIGHT_BY_PLACE_ID = new Map<string, GeoNatural>();
for (const nat of Object.values(GEOM.natural)) {
  NATURAL_BY_PLACE_ID.set(nat.id, nat);
  NATURAL_HIGHLIGHT_BY_PLACE_ID.set(nat.id, nat);
  const primaryPid = nat.placeIds?.[0];
  if (primaryPid && !NATURAL_BY_PLACE_ID.has(primaryPid)) {
    NATURAL_BY_PLACE_ID.set(primaryPid, nat);
  }
  for (const pid of nat.placeIds ?? []) {
    if (!NATURAL_HIGHLIGHT_BY_PLACE_ID.has(pid)) NATURAL_HIGHLIGHT_BY_PLACE_ID.set(pid, nat);
  }
}

export const CONTENT = contentRaw as unknown as Record<string, ContentCard>;

export const RELIEF_META = reliefMetaRaw as unknown as {
  crs: string;
  zoom: number;
  N: number;
  origin_x: number;
  origin_y: number;
  width: number;
  height: number;
  bbox: [number, number, number, number];
  image_bbox: [number, number, number, number];
};

export interface TribeStyle {
  id: string;
  name: string;
  fill: string;
  stroke: string;
  badgeText: '#ffffff' | '#22252a';
  cssKey: string;
  lot: number | null;
  stage: '河東' | '吉甲' | '示羅';
  refs: string[];
  drawType: string;
}

export const TRIBE_STYLES: Record<string, TribeStyle> = {
  'allot-reuben': {
    id: 'allot-reuben', name: '流便', fill: '#8f4c31', stroke: '#6e3822', badgeText: '#ffffff',
    cssKey: 'reuben', lot: null, stage: '河東', refs: ['書13:15–23'], drawType: '疆界＋城邑',
  },
  'allot-gad': {
    id: 'allot-gad', name: '迦得', fill: '#a6923d', stroke: '#6e5f20', badgeText: '#22252a',
    cssKey: 'gad', lot: null, stage: '河東', refs: ['書13:24–28'], drawType: '疆界＋城邑',
  },
  'allot-manasseh-east': {
    id: 'allot-manasseh-east', name: '瑪拿西（河東）', fill: '#467554', stroke: '#2e543a', badgeText: '#ffffff',
    cssKey: 'manasseh-e', lot: null, stage: '河東', refs: ['書13:29–31'], drawType: '疆界＋城邑',
  },
  'allot-judah': {
    id: 'allot-judah', name: '猶大', fill: '#9c4438', stroke: '#752f26', badgeText: '#ffffff',
    cssKey: 'judah', lot: null, stage: '吉甲', refs: ['書15:1–63'], drawType: '疆界＋城邑',
  },
  'allot-ephraim': {
    id: 'allot-ephraim', name: '以法蓮', fill: '#79963d', stroke: '#4d6320', badgeText: '#22252a',
    cssKey: 'ephraim', lot: null, stage: '吉甲', refs: ['書16:5–10'], drawType: '疆界＋城邑',
  },
  'allot-manasseh-west': {
    id: 'allot-manasseh-west', name: '瑪拿西（河西）', fill: '#2d5840', stroke: '#1d3d2b', badgeText: '#ffffff',
    cssKey: 'manasseh-w', lot: null, stage: '吉甲', refs: ['書17:1–18'], drawType: '疆界＋城邑',
  },
  'allot-benjamin': {
    id: 'allot-benjamin', name: '便雅憫', fill: '#4c3b7a', stroke: '#352759', badgeText: '#ffffff',
    cssKey: 'benjamin', lot: 1, stage: '示羅', refs: ['書18:11–28'], drawType: '疆界',
  },
  'allot-simeon': {
    id: 'allot-simeon', name: '西緬', fill: '#c98d34', stroke: '#855814', badgeText: '#22252a',
    cssKey: 'simeon', lot: 2, stage: '示羅', refs: ['書19:1–9'], drawType: '城邑名單，在猶大境內',
  },
  'allot-zebulun': {
    id: 'allot-zebulun', name: '西布倫', fill: '#256c78', stroke: '#174b54', badgeText: '#ffffff',
    cssKey: 'zebulun', lot: 3, stage: '示羅', refs: ['書19:10–16'], drawType: '疆界',
  },
  'allot-issachar': {
    id: 'allot-issachar', name: '以薩迦', fill: '#b88e2e', stroke: '#785a14', badgeText: '#22252a',
    cssKey: 'issachar', lot: 4, stage: '示羅', refs: ['書19:17–23'], drawType: '城邑為主，一段疆界',
  },
  'allot-asher': {
    id: 'allot-asher', name: '亞設', fill: '#6d8ec2', stroke: '#3c5b8c', badgeText: '#22252a',
    cssKey: 'asher', lot: 5, stage: '示羅', refs: ['書19:24–31'], drawType: '疆界',
  },
  'allot-naphtali': {
    id: 'allot-naphtali', name: '拿弗他利', fill: '#733864', stroke: '#522447', badgeText: '#ffffff',
    cssKey: 'naphtali', lot: 6, stage: '示羅', refs: ['書19:32–39'], drawType: '疆界',
  },
  'allot-dan': {
    id: 'allot-dan', name: '但', fill: '#307d94', stroke: '#1d586b', badgeText: '#ffffff',
    cssKey: 'dan', lot: 7, stage: '示羅', refs: ['書19:40–48'], drawType: '原分城邑，後來取利善',
  },
};

export const LOT_TRIBE_ORDER = [
  'allot-benjamin',
  'allot-simeon',
  'allot-zebulun',
  'allot-issachar',
  'allot-asher',
  'allot-naphtali',
  'allot-dan',
] as const;

export const CLAN_META: Record<Clan, { label: string; color: string; shape: 'circle' | 'square' | 'triangle' | 'diamond'; count: number; symbolChar: string }> = {
  亞倫子孫: { label: '亞倫的子孫', color: 'var(--jld-clan-aaron, #b53426)', shape: 'circle', count: 13, symbolChar: '●' },
  哥轄其餘的子孫: { label: '哥轄其餘的子孫', color: 'var(--jld-clan-kohath, #1c5f82)', shape: 'square', count: 10, symbolChar: '■' },
  革順: { label: '革順的子孫', color: 'var(--jld-clan-gershon, #664091)', shape: 'triangle', count: 13, symbolChar: '▲' },
  米拉利: { label: '米拉利的子孫', color: 'var(--jld-clan-merari, #2b6b36)', shape: 'diamond', count: 12, symbolChar: '◆' },
};

export interface EntryIndexItem {
  type: string;
  name: string;
  path: string;
  url: string;
}

export const ENTRIES = entriesRaw as Record<string, EntryIndexItem>;

export const WIKI_BASE = (import.meta.env.VITE_WIKI_BASE ?? 'https://andyjr5566.github.io/Bible_wiki_zh_website').replace(/\/$/, '');

export function entryUrl(type: string, name: string, entryId?: string): string {
  if (entryId && ENTRIES[entryId]?.path) {
    return `${WIKI_BASE}${ENTRIES[entryId].path}`;
  }
  return `${WIKI_BASE}/link_folder/${encodeURIComponent(type)}/${encodeURIComponent(name)}`;
}

export function entryUrlForId(id: string): string | null {
  const item = ENTRIES[id];
  if (!item?.path) return null;
  return `${WIKI_BASE}${item.path}`;
}

function buildPlaceTribesIndex(): Map<string, string[]> {
  const map = new Map<string, Set<string>>();
  const add = (pid: string, label: string) => {
    if (!pid || !label) return;
    const s = map.get(pid) ?? new Set<string>();
    s.add(label);
    map.set(pid, s);
  };
  for (const [tid, t] of Object.entries(GEOM.tribes)) {
    const label = TRIBE_STYLES[tid]?.name ?? t.name;
    for (const pid of t.placeIds ?? []) add(pid, label);
    for (const cid of t.cityIds ?? []) add(cid, label);
  }
  for (const grp of CITY_GROUPS) {
    const label = TRIBE_STYLES[grp.tribeId]?.name ?? grp.tribeId;
    for (const c of grp.cities) add(c.placeId, label);
  }
  for (const lev of SAMPLES.leviteCities) {
    for (const d of lev.donors) add(lev.placeId, TRIBE_STYLES[d]?.name ?? d);
  }
  const out = new Map<string, string[]>();
  for (const [pid, set] of map) out.set(pid, [...set]);
  return out;
}

export const TRIBES_BY_PLACE_ID = buildPlaceTribesIndex();

export function verseText(ref: string): string {
  return VERSES[ref] ?? '';
}

export function getPlaceName(placeId: string): string {
  if (GEOM.places[placeId]) return GEOM.places[placeId].name;
  const spec = PLACE_BY_ID.get(placeId);
  if (spec) return spec.name;
  const nat = NATURAL_BY_PLACE_ID.get(placeId);
  if (nat) return nat.name;
  const lev = SAMPLES.leviteCities.find((c) => c.placeId === placeId);
  if (lev) return lev.name;
  return placeId;
}

export function getPlaceCoord(placeId: string): [number, number] | null {
  const gp = GEOM.places[placeId];
  if (gp && gp.lon !== null && gp.lat !== null && gp.placed !== false) {
    return [gp.lon, gp.lat];
  }
  if (gp && gp.placed === false) return null;
  const nat = NATURAL_BY_PLACE_ID.get(placeId);
  if (nat && nat.label) return nat.label;
  const gl = GEOM.levite.find((l) => l.lon !== null && l.lat !== null && (l.grantId === placeId || l.grantId === placeId.replace('place-', 'grant-')));
  if (gl && gl.lon !== null && gl.lat !== null) return [gl.lon, gl.lat];
  return null;
}

function buildTakenRecords(): { placed: TakenRecord[]; regional: RawEventItem[] } {
  const grouped = new Map<string, TakenRecord>();
  const regional: RawEventItem[] = [];

  for (const ev of RAW_EVENTS) {
    if (ev.kind === '總結') continue;
    if (!ev.placeId) {
      regional.push(ev);
      continue;
    }
    const key = `${ev.placeId}::${ev.book}`;
    const mapped = mapEventAction(ev.kind);
    const existing = grouped.get(key);
    const tribeLabel = ev.tribeId ? (TRIBE_STYLES[ev.tribeId]?.name.replace(/（.+）/, '') ?? ev.tribeId) : '';
    if (existing) {
      if (!existing.refs.includes(ev.ref)) existing.refs.push(ev.ref);
      existing.quotes.push({ ref: ev.ref, quote: ev.quote });
      const actEntry = existing.actions.find((a) => a.action === mapped.action && a.tribeId === ev.tribeId);
      if (actEntry) {
        if (!actEntry.refs.includes(ev.ref)) actEntry.refs.push(ev.ref);
      } else {
        existing.actions.push({
          action: mapped.action,
          actionLabel: mapped.label,
          kind: ev.kind,
          tribeId: ev.tribeId,
          tribeLabel,
          refs: [ev.ref],
        });
      }
      if (existing.kind === '未得之地' && ev.kind !== '未得之地') {
        existing.kind = ev.kind;
        existing.action = mapped.action;
        existing.actionLabel = mapped.label;
      }
      if (!existing.tribeLabel && tribeLabel) existing.tribeLabel = tribeLabel;
    } else {
      grouped.set(key, {
        id: `taken-${ev.book}-${ev.placeId}`,
        placeId: ev.placeId,
        name: getPlaceName(ev.placeId),
        book: ev.book,
        tribeId: ev.tribeId,
        tribeLabel,
        action: mapped.action,
        actionLabel: mapped.label,
        kind: ev.kind,
        refs: [ev.ref],
        quotes: [{ ref: ev.ref, quote: ev.quote }],
        actions: [{
          action: mapped.action,
          actionLabel: mapped.label,
          kind: ev.kind,
          tribeId: ev.tribeId,
          tribeLabel,
          refs: [ev.ref],
        }],
      });
    }
  }

  return { placed: [...grouped.values()], regional };
}

const builtTaken = buildTakenRecords();
export const TAKEN_RECORDS: TakenRecord[] = builtTaken.placed;
export const TAKEN_REGIONAL_RECORDS: RawEventItem[] = builtTaken.regional;

export const TRIBE_OR_GENERIC_SKIP = new Set([
  '以色列', '以色列人的地', '迦南', '河東', '河西', '約書亞', '摩西', '耶和華', '利未',
  '猶大', '便雅憫', '西緬', '西布倫', '以薩迦', '亞設', '拿弗他利', '但',
  '以法蓮', '瑪拿西', '流便', '迦得', '約瑟', '平原', '山地', '曠野', '高原',
]);

export interface PlaceLinkContext {
  sceneId?: string;
  verseRef?: string;
  cardId?: string;
  tribeId?: string;
}

function refMatchesList(verseRef: string, refList: readonly string[]): boolean {
  if (!verseRef) return false;
  if (refList.includes(verseRef)) return true;
  const m = verseRef.match(/^(\D+)(\d+):(\d+)/);
  if (!m) return false;
  const book = m[1];
  const chap = Number(m[2]);
  const vNum = Number(m[3]);
  for (const r of refList) {
    const rm = r.match(/^(\D+)(\d+):(\d+)[–-](\d+)$/);
    if (rm && rm[1] === book && Number(rm[2]) === chap) {
      if (vNum >= Number(rm[3]) && vNum <= Number(rm[4])) return true;
    }
  }
  return false;
}

function buildPlaceNameLookup(): {
  surfaceToIds: Map<string, string[]>;
  nameToId: Map<string, string>;
  regex: RegExp | null;
} {
  const surfaceToIds = new Map<string, string[]>();
  const register = (rawName: string | undefined | null, pid: string) => {
    const name = rawName?.trim();
    if (!name || name.length < 2 || TRIBE_OR_GENERIC_SKIP.has(name)) return;
    const arr = surfaceToIds.get(name) ?? [];
    if (!arr.includes(pid)) arr.push(pid);
    surfaceToIds.set(name, arr);
  };

  for (const [id, nat] of Object.entries(GEOM.natural)) {
    const targetId = nat.placeIds[0] ?? id;
    register(nat.name, targetId);
    for (const a of nat.aliases ?? []) {
      const ownPlace = Object.entries(GEOM.places).find(([, gp]) => gp.name === a);
      if (ownPlace && nat.placeIds.includes(ownPlace[0])) {
        register(a, ownPlace[0]);
      } else {
        register(a, targetId);
      }
    }
  }
  for (const [pid, gp] of Object.entries(GEOM.places)) {
    register(gp.name, pid);
    for (const a of gp.aliases ?? []) register(a, pid);
  }
  for (const sp of SPEC_PLACES) {
    register(sp.name, sp.id);
    for (const a of sp.aliases ?? []) register(a, sp.id);
  }
  for (const lev of SAMPLES.leviteCities) {
    register(lev.name, lev.placeId);
  }

  const nameToId = new Map<string, string>();
  for (const [name, ids] of surfaceToIds.entries()) {
    if (ids.length === 1) nameToId.set(name, ids[0]);
  }

  const names = [...surfaceToIds.keys()].sort((a, b) => b.length - a.length);
  if (!names.length) return { surfaceToIds, nameToId, regex: null };
  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return { surfaceToIds, nameToId, regex: new RegExp(`(${names.map(esc).join('|')})`, 'g') };
}

const builtLookup = buildPlaceNameLookup();
export const PLACE_SURFACE_TO_IDS = builtLookup.surfaceToIds;
export const PLACE_NAME_TO_ID = builtLookup.nameToId;
export const PLACE_NAME_REGEX = builtLookup.regex;

const TRIBE_SHORT_BY_ID = new Map<string, string>(
  Object.entries(TRIBE_STYLES).map(([id, st]) => [id, st.name]),
);

const CONTEXT_CARD_DEFAULTS: Record<string, Record<string, string>> = {
  'allot-reuben': { 亞羅珥: 'place-aroer-arnon' },
  'allot-gad': { 基列: 'place-gilead', 亞羅珥: 'place-aroer-rabbah' },
  'allot-manasseh-east': { 基列: 'place-gilead' },
  'allot-manasseh-west': { 基列: 'place-gilead', 他普亞: 'place-tappuah-ephraim' },
  'allot-ephraim': { 他普亞: 'place-tappuah-ephraim' },
  'allot-issachar': { 耶斯列: 'place-jezreel-issachar' },
  'allot-zebulun': { 臨門: 'place-rimmon-zebulun' },
  'allot-simeon': { 拉瑪: 'place-baalath-beer' },
  'seg-kanah-01': { 他普亞: 'place-tappuah-ephraim' },
  'seg-kanah-03': { 他普亞: 'place-tappuah-ephraim' },
  'episode-caleb': { 吉甲: 'place-gilgal', 底璧: 'place-debir' },
  'episode-zelophehad': { 基列: 'place-gilead' },
  'episode-transjordan-num32': { 基列: 'place-gilead' },
  'scene-02': { 基列: 'place-gilead' },
  'scene-11': { 拉瑪: 'place-baalath-beer' },
  'scene-13': { 耶斯列: 'place-jezreel-issachar' },
  'scene-14': { 迦密: 'place-mount-carmel' },
  'scene-20': { 基低斯: 'place-kedesh-naphtali' },
  'problem-shihor': { 西曷河: 'place-shihor', 埃及小河: 'place-brook-of-egypt' },
  'problem-city-counts': { 迦密: 'place-mount-carmel', 雅比聶: 'place-jabneel-naphtali' },
};

export function resolvePlaceSurface(
  surface: string,
  candidates: readonly string[],
  ctx?: PlaceLinkContext,
  aroundText = '',
): string | null {
  if (TRIBE_OR_GENERIC_SKIP.has(surface) || candidates.length === 0) return null;
  if (candidates.length === 1) return candidates[0];

  // 若句子顯然在總論同名城市（如「有兩座城都叫迦特臨門」「在名冊的搜尋框打迦特臨門」），保留無底線以免誤連其中一座
  if (/兩座城都叫|兩邊都出現|哪一個|哪一座|都有名叫|幾個同名|搜尋框打迦特臨門|同名的城/.test(aroundText)) {
    return null;
  }

  // 1. 依當句／鄰近字詞明確提示消歧
  const localHints: Array<[string, RegExp, string]> = [
    ['亞羅珥', /亞嫩谷|流便|書13:9|書13:16/, 'place-aroer-arnon'],
    ['亞羅珥', /拉巴前|迦得|書13:25/, 'place-aroer-rabbah'],
    ['迦特臨門', /一座在但|書19:45|書21:24/, 'place-gath-rimmon-dan'],
    ['迦特臨門', /一座在瑪拿西|書21:25/, 'place-gath-rimmon-manasseh'],
    ['底璧', /俄陀聶|押撒|基列西弗|猶大山地|書15:15|書21:15|士1:11/, 'place-debir'],
    ['底璧', /書13:26|瑪哈念|迦得/, 'place-debir-gad'],
    ['底璧', /書15:7|亞割谷/, 'place-debir-judah-border'],
    ['亞他綠', /書16:2|亞基人/, 'place-ataroth-archites'],
    ['亞他綠', /書16:7|耶利哥/, 'place-ataroth-east'],
    ['伯示麥', /書15:10|書21:16|基列耶琳|亭納/, 'place-beth-shemesh-aaron'],
    ['伯示麥', /書19:22|他泊|沙哈洗瑪/, 'place-beth-shemesh-issachar'],
    ['伯示麥', /書19:38|士1:33|伯亞納/, 'place-beth-shemesh-naphtali'],
    ['亭納', /書15:5–10|書15:10|伯示麥|以革倫/, 'place-timnah-border'],
    ['亭納', /書15:57|瑪雲|迦密/, 'place-timnah-hill-country'],
    ['基低斯', /書20:7|書21:32|書19:37|拿弗他利|加利利|逃城/, 'place-kedesh-naphtali'],
    ['基低斯', /書15:23|南地/, 'place-kedesh-judah'],
    ['耶斯列', /基蘇律|書念|書19:18|以薩迦/, 'place-jezreel-issachar'],
    ['耶斯列', /書15:56|約念|迦密/, 'place-jezreel-judah'],
    ['迦密', /書19:26|往西達到|西頓大城|亞設/, 'place-mount-carmel'],
    ['迦密', /書15:55|瑪雲|西弗/, 'place-carmel-judah'],
    ['雅比聶', /拿音|亞大米尼吉|拉共|書19:33|拿弗他利/, 'place-jabneel-naphtali'],
    ['雅比聶', /書15:11|以革倫/, 'place-jabneel-judah'],
    ['利合', /書19:28|希勒|西頓/, 'place-rehob-ebron'],
    ['利合', /書19:30|書21:31|士1:31/, 'place-rehob'],
    ['亞弗', /亞弗革|書19:30|亞設|士1:31/, 'place-aphek-asher'],
    ['亞弗', /書13:4|亞摩利人/, 'place-aphek-north'],
    ['耶末', /利篾|書19:21|書21:29|以薩迦|代上6:73/, 'place-jarmuth'],
    ['耶末', /書15:35|亞杜蘭|梭哥|高原/, 'place-jarmuth-judah'],
    ['基列', /巴珊|雅謝|摩西|河東|民32|迦得|瑪拿西|半支派/, 'place-gilead'],
    ['臨門', /迦特希弗|以特加汛|尼亞|書19:13/, 'place-rimmon-zebulun'],
    ['拉瑪', /南地|巴拉比珥|書19:8/, 'place-baalath-beer'],
    ['路斯', /伯特利|書16:2/, 'place-bethel'],
    ['吉甲', /書14:6|見約書亞|迦勒/, 'place-gilgal'],
  ];
  for (const [key, pattern, target] of localHints) {
    if (surface === key && candidates.includes(target) && pattern.test(aroundText)) {
      return target;
    }
  }

  // 2. 若上下文明確標示單一經節（例如 Story 每節經文或詞條注腳），比對 SPEC_PLACES 經節表
  if (ctx?.verseRef) {
    const byRef = candidates.filter((pid) => {
      const sp = PLACE_BY_ID.get(pid);
      if (!sp) return false;
      const aliasRefs = sp.aliasRefs?.[surface] ?? [];
      return refMatchesList(ctx.verseRef!, [...(sp.refs ?? []), ...aliasRefs]);
    });
    if (byRef.length === 1) return byRef[0];
  }

  // 3. 依卡片／場景明確指定（如本身就是該地卡片，或該章節唯一主角）
  if (ctx?.cardId) {
    if (candidates.includes(ctx.cardId)) return ctx.cardId;
    const preset = CONTEXT_CARD_DEFAULTS[ctx.cardId]?.[surface];
    if (preset && candidates.includes(preset)) return preset;
  }

  // 4. 依 SCENE_PLACES 或 TRIBE 限定：唯讀到唯一候選時才連線
  let narrowed = [...candidates];
  if (ctx?.sceneId) {
    const scList = SCENE_PLACES.get(ctx.sceneId);
    if (scList) {
      const scIds = new Set(scList.map((s) => s.placeId));
      const inScene = narrowed.filter((pid) => scIds.has(pid));
      if (inScene.length === 1) return inScene[0];
      if (inScene.length > 0 && inScene.length < narrowed.length) narrowed = inScene;
    }
  }
  const tribeId = ctx?.tribeId ?? (ctx?.cardId?.startsWith('allot-') ? ctx.cardId : undefined);
  if (tribeId) {
    const tLabel = TRIBE_SHORT_BY_ID.get(tribeId);
    if (tLabel) {
      const inTribe = narrowed.filter((pid) => (TRIBES_BY_PLACE_ID.get(pid) ?? []).includes(tLabel));
      if (inTribe.length === 1) return inTribe[0];
    }
  }

  return null;
}

const LEVITE_BASIS_DISPLAY: Record<string, string> = {
  '兩卷同組清單列有此名。': '兩卷都列了這個名字。',
  '兩卷名單用字不同，保留註釋提出的對讀。': '兩卷寫法不同，下面是註釋怎麼對照的。',
  '本組清單未列此城，所引註釋指明缺列。': '歷代志上第 6 章的名單沒有這座城。',
  '同名並列於哥轄其餘子孫名下；但支派由書21標出。': '兩卷都列在哥轄其餘子孫名下；屬哪個支派，以書21 為準。',
  '《串珠聖經注釋》以「或許」連到臨摩挪。': '《串珠聖經注釋》用「或許」把它和臨摩挪連在一起。',
  'CT 將臨摩挪與約念對讀，認為丁拿缺列。': '黃迦勒把臨摩挪和約念對照，認為歷代志上第 6 章缺了丁拿。',
};

export function leviteBasisText(basis: string): string {
  return LEVITE_BASIS_DISPLAY[basis] ?? basis;
}
