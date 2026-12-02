import { svgEl } from '../ui/dom';
import type { Clan } from '../data/types';
import { CLAN_META, type PlaceCertainty, type TakenAction } from '../ui/data';

export interface MarkerOptions {
  x: number;
  y: number;
  selected?: boolean;
  mentioned?: boolean;
  certainty?: PlaceCertainty;
  isMobile?: boolean;
  clickable?: boolean;
  placeId?: string;
  ariaLabel?: string;
  onClick?: () => void;
  onHover?: (hovered: boolean) => void;
  merged?: boolean;
}

function wrapAnchor(opts: MarkerOptions, bodyNodes: SVGElement[], kinds: string[]): SVGGElement {
  const hitR = opts.clickable === false ? 11 : opts.selected ? 24 : 22;
  const markKinds = [...kinds, ...(opts.merged ? ['same-site'] : [])].join(' ');
  const anchor = svgEl('g', {
    class: `jld-marker-anchor${opts.clickable === false ? ' is-static' : ''}`,
    transform: `translate(${opts.x.toFixed(2)}, ${opts.y.toFixed(2)})`,
    'data-point-name': opts.ariaLabel,
    'data-point-kinds': markKinds,
    ...(opts.placeId ? { 'data-place-id': opts.placeId } : {}),
    ...(opts.clickable !== false
      ? {
          tabindex: '0',
          role: 'button',
          'aria-label': opts.ariaLabel ?? '',
        }
      : { 'aria-hidden': 'true' }),
  });

  const scaled = svgEl('g', {
    class: 'jld-marker-group',
    style: 'transform: scale(var(--jld-inv-zoom, 1)); transform-origin: 0 0; transform-box: view-box;',
  });

  if (opts.clickable !== false || opts.ariaLabel) {
    scaled.append(svgEl('circle', { r: hitR, class: 'jld-marker-hitbox' }));
  }
  if (opts.clickable !== false) {
    const focusR = opts.selected ? 20 : 16;
    scaled.append(svgEl('circle', { r: focusR + 2.5, class: 'jld-marker-focus-outer' }));
    scaled.append(svgEl('circle', { r: focusR, class: 'jld-marker-focus-inner' }));
    scaled.append(svgEl('circle', { r: opts.selected ? 19 : 12.5, class: 'jld-marker-hover-ring' }));
  }

  if (opts.selected) {
    const ringR = opts.isMobile ? 17 : 16;
    scaled.append(
      svgEl('circle', {
        r: ringR,
        fill: '#b53426',
        'fill-opacity': '0.14',
        stroke: '#b53426',
        'stroke-width': opts.isMobile ? '3.2' : '3',
        class: 'jld-selected-ring',
        'data-map-kind': 'selected',
      }),
    );
  } else if (opts.mentioned) {
    const baseDotDia = opts.isMobile ? 16 : 14;
    const ringR = opts.certainty === 'multi' ? (opts.isMobile ? 14 : 13) : (baseDotDia + 6) / 2;
    scaled.append(
      svgEl('circle', {
        r: ringR,
        class: 'jld-mention-ring',
        'data-map-kind': 'mentioned',
      }),
    );
  }

  const body = svgEl('g', { class: 'jld-marker-body', 'data-map-kind': markKinds, style: 'transform-origin: 0 0;' });
  for (const n of bodyNodes) body.append(n);
  scaled.append(body);
  anchor.append(scaled);

  if (opts.clickable !== false && opts.onClick) {
    anchor.addEventListener('click', (e) => {
      e.stopPropagation();
      opts.onClick?.();
    });
    anchor.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        e.stopPropagation();
        opts.onClick?.();
      }
    });
  }
  if (opts.onHover) {
    anchor.addEventListener('pointerenter', (e) => {
      if (e.pointerType !== 'touch') opts.onHover?.(true);
    });
    anchor.addEventListener('pointerleave', (e) => {
      if (e.pointerType !== 'touch') opts.onHover?.(false);
    });
    anchor.addEventListener('focus', () => {
      if (anchor.matches(':focus-visible')) opts.onHover?.(true);
    });
    anchor.addEventListener('blur', () => opts.onHover?.(false));
  }

  return anchor;
}

