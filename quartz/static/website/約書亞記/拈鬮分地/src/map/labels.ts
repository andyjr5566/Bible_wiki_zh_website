import { svgEl } from '../ui/dom';

export type LabelVariant =
  | 'city'
  | 'selected'
  | 'tribe'
  | 'unconq'
  | 'water'
  | 'water-major'
  | 'valley'
  | 'mtn'
  | 'region'
  | 'alt';

export interface WaterPolySvg {
  id: string;
  pts: ReadonlyArray<readonly [number, number]>;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export interface LabelCandidate {
  id: string;
  text: string;
  subBadge?: string;
  x: number;
  y: number;
  priority: 1 | 2 | 3 | 4 | 5 | 6;
  variant: LabelVariant;
  centerAnchor?: boolean;
  vertical?: boolean;
  mentioned?: boolean;
  opacity?: number;
  symbolRadiusCss?: number;
  staysInPlace?: boolean;
  allowLeader?: boolean;
  allowOnWater?: boolean;
  attachedSymbol?: { el: SVGGElement; rCss: number };
}

export interface ScreenBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface LabelLayoutBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

interface Seg2D {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface LabelLayoutResult {
  el: SVGGElement;
  attachedSymbols: SVGGElement[];
  placedBoxesCss: ScreenBox[];
  placedIds: string[];
}

function labelFontSize(variant: LabelCandidate['variant'], isMobile = false): number {
  return variant === 'tribe'
    ? 16
    : variant === 'selected'
      ? isMobile ? 16 : 15
      : variant === 'water-major'
        ? 15
        : variant === 'city'
          ? isMobile ? 15 : 14
          : variant === 'unconq'
            ? 14
            : variant === 'region' || variant === 'water'
              ? 13
              : 12.5;
}

function estimateSize(
  text: string,
  variant: LabelCandidate['variant'],
  hasSubBadge: boolean,
  vertical?: boolean,
  isMobile = false,
): { w: number; h: number; fs: number } {
  const fontSize = labelFontSize(variant, isMobile);
  const tracking = variant === 'water-major' ? 1.28 : variant === 'region' ? 1.2 : 1.02;
  if (vertical) {
    const h = text.length * fontSize * 1.28 + 10;
    const w = fontSize + 10;
    return { w, h, fs: fontSize };
  }
  let w = 0;
  for (const ch of text) {
    w += (ch.charCodeAt(0) > 127 ? fontSize * 1.04 : fontSize * 0.62) * tracking;
  }
  w += 10;
  const h = hasSubBadge ? fontSize + 30 : fontSize + 8;
  return { w: Math.max(w, hasSubBadge ? 60 : 24), h, fs: fontSize };
}

export function boxesOverlap(a: ScreenBox, b: ScreenBox, pad = 4): boolean {
  return !(
    a.right + pad <= b.left ||
    a.left - pad >= b.right ||
    a.bottom + pad <= b.top ||
    a.top - pad >= b.bottom
  );
}

function insideFrame(box: ScreenBox, frame: LabelLayoutBounds | null, margin = 14): boolean {
  if (!frame) return true;
  return (
    box.left >= frame.minX + margin &&
    box.right <= frame.maxX - margin &&
    box.top >= frame.minY + margin &&
    box.bottom <= frame.maxY - margin
  );
}

function ccw(ax: number, ay: number, bx: number, by: number, cx: number, cy: number): number {
  return (cy - ay) * (bx - ax) > (by - ay) * (cx - ax) ? 1 : -1;
}

function segmentsCross(a: Seg2D, b: Seg2D): boolean {
  const d1 = ccw(a.x1, a.y1, a.x2, a.y2, b.x1, b.y1);
  const d2 = ccw(a.x1, a.y1, a.x2, a.y2, b.x2, b.y2);
  const d3 = ccw(b.x1, b.y1, b.x2, b.y2, a.x1, a.y1);
  const d4 = ccw(b.x1, b.y1, b.x2, b.y2, a.x2, a.y2);
  return d1 !== d2 && d3 !== d4;
}

function pointInPoly(x: number, y: number, pts: ReadonlyArray<readonly [number, number]>): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i][0];
    const yi = pts[i][1];
    const xj = pts[j][0];
    const yj = pts[j][1];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-12) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

