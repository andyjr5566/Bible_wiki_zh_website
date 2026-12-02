import { el, svgEl } from '../ui/dom';
import { CLAN_META, type TakenAction } from '../ui/data';
import {
  createAltCandidateMarker, createCityMarker, createLeviteMarker, createMountainMarker,
  createRefugeMarker, createShilohTentMarker, createSurveyorMarker, createTakenMarker,
} from './symbols';

const sample = { x: 0, y: 0, clickable: false };
const ink = 'var(--jld-ink-2)';
const mention = 'var(--jld-mention-accent)';
const judges = 'var(--jld-judges)';

function symbol(...children: SVGElement[]) {
  return svgEl('svg', { viewBox: '-18 -18 36 36', 'aria-hidden': 'true' }, ...children);
}

function marker(node: SVGGElement) {
  return symbol(...Array.from(node.querySelector('.jld-marker-group')!.children) as SVGElement[]);
}

function line(stroke: string, dash?: string) {
  return symbol(svgEl('line', { x1: -16, x2: 16, y1: 0, y2: 0, stroke, 'stroke-width': 3, 'stroke-dasharray': dash }));
}

function ring(stroke: string, dash?: string) {
  return symbol(svgEl('circle', { r: 11, fill: 'none', stroke, 'stroke-width': 3, 'stroke-dasharray': dash }));
}

function swatch(background: string) {
  return el('span', { className: 'jld-legend-swatch', style: `background: ${background}` });
}

export const CERTAINTY_COPY = {
  exact: '位置較確定',
  area: '大概在這一帶',
  multi: '可能有好幾說',
};

const ACTION_COPY: Record<TakenAction, string> = {
  同住: '當地人仍住在當中',
  服苦: '當地人做苦工（服苦）',
  仍有存留: '還有亞衲人留下（書11:22）',
  攻取: '打下來的城（攻取）',
};
const JUDGES_COPY = '約書亞死後的記載（士師記第1章）';

type Entry = { label: string; icon: () => Element };
const entries = new Map<string, Entry>();
function add(kind: string, label: string, icon: Entry['icon']) {
  entries.set(kind, { label, icon });
}

add('territory-selected', '選取的支派', () => swatch('#b5342666'));
add('territory-context', '其他支派的地業', () => swatch('#79963d18'));
add('territory', '各支派的地業', () => swatch('#79963d66'));
add('territory-early', '已經分出的地（河東、猶大、約瑟家）', () => swatch('#9c443847'));
add('territory-revealed', '已揭曉的支派分地', () => swatch('#4c3b7a6b'));
add('territory-pending', '還沒揭曉的分地', () => swatch('#6e77875c'));
add('territory-unassigned', '還沒分給七個支派的地', () => swatch('#6e77875c'));
add('territory-seven', '按城邑分作七分（尚未拈鬮）', () => swatch('#6e77875c'));
add('boundary-solid', '實線：順著河谷、山嶺', () => line('#2d5840'));
add('boundary-estimate', '推估走向', () => line('#69588f', '7 5'));
add('reuben-shore', '流便地業的西緣：依鹽海東岸重建（書13:23）', () => line('#8b623c'));
add('boundary-dashed', '虛線：只知道從哪裡到哪裡', () => line('#69588f', '7 5'));
add('boundary-gap', '斷開：中間的地方還找不到', () => symbol(
  svgEl('path', { d: 'M-16 0H-5 M5 0H16', stroke: ink, 'stroke-width': 3 }),
  svgEl('circle', { cx: -5, r: 3, stroke: ink, fill: 'var(--jld-bg)', 'stroke-width': 2 }),
  svgEl('circle', { cx: 5, r: 3, stroke: ink, fill: 'var(--jld-bg)', 'stroke-width': 2 }),
));
add('boundary-selected', '選取的界線', () => line('var(--jld-select)'));
add('kanah-side', '加拿河南邊（歸以法蓮）', () => line('#79963d', '3 4'));
add('settlement-halo', '光暈：依城邑群示意', () =>
  swatch('radial-gradient(circle, #c98d34bb, transparent 72%)'));