export function createCityMarker(
  opts: MarkerOptions & { fill?: string; stroke?: string; radius?: number; judges?: boolean },
): SVGGElement {
  const certainty = opts.certainty ?? 'exact';
  const nodes: SVGElement[] = [];
  const kinds = [`city-${certainty}`, ...(opts.judges ? ['judges'] : [])];

  if (certainty === 'multi') {
    const outerR = opts.isMobile ? 11 : 10;
    const innerR = opts.isMobile ? 6.5 : 5.5;
    nodes.push(
      svgEl('circle', {
        r: outerR,
        fill: 'none',
        stroke: 'var(--jld-halo, #fbfaf7)',
        'stroke-width': '3.5',
      }),
      svgEl('circle', {
        r: outerR,
        fill: 'none',
        stroke: 'var(--jld-city-alt-ring, rgba(87, 91, 99, 0.82))',
        'stroke-width': '1.6',
        'stroke-dasharray': '3 2.5',
      }),
      svgEl('circle', {
        r: innerR,
        fill: opts.fill ?? 'var(--jld-city-solid, #2d3440)',
        stroke: opts.stroke ?? 'var(--jld-halo, #fbfaf7)',
        'stroke-width': '3',
      }),
    );
    return wrapAnchor(opts, nodes, kinds);
  }

  if (certainty === 'area') {
    const r = opts.radius ?? (opts.selected ? (opts.isMobile ? 9.5 : 9) : opts.isMobile ? 7.5 : 6.5);
    nodes.push(
      svgEl('circle', {
        r,
        fill: 'var(--jld-bg, #f4f3ef)',
        stroke: 'var(--jld-halo, #fbfaf7)',
        'stroke-width': '5.5',
      }),
      svgEl('circle', {
        r,
        fill: 'var(--jld-bg, #f4f3ef)',
        stroke: opts.fill ?? 'var(--jld-city-approx-stroke, #464e5a)',
        'stroke-width': '2.8',
      }),
    );
    return wrapAnchor(opts, nodes, kinds);
  }

  const r = opts.radius ?? (opts.selected ? (opts.isMobile ? 9.5 : 9) : opts.isMobile ? 8 : 7);
  return wrapAnchor(opts, [
    svgEl('circle', {
      r,
      fill: opts.fill ?? 'var(--jld-city-solid, #2d3440)',
      stroke: opts.stroke ?? 'var(--jld-halo, #fbfaf7)',
      'stroke-width': '2.2',
    }),
  ], kinds);
}