function boxIntersectsWater(
  boxCss: ScreenBox,
  scaleSvgToCss: number,
  waterPolysSvg: ReadonlyArray<WaterPolySvg>,
): boolean {
  if (!waterPolysSvg.length) return false;
  const inv = 1 / Math.max(0.05, scaleSvgToCss);
  const minX = boxCss.left * inv;
  const maxX = boxCss.right * inv;
  const minY = boxCss.top * inv;
  const maxY = boxCss.bottom * inv;

  for (const wp of waterPolysSvg) {
    if (maxX < wp.minX || minX > wp.maxX || maxY < wp.minY || minY > wp.maxY) continue;
    const xs = [minX, (minX + maxX) * 0.5, maxX];
    const ys = [minY, (minY + maxY) * 0.5, maxY];
    for (const sx of xs) {
      for (const sy of ys) {
        if (pointInPoly(sx, sy, wp.pts)) return true;
      }
    }
    const segs: Seg2D[] = [
      { x1: minX, y1: minY, x2: maxX, y2: minY },
      { x1: maxX, y1: minY, x2: maxX, y2: maxY },
      { x1: maxX, y1: maxY, x2: minX, y2: maxY },
      { x1: minX, y1: maxY, x2: minX, y2: minY },
    ];
    for (let i = 0, j = wp.pts.length - 1; i < wp.pts.length; j = i++) {
      const p1 = wp.pts[j];
      const p2 = wp.pts[i];
      if (p1[0] >= minX && p1[0] <= maxX && p1[1] >= minY && p1[1] <= maxY) return true;
      if (Math.max(p1[0], p2[0]) < minX || Math.min(p1[0], p2[0]) > maxX) continue;
      if (Math.max(p1[1], p2[1]) < minY || Math.min(p1[1], p2[1]) > maxY) continue;
      const edge: Seg2D = { x1: p1[0], y1: p1[1], x2: p2[0], y2: p2[1] };
      for (const s of segs) {
        if (segmentsCross(edge, s)) return true;
      }
    }
  }
  return false;
}

function edgeDistToBox(cx: number, cy: number, box: ScreenBox): number {
  const dx = Math.max(0, box.left - cx, cx - box.right);
  const dy = Math.max(0, box.top - cy, cy - box.bottom);
  return Math.hypot(dx, dy);
}

function makeTextBox(
  cx: number,
  cy: number,
  dx: number,
  dy: number,
  anchor: 'start' | 'middle' | 'end',
  w: number,
  h: number,
  fs: number,
  vertical?: boolean,
  hasSubBadge?: boolean,
): ScreenBox {
  const ax = cx + dx;
  const ay = cy + dy;
  const rawLeft = anchor === 'middle' ? ax - w / 2 : anchor === 'end' ? ax - w : ax;
  const rawRight = rawLeft + w;
  if (vertical) {
    return { left: rawLeft - 3, top: ay - h / 2 - 3, right: rawRight + 3, bottom: ay + h / 2 + 3 };
  }
  if (hasSubBadge) {
    // 主文字 16px＋描邊實測上緣可達 ay - 20，下方鬮次膠囊寬 54px 至 ay + 29
    const badgeLeft = anchor === 'middle' ? ax - 29 : anchor === 'end' ? ax - 57 : ax - 2;
    const badgeRight = badgeLeft + 58;
    return {
      left: Math.min(rawLeft - 2.5, badgeLeft),
      top: ay - 20.5,
      right: Math.max(rawRight + 2.5, badgeRight),
      bottom: ay + 29.5,
    };
  }
  // SVG alphabetic baseline 實際字高＋描邊 halo
  return { left: rawLeft - 2.5, top: ay - (fs * 0.98 + 2.5), right: rawRight + 2.5, bottom: ay + (fs * 0.30 + 2.5) };
}