add('settlement-dot', '城邑分布中的地點', () => symbol(svgEl('circle', { r: 6, fill: '#c98d34', stroke: 'var(--jld-halo)', 'stroke-width': 2 })));
add('unconquered-hatch', '未得之地（書13:2–6）', () => el('span', { className: 'jld-legend-swatch jld-legend-swatch--unconq' }));
add('unconquered-glow', '未得之地（書13:2–6）', () => swatch('radial-gradient(circle, var(--jld-unconq), transparent 72%)'));
for (const certainty of ['exact', 'area', 'multi'] as const) {
  add(`city-${certainty}`, CERTAINTY_COPY[certainty], () => marker(createCityMarker({ ...sample, certainty })));
}
add('selected', '選取的地點', () => ring('var(--jld-select)'));
add('mentioned', '經文提到的地點', () => ring(mention));
add('linked', '經文提到的地點', () => swatch('radial-gradient(circle, var(--jld-mention-accent), transparent 72%)'));
add('edge', '地點在目前畫面之外', () => el('span', { className: 'jld-legend-glyph' }, '↗'));
add('shiloh', '示羅（會幕）', () => marker(createShilohTentMarker(sample)));
add('shiloh-glow', '示羅（會幕）', () => marker(createShilohTentMarker({ ...sample, glow: true })));
add('surveyor', '人停在哪裡只是示意，經文沒有寫路線', () => marker(createSurveyorMarker(0, 0, false)));
add('lot', '拈鬮的次序', () => el('span', { className: 'jld-legend-glyph jld-legend-lot' }, '第一鬮'));
for (const [clan, meta] of Object.entries(CLAN_META)) {
  add(`clan-${clan}`, `${meta.label}（${meta.count} 座）`, () =>
    marker(createLeviteMarker({ ...sample, clan: clan as keyof typeof CLAN_META, refuge: false })));
}
add('refuge', '雙層圓環：六座逃城（河西三座、河東三座）', () => marker(createRefugeMarker(sample)));
for (const action of Object.keys(ACTION_COPY) as TakenAction[]) {
  add(`taken-${action}`, ACTION_COPY[action], () => marker(createTakenMarker({ ...sample, action })));
  add(`judges-${action}`, `${ACTION_COPY[action]}（士師記第1章）`, () =>
    marker(createTakenMarker({ ...sample, action, judgesOnly: true })));
}
add('judges', JUDGES_COPY, () => symbol(svgEl('circle', { r: 7, fill: judges })));
add('relocated-city', '引線：城的位置', () => line(ink));
add('same-site', '同一地點的不同名稱', () => el('span', { className: 'jld-legend-glyph' }, '／'));
add('cluster', '展開此處另外的地點', () => el('span', { className: 'jld-legend-glyph jld-legend-cluster' }, '+2'));
add('alternative', '另一說', () => marker(createAltCandidateMarker(sample)));
add('alternative-line', '在地圖上淡淡標出另一說的位置', () => line(ink, '2 5'));
add('area-outline', CERTAINTY_COPY.area, () => ring(ink, '4 3'));
add('mountain', '山地', () => marker(createMountainMarker(sample)));
add('river', '河流', () => line('var(--jld-river-major)'));
add('valley', '山谷', () => line('var(--jld-valley-line)', '5 4'));
add('river-mention', '經文提到的地點', () => line(mention));
add('water', '海岸線與湖泊', () => swatch('#b7cfd9'));

// Put the symbols readers can point to ahead of the underlying map layers.
function rowPriority(kind: string) {
  if (/^(clan|taken|judges)(-|$)/.test(kind)) return 0;
  if (kind.startsWith('city-') || ['refuge', 'surveyor', 'shiloh', 'unconquered-hatch'].includes(kind)) return 1;
  if (['mentioned', 'settlement-dot', 'cluster', 'selected', 'lot', 'same-site', 'alternative'].includes(kind)) return 2;
  return 3;
}

export function legendText(kind: string) {
  return entries.get(kind)?.label ?? '';
}

export function legendRows(kinds: Set<string>) {
  return [...entries].filter(([kind]) => kinds.has(kind))
    .sort(([a], [b]) => rowPriority(a) - rowPriority(b))
    .map(([kind, { label, icon }]) => {
      const text = kind === 'city-multi' ? `${label}（點開看另一說）` : label;
      return el('div', { className: 'jld-legend-row', 'data-legend-kind': kind }, icon(), el('span', null, text));
    });
}