export function createShilohTentMarker(opts: MarkerOptions & { glow?: boolean }): SVGGElement {
  const sc = opts.isMobile ? 0.88 : 0.84;
  const rx = (n: number) => +(n * sc).toFixed(2);
  const nodes: SVGElement[] = [];
  if (opts.glow !== undefined) {
    nodes.push(
      svgEl('circle', {
        r: rx(19),
        fill: 'var(--jld-accent, #284a7c)',
        'fill-opacity': '0.16',
        stroke: 'var(--jld-accent, #284a7c)',
        'stroke-width': '2',
        'stroke-opacity': '0.5',
        class: 'jld-shiloh-glow',
        'data-map-kind': 'shiloh-glow',
        ...(opts.glow ? {} : { style: 'display:none;' }),
      }),
    );
  }
  // 帳幕剪影：平脊斜頂帳篷＋兩側斜拉繩釘地樁＋底部基線＋中央拱門開口，與山峰實心／尖角三角明確區隔
  const canopy = `M${rx(-2.8)},${rx(-8.5)} L${rx(2.8)},${rx(-8.5)} Q${rx(6.4)},${rx(-1.8)} ${rx(10.8)},${rx(6.5)} L${rx(-10.8)},${rx(6.5)} Q${rx(-6.4)},${rx(-1.8)} ${rx(-2.8)},${rx(-8.5)} Z`;
  const framePaths = [
    canopy,
    `M${rx(-10.2)},${rx(5)} L${rx(-14.2)},${rx(6.5)} M${rx(-14.2)},${rx(4.8)} L${rx(-14.2)},${rx(7.8)}`,
    `M${rx(10.2)},${rx(5)} L${rx(14.2)},${rx(6.5)} M${rx(14.2)},${rx(4.8)} L${rx(14.2)},${rx(7.8)}`,
    `M${rx(-12.2)},${rx(6.5)} L${rx(12.2)},${rx(6.5)}`,
  ];
  // 白色／深底邊暈框確保暗景／亮景都清楚不糊
  for (const d of framePaths) {
    nodes.push(
      svgEl('path', {
        d,
        fill: d === canopy ? 'var(--jld-halo, #fbfaf7)' : 'none',
        stroke: 'var(--jld-halo, #fbfaf7)',
        'stroke-width': '4.2',
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      }),
    );
  }
  nodes.push(
    svgEl('path', {
      d: canopy,
      fill: 'var(--jld-halo, #fbfaf7)',
      stroke: 'var(--jld-ink, #22252a)',
      'stroke-width': '2',
      'stroke-linejoin': 'round',
    }),
    // 平屋脊橫梁強調帳幕水平頂
    svgEl('line', {
      x1: rx(-3.8),
      y1: rx(-8.5),
      x2: rx(3.8),
      y2: rx(-8.5),
      stroke: 'var(--jld-ink, #22252a)',
      'stroke-width': '2.2',
      'stroke-linecap': 'round',
    }),
    // 左右牽繩與營釘
    svgEl('path', {
      d: `M${rx(-9.6)},${rx(4.2)} L${rx(-14.2)},${rx(6.5)} M${rx(-14.2)},${rx(4.8)} L${rx(-14.2)},${rx(7.8)} M${rx(9.6)},${rx(4.2)} L${rx(14.2)},${rx(6.5)} M${rx(14.2)},${rx(4.8)} L${rx(14.2)},${rx(7.8)}`,
      fill: 'none',
      stroke: 'var(--jld-ink, #22252a)',
      'stroke-width': '1.5',
      'stroke-linecap': 'round',
    }),
    // 營地基線
    svgEl('line', {
      x1: rx(-12.2),
      y1: rx(6.5),
      x2: rx(12.2),
      y2: rx(6.5),
      stroke: 'var(--jld-ink, #22252a)',
      'stroke-width': '1.9',
      'stroke-linecap': 'round',
    }),
    // 中央深色帳門開口
    svgEl('path', {
      d: `M${rx(-3.4)},${rx(6.5)} L${rx(-2.4)},${rx(-0.5)} Q0,${rx(-3.2)} ${rx(2.4)},${rx(-0.5)} L${rx(3.4)},${rx(6.5)} Z`,
      fill: 'var(--jld-ink, #22252a)',
    }),
  );
  return wrapAnchor(opts, nodes, ['shiloh']);
}

export function surveyorDimensions(mapWidthCss: number, isMobile: boolean): { scale: number; halfW: number; halfH: number; haloW: number } {
  if (mapWidthCss <= 440) {
    const s = 0.44;
    return {
      scale: s,
      halfW: +(3.5 * s + 1.0).toFixed(2),
      halfH: +(7.3 * s + 0.9).toFixed(2),
      haloW: 1.5,
    };
  }
  const s = isMobile ? 0.48 : 0.56;
  return {
    scale: s,
    halfW: +(3.5 * s + 1.0).toFixed(2),
    halfH: +(7.3 * s + 0.9).toFixed(2),
    haloW: isMobile ? 1.6 : 1.9,
  };
}

export function createSurveyorMarker(
  x: number,
  y: number,
  isMobile: boolean,
  opacity = 1,
  haloWidth?: number,
  mapWidthCss = isMobile ? 390 : 720,
): SVGGElement {
  const { scale: s, haloW } = surveyorDimensions(mapWidthCss, isMobile);
  const hw = haloWidth ?? haloW;
  const g = svgEl('g', {
    transform: `translate(${x.toFixed(2)}, ${y.toFixed(2)})`,
    opacity: opacity.toFixed(3),
    'aria-hidden': 'true',
    class: 'jld-surveyor',
    'data-map-kind': 'surveyor',
    'data-point-name': '勘地的人',
    'data-point-kinds': 'surveyor',
  });
  const scaled = svgEl('g', {
    class: 'jld-marker-group',
    style: 'transform: scale(var(--jld-inv-zoom, 1)); transform-origin: 0 0; transform-box: view-box;',
  });
  const r2 = (v: number) => +(v * s).toFixed(2);
  const hr = r2(2.6);
  const hy = r2(-4.7);
  const bodyD = `M${r2(-3.5)},${r2(5.6)} L${r2(-2.4)},${r2(-1.6)} Q0,${r2(-3.4)} ${r2(2.4)},${r2(-1.6)} L${r2(3.5)},${r2(5.6)} Z`;

  scaled.append(
    svgEl('g', { stroke: 'var(--jld-halo, #fbfaf7)', 'stroke-width': String(hw), 'stroke-linejoin': 'round', fill: 'var(--jld-ink, #22252a)' },
      svgEl('circle', { cx: 0, cy: hy, r: hr }),
      svgEl('path', { d: bodyD }),
    ),
    svgEl('circle', { cx: 0, cy: hy, r: hr, fill: 'var(--jld-ink, #22252a)' }),
    svgEl('path', { d: bodyD, fill: 'var(--jld-ink, #22252a)' }),
  );
  g.append(scaled);
  return g;
}