function clipLeaderEnd(cx: number, cy: number, box: ScreenBox, symR: number): Seg2D | null {
  const bx = (box.left + box.right) / 2;
  const by = (box.top + box.bottom) / 2;
  const vx = bx - cx;
  const vy = by - cy;
  const dist = Math.hypot(vx, vy);
  if (dist < symR + 6) return null;
  const ux = vx / dist;
  const uy = vy / dist;

  // 從符號外緣 2px 起算，止於文字框邊緣外 3px
  const startD = symR + 2;
  const halfW = (box.right - box.left) / 2 + 3;
  const halfH = (box.bottom - box.top) / 2 + 3;
  const tx = Math.abs(ux) > 1e-4 ? halfW / Math.abs(ux) : Infinity;
  const ty = Math.abs(uy) > 1e-4 ? halfH / Math.abs(uy) : Infinity;
  const endD = dist - Math.min(tx, ty);
  if (endD <= startD + 2) return null;

  return {
    x1: cx + ux * startD,
    y1: cy + uy * startD,
    x2: cx + ux * endD,
    y2: cy + uy * endD,
  };
}

/**
 * 依設計稿 §10.5 全站統一標籤碰撞退讓與細牽引線配置。
 * - 第 1 階段嚴格緊貼記號四周（手機 <= symR + 8px，桌機 <= symR + 10px）。
 * - 陸地地名避開海／湖水面；放不下時僅重要地標用短引線拉出，其餘優雅隱名，絕不飄遠。
 */