export function createRefugeMarker(opts: MarkerOptions): SVGGElement {
  return wrapAnchor(opts, [
    svgEl('circle', { r: 12.5, fill: 'none', stroke: 'var(--jld-halo)', 'stroke-width': 4.8 }),
    svgEl('circle', { r: 12.5, fill: 'none', stroke: 'var(--jld-ink)', 'stroke-width': 2.4 }),
    svgEl('circle', { r: 5.5, fill: 'var(--jld-halo)', stroke: 'var(--jld-ink)', 'stroke-width': 2 }),
  ], ['refuge']);
}

export function createLeviteMarker(
  opts: MarkerOptions & { clan: Clan; refuge: boolean; faded?: boolean },
): SVGGElement {
  const meta = CLAN_META[opts.clan];
  const color = meta.color;
  const certainty = opts.certainty ?? 'exact';
  const hollow = certainty === 'area';
  const half = opts.selected ? (opts.isMobile ? 9.5 : 9) : opts.isMobile ? 8 : 7;
  const nodes: SVGElement[] = [];

  if (certainty === 'multi' && !opts.refuge) {
    const outerR = half + 3.5;
    nodes.push(
      svgEl('circle', {
        r: outerR,
        fill: 'none',
        stroke: 'var(--jld-city-alt-ring, rgba(87, 91, 99, 0.82))',
        'stroke-width': '1.6',
        'stroke-dasharray': '3 2.5',
      }),
    );
  }

  if (opts.refuge) {
    const rr = opts.isMobile ? 13.5 : 12.5;
    nodes.push(
      svgEl('circle', { r: rr, fill: 'none', stroke: 'var(--jld-halo, #fbfaf7)', 'stroke-width': '4.8' }),
      svgEl('circle', { r: rr, fill: 'none', stroke: color, 'stroke-width': opts.isMobile ? '2.6' : '2.4' }),
    );
  }

  const shapeFill = hollow ? 'var(--jld-bg, #f4f3ef)' : color;
  if (meta.shape === 'circle') {
    if (hollow) nodes.push(svgEl('circle', { r: half, fill: shapeFill, stroke: 'var(--jld-halo, #fbfaf7)', 'stroke-width': '4.5' }));
    nodes.push(svgEl('circle', { r: half, fill: shapeFill, stroke: hollow ? color : 'var(--jld-halo, #fbfaf7)', 'stroke-width': hollow ? '2.4' : '3' }));
  } else if (meta.shape === 'square') {
    if (hollow) {
      nodes.push(svgEl('rect', { x: -half, y: -half, width: half * 2, height: half * 2, fill: shapeFill, stroke: 'var(--jld-halo, #fbfaf7)', 'stroke-width': '4.5' }));
    }
    nodes.push(
      svgEl('rect', {
        x: -half,
        y: -half,
        width: half * 2,
        height: half * 2,
        fill: shapeFill,
        stroke: hollow ? color : 'var(--jld-halo, #fbfaf7)',
        'stroke-width': hollow ? '2.4' : '3',
      }),
    );
  } else if (meta.shape === 'triangle') {
    const rTop = half + 1.5;
    const rSide = half + 1.5;
    const rBot = half - 0.5;
    const td = `M0,${-rTop} L${rSide},${rBot} L${-rSide},${rBot} Z`;
    if (hollow) nodes.push(svgEl('path', { d: td, fill: shapeFill, stroke: 'var(--jld-halo, #fbfaf7)', 'stroke-width': '4.8', 'stroke-linejoin': 'round' }));
    nodes.push(
      svgEl('path', {
        d: td,
        fill: shapeFill,
        stroke: hollow ? color : 'var(--jld-halo, #fbfaf7)',
        'stroke-width': hollow ? '2.4' : '3',
        'stroke-linejoin': 'round',
      }),
    );
  } else {
    const d = half + 2;
    const dd = `M0,${-d} L${d},0 L0,${d} L${-d},0 Z`;
    if (hollow) nodes.push(svgEl('path', { d: dd, fill: shapeFill, stroke: 'var(--jld-halo, #fbfaf7)', 'stroke-width': '4.8', 'stroke-linejoin': 'round' }));
    nodes.push(
      svgEl('path', {
        d: dd,
        fill: shapeFill,
        stroke: hollow ? color : 'var(--jld-halo, #fbfaf7)',
        'stroke-width': hollow ? '2.4' : '3',
        'stroke-linejoin': 'round',
      }),
    );
  }

  const kinds = [`clan-${opts.clan}`];
  if (opts.refuge) kinds.push('refuge');
  if (hollow || (certainty === 'multi' && !opts.refuge)) kinds.push(`city-${certainty}`);
  const g = wrapAnchor(opts, nodes, kinds);
  g.classList.add('jld-levite-marker');
  if (opts.faded) g.setAttribute('opacity', '0.20');
  return g;
}