export function layoutLabels(
  candidates: LabelCandidate[],
  scaleSvgToCss: number,
  occupiedBoxesCss: ScreenBox[] = [],
  frameBoundsCss: LabelLayoutBounds | null = null,
  uiOverlayBoxesCss: ScreenBox[] = [],
  isMobile = false,
  preferredIds?: ReadonlySet<string>,
  waterPolysSvg: ReadonlyArray<WaterPolySvg> = [],
): LabelLayoutResult {
  const root = svgEl('g', { class: 'jld-labels-root' });
  const leaderLayer = svgEl('g', { class: 'jld-leaders-layer', 'aria-hidden': 'true' });
  const textLayer = svgEl('g', { class: 'jld-labels-layer', 'aria-hidden': 'true' });
  const attachedSymbols: SVGGElement[] = [];

  const sorted = [...candidates].sort((a, b) => {
    if (a.priority !== b.priority) return a.priority - b.priority;
    if (preferredIds?.size) {
      const ap = preferredIds.has(a.id) ? 0 : 1;
      const bp = preferredIds.has(b.id) ? 0 : 1;
      if (ap !== bp) return ap - bp;
    }
    return 0;
  });
  const blocked: ScreenBox[] = [...uiOverlayBoxesCss, ...occupiedBoxesCss];
  const placedBoxesCss: ScreenBox[] = [];
  const placedIds: string[] = [];
  const placedLeadersCss: Seg2D[] = [];
  let leaderCount = 0;

  for (const c of sorted) {
    const cx = c.x * scaleSvgToCss;
    const cy = c.y * scaleSvgToCss;

    // 附屬地形小標（如未提及山峰三角形）需先檢查不撞到已佔用與 UI 浮層
    let attachedBox: ScreenBox | null = null;
    if (c.attachedSymbol) {
      const r = c.attachedSymbol.rCss;
      attachedBox = { left: cx - r, top: cy - r, right: cx + r, bottom: cy + r };
      if (!insideFrame(attachedBox, frameBoundsCss, 14) || blocked.some((b) => boxesOverlap(attachedBox!, b, 3))) {
        continue;
      }
    }

    const { w, h, fs } = estimateSize(c.text, c.variant, Boolean(c.subBadge), c.vertical, isMobile);
    const symR = c.symbolRadiusCss ?? 9;
    const closeGap = isMobile ? 4.5 : 5.5;
    const maxEdgeGap = isMobile ? 7.5 : 9.5;
    const isWaterRole = c.allowOnWater === true;

    let chosenDx = 0;
    let chosenDy = 0;
    let chosenAnchor: 'start' | 'middle' | 'end' = c.centerAnchor ? 'middle' : 'start';
    let chosenBox: ScreenBox | null = null;
    let leaderSegCss: Seg2D | null = null;

    const fitsAll = (box: ScreenBox, extraPad = 4) => {
      if (!insideFrame(box, frameBoundsCss, 14)) return false;
      if (uiOverlayBoxesCss.some((u) => boxesOverlap(box, u, 6))) return false;
      if (!isWaterRole && waterPolysSvg.length > 0 && boxIntersectsWater(box, scaleSvgToCss, waterPolysSvg)) {
        return false;
      }
      for (const b of blocked) {
        const isOwnSym =
          !c.centerAnchor &&
          Math.abs((b.left + b.right) * 0.5 - cx) < 2 &&
          Math.abs((b.top + b.bottom) * 0.5 - cy) < 2;
        if (boxesOverlap(box, b, isOwnSym ? 0.5 : Math.max(4, extraPad))) return false;
      }
      return true;
    };

    if (c.centerAnchor) {
      const shifts: Array<[number, number]> = c.staysInPlace
        ? c.vertical
          ? [[0, 0], [0, -18], [0, 18], [16, 0], [-16, 0], [0, -34], [0, 34], [18, -20], [18, 20], [-18, -20], [-18, 20], [28, 0], [-28, 0], [0, -48], [0, 48]]
          : [[0, 4], [18, 4], [28, 4], [38, 4], [-18, 4], [-28, 4], [-38, 4], [0, -14], [0, 18], [22, -12], [22, 14], [-22, -12], [-22, 14]]
        : c.vertical
          ? [[0, 0], [0, 24], [0, -24], [18, 0], [-18, 0], [0, 44], [0, -44], [28, 0], [-28, 0]]
          : [
              [0, 4], [16, 4], [-16, 4], [0, -14], [0, 18], [26, 4], [-26, 4],
              [18, -14], [-18, -14], [18, 18], [-18, 18],
              [36, 4], [-36, 4], [36, -16], [-36, -16], [36, 18], [-36, 18],
              [46, 4], [-46, 4], [0, -32], [0, 34],
            ];
      for (const [sdx, sdy] of shifts) {
        const box = makeTextBox(cx, cy, sdx, sdy, 'middle', w, h, fs, c.vertical, Boolean(c.subBadge));
        if (fitsAll(box, 3)) {
          chosenDx = sdx;
          chosenDy = sdy;
          chosenAnchor = 'middle';
          chosenBox = box;
          break;
        }
      }
      if (!chosenBox && c.allowLeader && leaderCount < 6) {
        const lSymR = c.symbolRadiusCss ?? 8;
        const angles = [-90, -60, -120, 0, 180, 60, 120, 90, -30, -150, 30, 150];
        const radii = [32, 42, 52];
        outerCenter: for (const rDist of radii) {
          for (const deg of angles) {
            const rad = (deg * Math.PI) / 180;
            const cosA = Math.cos(rad);
            const sinA = Math.sin(rad);
            const anchor: 'start' | 'middle' | 'end' =
              cosA > 0.35 ? 'start' : cosA < -0.35 ? 'end' : 'middle';
            const dx = cosA * rDist;
            const dy = sinA * rDist + 4.5;
            const box = makeTextBox(cx, cy, dx, dy, anchor, w, h, fs, c.vertical, Boolean(c.subBadge));
            if (!fitsAll(box, 3)) continue;
            const seg = clipLeaderEnd(cx, cy, box, lSymR);
            if (!seg || placedLeadersCss.some((prev) => segmentsCross(seg, prev))) continue;
            chosenDx = dx;
            chosenDy = dy;
            chosenAnchor = anchor;
            chosenBox = box;
            leaderSegCss = seg;
            break outerCenter;
          }
        }
      }
    } else {
      // 第 1 階段：緊貼 8 方位，確保文字外緣離記號不超過 symR + 8px(手機) / 10px(桌機)
      const diagR = symR + closeGap;
      const dxDiag = Math.round(diagR * 0.72);
      const yEdgeDiag = Math.round(diagR * 0.70);
      const baselineCenter = Math.round(fs * 0.34);
      const bottomGapDy = Math.ceil(fs * 0.94);
      const topGapDy = Math.ceil(fs * 0.28);

      const offsets: Array<{ dx: number; dy: number; anchor: 'start' | 'middle' | 'end' }> = [
        { dx: symR + closeGap, dy: baselineCenter, anchor: 'start' },
        { dx: -(symR + closeGap), dy: baselineCenter, anchor: 'end' },
        { dx: 0, dy: -(symR + closeGap + topGapDy), anchor: 'middle' },
        { dx: 0, dy: symR + closeGap + bottomGapDy, anchor: 'middle' },
        { dx: dxDiag, dy: -(yEdgeDiag + topGapDy), anchor: 'start' },
        { dx: dxDiag, dy: yEdgeDiag + bottomGapDy, anchor: 'start' },
        { dx: -dxDiag, dy: -(yEdgeDiag + topGapDy), anchor: 'end' },
        { dx: -dxDiag, dy: yEdgeDiag + bottomGapDy, anchor: 'end' },
      ];
      for (const opt of offsets) {
        const box = makeTextBox(cx, cy, opt.dx, opt.dy, opt.anchor, w, h, fs, false, false);
        if (fitsAll(box, 4)) {
          chosenDx = opt.dx;
          chosenDy = opt.dy;
          chosenAnchor = opt.anchor;
          chosenBox = box;
          break;
        }
      }

      // 第 2 階段：僅高優先（選取／提及／重要地標）允許短距離引線外推；其餘放不下即隱名
      if (!chosenBox && (c.priority === 1 || (Boolean(c.mentioned || c.priority <= 4) && leaderCount < 5))) {
        const angles = c.priority === 1
          ? Array.from({ length: 24 }, (_, k) => k * 15)
          : [0, 30, -30, 60, -60, 180, 150, -150, 120, -120, 90, -90];
        const radii = c.priority === 1
          ? [symR + 14, symR + 22, symR + 30, symR + 40, symR + 50]
          : [symR + 14, symR + 22, symR + 30];

        outer: for (const rDist of radii) {
          for (const deg of angles) {
            const rad = (deg * Math.PI) / 180;
            const cosA = Math.cos(rad);
            const sinA = Math.sin(rad);
            const anchor: 'start' | 'middle' | 'end' =
              cosA > 0.35 ? 'start' : cosA < -0.35 ? 'end' : 'middle';
            const dx = cosA * rDist;
            const dy = sinA * rDist + Math.round(fs * 0.32);
            const box = makeTextBox(cx, cy, dx, dy, anchor, w, h, fs, false, false);
            if (!fitsAll(box, 4)) continue;

            const needsLeader = edgeDistToBox(cx, cy, box) > symR + maxEdgeGap;
            const seg = clipLeaderEnd(cx, cy, box, symR);
            if (needsLeader && !seg) continue;
            if (seg && placedLeadersCss.some((prev) => segmentsCross(seg, prev))) continue;

            chosenDx = dx;
            chosenDy = dy;
            chosenAnchor = anchor;
            chosenBox = box;
            leaderSegCss = seg;
            break outer;
          }
        }
      }
    }

    if (!chosenBox) continue;

    blocked.push(chosenBox);
    placedBoxesCss.push(chosenBox);
    placedIds.push(c.id);
    if (c.attachedSymbol && attachedBox) {
      blocked.push(attachedBox);
      placedBoxesCss.push(attachedBox);
      attachedSymbols.push(c.attachedSymbol.el);
    }

    const invZoom = 1 / Math.max(0.05, scaleSvgToCss);

    if (leaderSegCss) {
      placedLeadersCss.push(leaderSegCss);
      leaderCount++;
      leaderLayer.append(
        svgEl('line', {
          x1: (leaderSegCss.x1 * invZoom).toFixed(2),
          y1: (leaderSegCss.y1 * invZoom).toFixed(2),
          x2: (leaderSegCss.x2 * invZoom).toFixed(2),
          y2: (leaderSegCss.y2 * invZoom).toFixed(2),
          class: `jld-leader-line${c.mentioned ? ' jld-leader-line--mention' : ''}`,
          'vector-effect': 'non-scaling-stroke',
        }),
      );
    }

    const anchorG = svgEl('g', {
      'data-lbl-id': c.id,
      'data-anchor-x': c.x.toFixed(2),
      'data-anchor-y': c.y.toFixed(2),
      'data-symbol-r': c.centerAnchor ? '0' : String(symR),
      'data-has-leader': leaderSegCss ? '1' : '0',
      'data-anchor-kind': c.centerAnchor ? 'area' : 'point',
      'data-land-water-role': isWaterRole ? 'water' : 'land',
      transform: `translate(${c.x.toFixed(2)}, ${c.y.toFixed(2)})`,
      opacity: (c.opacity ?? 1).toFixed(2),
    });
    const scaled = svgEl('g', {
      class: 'jld-marker-group',
      style: 'transform: scale(var(--jld-inv-zoom, 1)); transform-origin: 0 0; transform-box: view-box;',
    });

    // 10.1 無框溫和亮起：以文字下方淡淡琥珀底線標示提及，不加外框、也不改自然地物 <text> class/字級/描邊
    if (c.mentioned && !c.subBadge && !c.vertical) {
      const tw = Math.max(20, w - 10);
      const lx1 = chosenAnchor === 'middle' ? chosenDx - tw / 2 : chosenAnchor === 'end' ? chosenDx - tw : chosenDx;
      const lx2 = lx1 + tw;
      const ly = chosenDy + 3.8;
      scaled.append(
        svgEl('line', {
          x1: lx1.toFixed(1),
          y1: ly.toFixed(1),
          x2: lx2.toFixed(1),
          y2: ly.toFixed(1),
          class: `jld-mention-underline${c.variant === 'city' || c.variant === 'selected' ? ' jld-mention-underline--city' : ''}`,
        }),
      );
    }

    const isMentionedCity = c.mentioned && c.variant === 'city';
    const isMentionedRegion = c.mentioned && c.variant === 'region';
    const txtClass = `jld-map-label jld-map-label--${c.variant}${c.vertical ? ' jld-map-label--vertical' : ''}${isMentionedCity ? ' jld-label-city-mentioned' : ''}${isMentionedRegion ? ' jld-mention-label--region' : ''}`;

    const txt = svgEl(
      'text',
      {
        x: chosenDx.toFixed(1),
        y: chosenDy.toFixed(1),
        'text-anchor': chosenAnchor,
        ...(c.vertical ? { 'dominant-baseline': 'central' } : {}),
        class: txtClass,
      },
      c.text,
    );
    scaled.append(txt);

    if (c.subBadge) {
      const pillW = 54;
      const pillH = 20;
      const px = chosenAnchor === 'middle' ? chosenDx - pillW / 2 : chosenAnchor === 'end' ? chosenDx - pillW : chosenDx;
      const py = chosenDy + 6;
      scaled.append(
        svgEl('rect', {
          x: px.toFixed(1),
          y: py.toFixed(1),
          width: pillW,
          height: pillH,
          rx: 10,
          class: 'jld-lot-pill-bg',
        }),
        svgEl(
          'text',
          {
            x: (px + pillW / 2).toFixed(1),
            y: (py + 14).toFixed(1),
            'text-anchor': 'middle',
            class: 'jld-lot-pill-txt',
          },
          c.subBadge,
        ),
      );
    }

    anchorG.append(scaled);
    textLayer.append(anchorG);
  }

  root.append(leaderLayer, textLayer);
  return { el: root, attachedSymbols, placedBoxesCss, placedIds };
}