function buildTakenShape(action: TakenAction, radius: number, color: string, hollow = false): SVGElement[] {
  if (action === '同住') {
    return [
      svgEl('circle', { r: radius, fill: 'var(--jld-halo, #fbfaf7)', stroke: 'var(--jld-halo, #fbfaf7)', 'stroke-width': '3.2' }),
      svgEl('circle', { r: radius, fill: 'var(--jld-bg, #f4f3ef)', stroke: color, 'stroke-width': '2.2' }),
      svgEl('path', { d: `M${-radius},0 A${radius},${radius} 0 0 0 ${radius},0 Z`, fill: hollow ? 'none' : color }),
    ];
  }
  if (action === '服苦') {
    return [
      svgEl('rect', {
        x: -radius,
        y: -radius,
        width: radius * 2,
        height: radius * 2,
        fill: hollow ? 'var(--jld-bg, #f4f3ef)' : color,
        stroke: hollow ? color : 'var(--jld-halo, #fbfaf7)',
        'stroke-width': hollow ? '2.4' : '3.5',
      }),
    ];
  }
  if (action === '仍有存留') {
    const t = radius + 1.5;
    const b = radius - 0.5;
    const d = `M0,${-t} L${t},${b} L${-t},${b} Z`;
    return [
      svgEl('path', { d, fill: 'var(--jld-bg, #f4f3ef)', stroke: 'var(--jld-halo, #fbfaf7)', 'stroke-width': '6', 'stroke-linejoin': 'round' }),
      svgEl('path', { d, fill: 'var(--jld-bg, #f4f3ef)', stroke: color, 'stroke-width': '2.6', 'stroke-linejoin': 'round' }),
    ];
  }
  // 攻取（小旗標）
  const d = `M${-radius * 0.5},${radius + 1} L${-radius * 0.5},${-radius - 1} L${radius + 1},${-radius * 0.45} L${-radius * 0.5},0 Z`;
  return [
    svgEl('path', { d, fill: hollow ? 'var(--jld-bg, #f4f3ef)' : color, stroke: 'var(--jld-halo, #fbfaf7)', 'stroke-width': '4.5', 'stroke-linejoin': 'round' }),
    svgEl('path', { d, fill: hollow ? 'var(--jld-bg, #f4f3ef)' : color, stroke: color, 'stroke-width': '2.2', 'stroke-linejoin': 'round' }),
  ];
}

export function createTakenMarker(
  opts: MarkerOptions & {
    action: TakenAction;
    secondaryAction?: TakenAction | null;
    judgesOnly?: boolean;
    judgesBadgeAction?: TakenAction | null;
  },
): SVGGElement {
  const certainty = opts.certainty ?? 'exact';
  const r = opts.selected ? (opts.isMobile ? 9.5 : 9) : opts.isMobile ? 7.5 : 6.6;
  const mainColor = opts.judgesOnly ? 'var(--jld-judges, #8c5616)' : 'var(--jld-unconq, #783c2a)';
  const nodes: SVGElement[] = [];

  if (certainty === 'multi') {
    nodes.push(
      svgEl('circle', {
        r: r + 4,
        fill: 'none',
        stroke: 'var(--jld-city-alt-ring, rgba(87, 91, 99, 0.82))',
        'stroke-width': '1.6',
        'stroke-dasharray': '3 2.5',
      }),
    );
  }
  nodes.push(...buildTakenShape(opts.action, r, mainColor, certainty === 'area'));

  if (opts.secondaryAction) {
    const secDx = opts.judgesBadgeAction ? -11 : 11;
    const secG = svgEl('g', { transform: `translate(${secDx}, -10)` });
    for (const sn of buildTakenShape(opts.secondaryAction, 5.8, mainColor, false)) {
      secG.append(sn);
    }
    nodes.push(secG);
  }

  if (opts.judgesBadgeAction) {
    const badgeG = svgEl('g', { transform: 'translate(11, -10)' });
    for (const bn of buildTakenShape(opts.judgesBadgeAction, 6.2, 'var(--jld-judges, #8c5616)', false)) {
      badgeG.append(bn);
    }
    nodes.push(badgeG);
  }

  const prefix = opts.judgesOnly ? 'judges' : 'taken';
  const kinds = [`${prefix}-${opts.action}`];
  if (opts.secondaryAction) kinds.push(`${prefix}-${opts.secondaryAction}`);
  if (opts.judgesBadgeAction) kinds.push(`judges-${opts.judgesBadgeAction}`);
  if (certainty === 'multi' || (certainty === 'area' && opts.action !== '仍有存留')) kinds.push(`city-${certainty}`);
  return wrapAnchor(opts, nodes, kinds);
}

export function createAltCandidateMarker(opts: MarkerOptions): SVGGElement {
  return wrapAnchor(opts, [
    svgEl('circle', {
      r: 6.5,
      fill: 'var(--jld-bg, #f4f3ef)',
      'fill-opacity': '0.94',
      stroke: 'var(--jld-city-approx-stroke, #464e5a)',
      'stroke-width': '2',
      'stroke-dasharray': '3 2.5',
    }),
  ], ['alternative']);
}

/** 設計稿 §9.1 山脈／山地雙線稜峰小符號（一般為精簡小標 11×9 css px，提及或選取時略放大） */
export function createMountainMarker(opts: MarkerOptions & { major?: boolean }): SVGGElement {
  const prominent = Boolean(opts.selected || opts.mentioned);
  const hw = prominent ? (opts.major ? 8 : 7) : (opts.major ? 6 : 5.2);
  const h = prominent ? (opts.major ? 6.5 : 5.5) : (opts.major ? 4.8 : 4.2);
  const stroke = opts.mentioned ? 'var(--jld-mention-accent, #9e540f)' : 'var(--jld-mtn-mark, #594b3b)';
  const outer = `M${-hw},${h} L0,${-h} L${hw},${h} Z`;
  const innerRidge = `M0,${-h} L${(hw * 0.28).toFixed(1)},${(h * 0.25).toFixed(1)} L${(-hw * 0.12).toFixed(1)},${h}`;
  const nodes: SVGElement[] = [];
  if (prominent) {
    nodes.push(
      svgEl('circle', {
        r: '15',
        fill: 'var(--jld-link-aura, rgba(232, 168, 72, 0.42))',
        'fill-opacity': '0.42',
      }),
    );
  }
  nodes.push(
    svgEl('path', {
      d: outer,
      fill: 'var(--jld-halo, #fbfaf7)',
      'fill-opacity': '0.88',
      stroke: 'var(--jld-halo, #fbfaf7)',
      'stroke-width': prominent ? '4.2' : '3.4',
      'stroke-linejoin': 'round',
    }),
    svgEl('path', {
      d: outer,
      fill: 'var(--jld-halo, #fbfaf7)',
      'fill-opacity': '0.82',
      stroke,
      'stroke-width': prominent ? '1.6' : '1.4',
      'stroke-linejoin': 'round',
    }),
    svgEl('path', {
      d: innerRidge,
      fill: 'none',
      stroke,
      'stroke-width': prominent ? '1.3' : '1.1',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    }),
  );
  return wrapAnchor(opts, nodes, ['mountain']);
}
