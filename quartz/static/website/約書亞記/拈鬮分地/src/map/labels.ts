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
  compactBadge?: number;
  x: number;
  y: number;
  priority: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  variant: LabelVariant;
  centerAnchor?: boolean;
  vertical?: boolean;
  mentioned?: boolean;
  opacity?: number;
  symbolRadiusCss?: number;
  staysInPlace?: boolean;
  allowLeader?: boolean;
  allowOnWater?: boolean;
  allowCrossBank?: boolean;
  mustPlace?: boolean;
  altAnchorsSvg?: ReadonlyArray<readonly [number, number]>;
  containsCenterSvg?: (svgX: number, svgY: number) => boolean;
  requiredPlaceIds?: string[];
  allowCalloutBoxSvg?: (minX: number, minY: number, maxX: number, maxY: number, midX: number, midY: number) => boolean;
  preferredCalloutAnglesDeg?: readonly number[];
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

export type BankZone = 'west' | 'east' | 'water' | 'outside';

export interface Seg2D {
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
  placedLeadersCss: Seg2D[];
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
            : isMobile ? 14 : 13;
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
  const h = hasSubBadge ? fontSize + 26 : fontSize + 8;
  return { w: Math.max(w, hasSubBadge ? 47 : 24), h, fs: fontSize };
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
  const m = Math.max(8, margin);
  return (
    box.left >= frame.minX + m &&
    box.right <= frame.maxX - m &&
    box.top >= frame.minY + m &&
    box.bottom <= frame.maxY - m
  );
}

export function segmentIntersectsBox(seg: Seg2D, box: ScreenBox, pad = 2): boolean {
  const minX = box.left - pad;
  const maxX = box.right + pad;
  const minY = box.top - pad;
  const maxY = box.bottom + pad;
  const dx = seg.x2 - seg.x1;
  const dy = seg.y2 - seg.y1;
  let t0 = 0;
  let t1 = 1;
  for (const [p, q] of [
    [-dx, seg.x1 - minX],
    [dx, maxX - seg.x1],
    [-dy, seg.y1 - minY],
    [dy, maxY - seg.y1],
  ] as const) {
    if (Math.abs(p) < 1e-9) {
      if (q < 0) return false;
    } else {
      const r = q / p;
      if (p < 0) {
        if (r > t1) return false;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return false;
        if (r < t1) t1 = r;
      }
    }
  }
  return t0 <= t1;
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
  fontScale = 1,
): ScreenBox {
  const ax = cx + dx;
  const ay = cy + dy;
  const wf = w * fontScale;
  const hf = h * fontScale;
  const fsf = fs * fontScale;
  const rawLeft = anchor === 'middle' ? ax - wf / 2 : anchor === 'end' ? ax - wf : ax;
  const rawRight = rawLeft + wf;
  if (vertical) {
    return { left: rawLeft - 3, top: ay - hf / 2 - 3, right: rawRight + 3, bottom: ay + hf / 2 + 3 };
  }
  if (hasSubBadge) {
    // 標籤的外框含主文字描邊及下方鬮次膠囊（與主字留出垂直間距避免交疊）。
    const padX = 2.0 * fontScale;
    const badgeLeft = anchor === 'middle' ? ax - 28 * fontScale : anchor === 'end' ? ax - 56 * fontScale : ax - 2 * fontScale;
    const badgeRight = badgeLeft + 56 * fontScale;
    return {
      left: Math.min(rawLeft - padX, badgeLeft),
      top: ay - 20.5 * fontScale,
      right: Math.max(rawRight + padX, badgeRight),
      bottom: ay + 30.5 * fontScale,
    };
  }
  // SVG alphabetic baseline 實際字高＋描邊 halo（對齊 Chromium CJK font box 中心）
  const padX = 2.5 * fontScale;
  return { left: rawLeft - padX, top: ay - (fsf * 1.08 + 2.5 * fontScale), right: rawRight + padX, bottom: ay + (fsf * 0.22 + 2.5 * fontScale) };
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
  classifyBankSvg?: (svgX: number, svgY: number) => BankZone,
): LabelLayoutResult {
  const root = svgEl('g', { class: 'jld-labels-root' });
  const leaderLayer = svgEl('g', { class: 'jld-leaders-layer', 'aria-hidden': 'true' });
  const textLayer = svgEl('g', { class: 'jld-labels-layer', 'aria-hidden': 'true' });
  const attachedSymbols: SVGGElement[] = [];
  const MAX_LEADERS = 3;
  const maxLeaderLen = isMobile ? 24 : 32;

  const sorted = [...candidates].sort((a, b) => {
    if (a.priority !== b.priority) return a.priority - b.priority;
    if (a.variant !== b.variant) {
      if (a.variant === 'selected') return -1;
      if (b.variant === 'selected') return 1;
      if (a.variant === 'tribe') return -1;
      if (b.variant === 'tribe') return 1;
    }
    if (preferredIds?.size) {
      const ap = preferredIds.has(a.id) ? 0 : 1;
      const bp = preferredIds.has(b.id) ? 0 : 1;
      if (ap !== bp) return ap - bp;
    }
    return 0;
  });
  const blocked: ScreenBox[] = [...uiOverlayBoxesCss, ...occupiedBoxesCss];
  const symbolBoxes: ScreenBox[] = [...occupiedBoxesCss];
  const placedBoxesCss: ScreenBox[] = [];
  const placedRegionBoxesCss: ScreenBox[] = [];
  const placedIds: string[] = [];
  const placedNonTribeTexts = new Set<string>();
  const placedLeadersCss: Seg2D[] = [];
  let leaderCount = 0;

  for (const c of sorted) {
    if (c.variant !== 'tribe' && c.variant !== 'alt' && placedNonTribeTexts.has(c.text)) {
      continue;
    }
    const cx = c.x * scaleSvgToCss;
    const cy = c.y * scaleSvgToCss;

    // 附屬地形小標（如未提及山峰三角形）需先檢查不撞到已佔用與 UI 浮層
    let attachedBox: ScreenBox | null = null;
    if (c.attachedSymbol) {
      const r = c.attachedSymbol.rCss;
      attachedBox = { left: cx - r, top: cy - r, right: cx + r, bottom: cy + r };
      if (
        !insideFrame(attachedBox, frameBoundsCss, 14) ||
        blocked.some((b) => boxesOverlap(attachedBox!, b, 3)) ||
        placedRegionBoxesCss.some((rb) => boxesOverlap(attachedBox!, rb, (isMobile ? 14 : 13) + 1))
      ) {
        continue;
      }
    }

    const { w, h, fs } = estimateSize(c.text, c.variant, Boolean(c.subBadge), c.vertical, isMobile);
    const symR = c.symbolRadiusCss ?? 9;
    const closeGap = isMobile ? 4.5 : 5.5;
    const maxEdgeGap = isMobile ? 7.5 : 9.5;
    const isWaterRole = c.allowOnWater === true;
    const inlineBadge = c.compactBadge !== undefined;
    const anchorBank = classifyBankSvg ? classifyBankSvg(c.x, c.y) : null;
    const oppositeBank = anchorBank === 'west' ? 'east' : anchorBank === 'east' ? 'west' : null;

    let chosenDx = 0;
    let chosenDy = 0;
    let anchorSvgX = c.x;
    let anchorSvgY = c.y;
    let chosenAnchor: 'start' | 'middle' | 'end' = c.centerAnchor ? 'middle' : 'start';
    let chosenBox: ScreenBox | null = null;
    let chosenFontScale = 1;
    let chosenVertical = c.vertical;
    let chosenBadgeBelow = false;
    let chosenTwoByTwo = false;
    let leaderSegCss: Seg2D | null = null;

    const fitsAll = (
      box: ScreenBox,
      extraPad = 4,
      frameMargin = 14,
      isLeaderCallout = false,
      locationBox = box,
    ) => {
      if (!insideFrame(box, frameBoundsCss, frameMargin)) return false;
      if (uiOverlayBoxesCss.some((u) => boxesOverlap(box, u, Math.min(6, extraPad + 2)))) return false;
      const maxInset = c.mustPlace && c.priority === 0 ? 7.5 : 5;
      const insetX = Math.min(maxInset, (box.right - box.left) * 0.13);
      const geoBox: ScreenBox =
        !c.subBadge && !c.vertical && box.right - box.left > 16
          ? { left: box.left + insetX, right: box.right - insetX, top: box.top + 1.5, bottom: box.bottom - 1.5 }
          : box;
      const geoLocBox: ScreenBox = locationBox === box ? geoBox : locationBox;
      if (!isWaterRole && waterPolysSvg.length > 0 && (boxIntersectsWater(geoLocBox, scaleSvgToCss, waterPolysSvg) || boxIntersectsWater(geoBox, scaleSvgToCss, waterPolysSvg))) {
        return false;
      }
      const invScale = 1 / Math.max(0.05, scaleSvgToCss);
      const minSvgX = locationBox.left * invScale;
      const minSvgY = locationBox.top * invScale;
      const maxSvgX = locationBox.right * invScale;
      const maxSvgY = locationBox.bottom * invScale;
      const midSvgX = (minSvgX + maxSvgX) * 0.5;
      const midSvgY = (minSvgY + maxSvgY) * 0.5;
      if (classifyBankSvg && !isWaterRole && !c.allowCrossBank && oppositeBank) {
        const bMinX = geoBox.left * invScale;
        const bMaxX = geoBox.right * invScale;
        const bMinY = geoBox.top * invScale;
        const bMaxY = geoBox.bottom * invScale;
        const bMidX = (bMinX + bMaxX) * 0.5;
        const bMidY = (bMinY + bMaxY) * 0.5;
        for (const sx of [bMinX, bMidX, bMaxX]) {
          for (const sy of [bMinY, bMidY, bMaxY]) {
            const z = classifyBankSvg(sx, sy);
            if (z === 'water' || z === oppositeBank) return false;
          }
        }
      }
      if (placedLeadersCss.some((seg) => segmentIntersectsBox(seg, box, 2))) return false;
      if (!isLeaderCallout && c.containsCenterSvg && locationBox !== box &&
          !c.containsCenterSvg((box.left + box.right) * invScale * 0.5, (box.top + box.bottom) * invScale * 0.5)) return false;
      if (isLeaderCallout) {
        if (c.allowCalloutBoxSvg && !c.allowCalloutBoxSvg(minSvgX, minSvgY, maxSvgX, maxSvgY, midSvgX, midSvgY)) {
          return false;
        }
      } else if (c.containsCenterSvg && (!c.containsCenterSvg(midSvgX, midSvgY) || (c.allowCalloutBoxSvg && !c.allowCalloutBoxSvg(minSvgX,minSvgY,maxSvgX,maxSvgY,midSvgX,midSvgY)))) {
        return false;
      }
      for (const b of blocked) {
        const isOwnSym =
          !c.centerAnchor &&
          Math.abs((b.left + b.right) * 0.5 - cx) < 2 &&
          Math.abs((b.top + b.bottom) * 0.5 - cy) < 2;
        if (boxesOverlap(box, b, isOwnSym ? 0.5 : extraPad)) return false;
      }
      if (c.variant === 'region' || c.variant === 'unconq') {
        const minSymClearance = Math.ceil(fs);
        if (symbolBoxes.some((b) => boxesOverlap(box, b, minSymClearance))) return false;
      }
      return true;
    };

    const isLeaderValid = (seg: Seg2D, ownX: number, ownY: number): boolean => {
      if (Math.hypot(seg.x2 - seg.x1, seg.y2 - seg.y1) > maxLeaderLen) return false;
      if (placedLeadersCss.some((prev) => segmentsCross(seg, prev))) return false;
      if (placedBoxesCss.some((b) => segmentIntersectsBox(seg, b, 2))) return false;
      for (const b of blocked) {
        const isOwnSym =
          !c.centerAnchor &&
          Math.abs((b.left + b.right) * 0.5 - ownX) < 2 &&
          Math.abs((b.top + b.bottom) * 0.5 - ownY) < 2;
        if (!isOwnSym && segmentIntersectsBox(seg, b, 2)) return false;
      }
      if (classifyBankSvg && !isWaterRole) {
        const invScale = 1 / Math.max(0.05, scaleSvgToCss);
        for (const t of [0.2, 0.4, 0.6, 0.8, 1]) {
          const sx = (seg.x1 + (seg.x2 - seg.x1) * t) * invScale;
          const sy = (seg.y1 + (seg.y2 - seg.y1) * t) * invScale;
          const z = classifyBankSvg(sx, sy);
          if (z === 'water' || (!c.allowCrossBank && oppositeBank && z === oppositeBank)) return false;
        }
      }
      return true;
    };

    if (c.centerAnchor) {
      const baseShifts: Array<[number, number]> = c.staysInPlace
        ? c.vertical
          ? [[0, 0], [0, -18], [0, 18], [16, 0], [-16, 0], [0, -34], [0, 34], [18, -20], [18, 20], [-18, -20], [-18, 20], [28, 0], [-28, 0], [0, -48], [0, 48]]
          : [[0, 4], [18, 4], [28, 4], [38, 4], [-18, 4], [-28, 4], [-38, 4], [0, -14], [0, 18], [22, -12], [22, 14], [-22, -12], [-22, 14]]
        : c.vertical
          ? [[0, 0], [0, 24], [0, -24], [18, 0], [-18, 0], [0, 44], [0, -44], [28, 0], [-28, 0]]
          : c.containsCenterSvg
            ? [
                [0, 4], [0, -8], [0, 12], [-10, 4], [10, 4],
                [-14, -8], [14, -8], [-14, 14], [14, 14],
                [-20, 4], [20, 4], [0, -18], [0, 22],
              ]
            : [
                [0, 4], [16, 4], [-16, 4], [0, -14], [0, 18], [26, 4], [-26, 4],
                [18, -14], [-18, -14], [18, 18], [-18, 18],
                [36, 4], [-36, 4], [36, -16], [-36, -16], [36, 18], [-36, 18],
                [46, 4], [-46, 4], [0, -32], [0, 34],
                ...(c.variant === 'region' || c.variant === 'unconq'
                  ? [
                      [-28, 28] as [number, number],
                      [28, 28] as [number, number],
                      [-28, -28] as [number, number],
                      [28, -28] as [number, number],
                      [0, -40] as [number, number],
                      [0, 42] as [number, number],
                      [44, -20] as [number, number],
                      [44, 20] as [number, number],
                      [-44, -20] as [number, number],
                      [-44, 20] as [number, number],
                      [54, 4] as [number, number],
                      [-54, 4] as [number, number],
                    ]
                  : []),
              ];

      const anchorPointsSvg: Array<readonly [number, number]> = [
        [c.x, c.y],
        ...(c.altAnchorsSvg ?? []),
      ];
      const anchorPointsCss: Array<[number, number]> = [
        [cx, cy],
        ...((c.altAnchorsSvg ?? []).map(([axSvg, aySvg]): [number, number] => [axSvg * scaleSvgToCss, aySvg * scaleSvgToCss])),
      ];
      // GOAL §5：字級守最小值，絕不靠縮小文字塞進窄區；邊界至少留 8px 絕不裁切
      const padMarginTiers: Array<[number, number]> = c.mustPlace
        ? [[3, 14], [1.5, 10], [0.5, 8]]
        : [[3, 14]];

      // 第 1 階段：原字級直接放入自己地業範圍內（不用引線）
      const badgeHalfSpan = 1.5;
      outerDirectSearch: for (const [extraPad, frameMargin] of padMarginTiers) {
        for (let aIdx = 0; aIdx < anchorPointsCss.length; aIdx++) {
          const [axCss, ayCss] = anchorPointsCss[aIdx];
          const [axSvg, aySvg] = anchorPointsSvg[aIdx];
          for (const [sdx, sdy] of baseShifts) {
            const dx = axCss - cx + sdx;
            const dy = ayCss - cy + sdy;
            const box = makeTextBox(cx, cy, dx, dy, 'middle', w, h, fs, c.vertical, Boolean(c.subBadge) && !inlineBadge, 1);
            const textBox = c.subBadge ? makeTextBox(cx, cy, dx, dy, 'middle', w, h, fs, c.vertical, false, 1) : box;
            if (inlineBadge) {
              box.left -= badgeHalfSpan;
              box.right += badgeHalfSpan;
            }
            const maxEdgeDist = c.variant === 'region' || c.variant === 'unconq' ? 54 : 38;
            if (!fitsAll(box, extraPad, frameMargin, false, textBox) || edgeDistToBox(axCss, ayCss, textBox) > maxEdgeDist) continue;
            anchorSvgX = axSvg;
            anchorSvgY = aySvg;
            chosenDx = sdx;
            chosenDy = sdy;
            chosenAnchor = 'middle';
            chosenBox = box;
            chosenFontScale = 1;
            leaderSegCss = null;
            break outerDirectSearch;
          }
        }
      }

      // 第 2 階段：僅在同岸陸地且未超上限時，允許短引線外推（手機 <= 24px、桌機 <= 32px，最多 3 條）
      if (!chosenBox && c.allowLeader && leaderCount < MAX_LEADERS) {
        const lSymR = c.containsCenterSvg ? 2 : (c.symbolRadiusCss ?? 8);
        const defaultAngles = [-90, 180, -150, 150, -60, -120, 0, 60, 120, 90, -30, 30, -15, 15, -45, 45, -75, 75, -105, 105, -135, 135, -165, 165];
        const angles = c.preferredCalloutAnglesDeg ?? defaultAngles;
        const radii = c.subBadge
          ? (isMobile ? [24, 30, 36, 44, 52] : [28, 38, 48, 56])
          : (isMobile ? [16, 20, 24] : [20, 26, 30]);
        const calloutAnchorIndices: number[] = [];
        if (anchorPointsCss.length <= 12) {
          for (let i = 0; i < anchorPointsCss.length; i++) calloutAnchorIndices.push(i);
        } else {
          const step = Math.max(1, Math.floor(anchorPointsCss.length / 10));
          for (let i = 0; i < anchorPointsCss.length; i += step) calloutAnchorIndices.push(i);
        }
        const calloutTiers: Array<[number, number]> = c.mustPlace ? [[2, 10], [1, 8]] : [[2.5, 12]];

        outerCalloutSearch: for (const [extraPad, frameMargin] of calloutTiers) {
          for (const rDist of radii) {
            for (const aIdx of calloutAnchorIndices) {
              const [axCss, ayCss] = anchorPointsCss[aIdx];
              const [axSvg, aySvg] = anchorPointsSvg[aIdx];
              const baseDx = axCss - cx;
              const baseDy = ayCss - cy;
              for (const deg of angles) {
                const rad = (deg * Math.PI) / 180;
                const cosA = Math.cos(rad);
                const sinA = Math.sin(rad);
                const baseAnchor: 'start' | 'middle' | 'end' =
                  cosA > 0.35 ? 'start' : cosA < -0.35 ? 'end' : 'middle';
                const anchorChoices: Array<'start' | 'middle' | 'end'> =
                  baseAnchor === 'middle' ? ['middle'] : [baseAnchor, 'middle'];
                for (const anchor of anchorChoices) {
                  const sdx = cosA * rDist;
                  const sdy = sinA * rDist + 4.5;
                  const box = makeTextBox(cx, cy, baseDx + sdx, baseDy + sdy, anchor, w, h, fs, c.vertical, Boolean(c.subBadge) && !inlineBadge, 1);
                  if (inlineBadge) {
                    box.left -= badgeHalfSpan;
                    box.right += badgeHalfSpan;
                  }
                  const textBox = c.subBadge ? makeTextBox(cx, cy, baseDx + sdx, baseDy + sdy, anchor, w, h, fs, c.vertical, false, 1) : box;
                  if (!fitsAll(box, extraPad, frameMargin, true, textBox)) continue;
                  const seg = clipLeaderEnd(axCss, ayCss, box, lSymR);
                  if (!seg || !isLeaderValid(seg, axCss, ayCss)) continue;
                  anchorSvgX = axSvg;
                  anchorSvgY = aySvg;
                  chosenDx = sdx;
                  chosenDy = sdy;
                  chosenAnchor = anchor;
                  chosenBox = box;
                  chosenFontScale = 1;
                  leaderSegCss = seg;
                  break outerCalloutSearch;
                }
              }
            }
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

      const tuckX = Math.round(symR * 0.45);
      const offsets: Array<{ dx: number; dy: number; anchor: 'start' | 'middle' | 'end' }> = [
        { dx: symR + closeGap, dy: baselineCenter, anchor: 'start' },
        { dx: -(symR + closeGap), dy: baselineCenter, anchor: 'end' },
        { dx: 0, dy: -(symR + closeGap + topGapDy), anchor: 'middle' },
        { dx: 0, dy: symR + closeGap + bottomGapDy, anchor: 'middle' },
        { dx: dxDiag, dy: -(yEdgeDiag + topGapDy), anchor: 'start' },
        { dx: dxDiag, dy: yEdgeDiag + bottomGapDy, anchor: 'start' },
        { dx: -dxDiag, dy: -(yEdgeDiag + topGapDy), anchor: 'end' },
        { dx: -dxDiag, dy: yEdgeDiag + bottomGapDy, anchor: 'end' },
        // 窄陸帶內縮備援（如加利利基低斯介於地中海與約但河之間，保持緊貼記號不跨水跨岸）
        { dx: 3, dy: symR + closeGap + bottomGapDy, anchor: 'end' },
        { dx: 0, dy: symR + closeGap + bottomGapDy, anchor: 'end' },
        { dx: 3, dy: -(symR + closeGap + topGapDy), anchor: 'end' },
        { dx: 0, dy: -(symR + closeGap + topGapDy), anchor: 'end' },
        { dx: -3, dy: symR + closeGap + bottomGapDy, anchor: 'start' },
        { dx: 0, dy: symR + closeGap + bottomGapDy, anchor: 'start' },
        { dx: 0, dy: -(symR + closeGap + topGapDy), anchor: 'start' },
        { dx: tuckX, dy: -(symR + closeGap + topGapDy), anchor: 'end' },
        { dx: tuckX, dy: symR + closeGap + bottomGapDy, anchor: 'end' },
        { dx: -tuckX, dy: -(symR + closeGap + topGapDy), anchor: 'start' },
        { dx: -tuckX, dy: symR + closeGap + bottomGapDy, anchor: 'start' },
      ];
      const directTiers: Array<[number, number]> = c.mustPlace || c.priority === 0 ? [[4, 14], [2, 10]] : [[4, 14]];
      outerPointDirect: for (const [extraPad, frameMargin] of directTiers) {
        for (const opt of offsets) {
          const box = makeTextBox(cx, cy, opt.dx, opt.dy, opt.anchor, w, h, fs, false, false);
          if (fitsAll(box, extraPad, frameMargin)) {
            chosenDx = opt.dx;
            chosenDy = opt.dy;
            chosenAnchor = opt.anchor;
            chosenBox = box;
            break outerPointDirect;
          }
        }
      }

      // 第 2 階段：僅高優先且畫面引線未滿 3 條時，允許短距離引線外推（手機 <= 24px、桌機 <= 32px）；絕不跨河、絕不交錯
      if (!chosenBox && leaderCount < MAX_LEADERS && (c.requiredPlaceIds || c.priority <= 1 || Boolean(c.mentioned || c.priority <= 4))) {
        const angles = c.priority <= 1
          ? Array.from({ length: 24 }, (_, k) => k * 15)
          : [0, 30, -30, 60, -60, 180, 150, -150, 120, -120, 90, -90];
        const radii = isMobile
          ? [symR + 10, symR + 16, symR + 21]
          : [symR + 12, symR + 18, symR + 24, symR + 30];

        outer: for (const rDist of radii) {
          for (const deg of angles) {
            const rad = (deg * Math.PI) / 180;
            const cosA = Math.cos(rad);
            const sinA = Math.sin(rad);
            const baseAnchor: 'start' | 'middle' | 'end' =
              cosA > 0.35 ? 'start' : cosA < -0.35 ? 'end' : 'middle';
            const anchorChoices: Array<'start' | 'middle' | 'end'> =
              baseAnchor === 'middle' ? ['middle', 'end', 'start'] : [baseAnchor, 'middle'];
            for (const anchor of anchorChoices) {
              const dx = cosA * rDist;
              const dy = sinA * rDist + Math.round(fs * 0.32);
              const box = makeTextBox(cx, cy, dx, dy, anchor, w, h, fs, false, false);
              if (!fitsAll(box, c.mustPlace || c.priority === 0 ? 2 : 4, 8)) continue;

              const rawLeft = anchor === 'middle' ? cx + dx - w / 2 : anchor === 'end' ? cx + dx - w : cx + dx;
              const rawBox: ScreenBox = {
                left: rawLeft + 2.5,
                top: cy + dy - fs * 0.96,
                right: rawLeft + w - 2.5,
                bottom: cy + dy + fs * 0.18,
              };
              const needsLeader = edgeDistToBox(cx, cy, rawBox) > symR + maxEdgeGap - 1.5;
              const seg = clipLeaderEnd(cx, cy, box, symR);
              if (needsLeader && !seg) continue;
              if (seg && !isLeaderValid(seg, cx, cy)) continue;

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
    }

    if (!chosenBox && inlineBadge && c.variant === 'tribe') {
      // 絕不使用直排硬塞：僅嘗試緊湊兩行橫排
      const anchors = [[c.x, c.y], ...(c.altAnchorsSvg ?? [])];
      const shifts: Array<[number, number]> = [
        [0, 0], [0, 4], [0, -4], [0, 9], [0, -9], [8, 0], [-8, 0],
        [0, 14], [0, -14], [14, 0], [-14, 0],
      ];
      compactHorizLot: for (const extraPad of [1.5, 0.5]) {
        for (const [xSvg, ySvg] of anchors) {
          for (const [dx, dy] of shifts) {
            const x = xSvg * scaleSvgToCss + dx;
            const y = ySvg * scaleSvgToCss + dy;
            if (c.text.length === 4 || c.text.length === 3 || c.text.length === 2) {
              const twoBox = c.text.length === 4
                ? { left: x - 19, top: y - 31, right: x + 19, bottom: y + 35 }
                : c.text.length === 3
                  ? { left: x - 19, top: y - 18, right: x + 20, bottom: y + 16 }
                  : { left: x - 18.5, top: y - 20.5, right: x + 18.5, bottom: y + 22.5 };
              const twoLoc = c.text.length === 4
                ? { left: x - 16, top: y - 28, right: x + 16, bottom: y + 32 }
                : c.text.length === 3
                  ? { left: x - 16, top: y - 15.5, right: x + 17, bottom: y + 13.5 }
                  : { left: x - 15.5, top: y - 17.5, right: x + 15.5, bottom: y + 19.5 };
              if (fitsAll(twoBox, extraPad, 8, false, twoLoc)) {
                anchorSvgX = xSvg;
                anchorSvgY = ySvg;
                chosenAnchor = 'middle';
                chosenDx = dx;
                chosenDy = dy;
                chosenVertical = false;
                chosenBadgeBelow = c.text.length !== 3;
                chosenTwoByTwo = true;
                chosenBox = twoBox;
                break compactHorizLot;
              }
            }
          }
        }
      }
    }
    if (!chosenBox) continue;

    blocked.push(chosenBox);
    placedBoxesCss.push(chosenBox);
    if (c.variant === 'region' || c.variant === 'unconq') {
      placedRegionBoxesCss.push(chosenBox);
    }
    placedIds.push(c.id);
    if (c.variant !== 'tribe' && c.variant !== 'alt') {
      placedNonTribeTexts.add(c.text);
    }
    if (c.attachedSymbol && attachedBox) {
      blocked.push(attachedBox);
      symbolBoxes.push(attachedBox);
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
          'data-lbl-id': c.id,
          'vector-effect': 'non-scaling-stroke',
        }),
      );
      if (c.centerAnchor) {
        leaderLayer.append(
          svgEl('circle', {
            cx: (leaderSegCss.x1 * invZoom).toFixed(2),
            cy: (leaderSegCss.y1 * invZoom).toFixed(2),
            r: (2.2 * invZoom).toFixed(2),
            class: 'jld-leader-origin',
          }),
        );
      }
    }

    const anchorG = svgEl('g', {
      'data-scripture-places': c.requiredPlaceIds?.join(' '),
      'data-lbl-id': c.id,
      'data-anchor-x': anchorSvgX.toFixed(2),
      'data-anchor-y': anchorSvgY.toFixed(2),
      'data-symbol-r': c.centerAnchor ? '0' : String(symR),
      'data-has-leader': leaderSegCss ? '1' : '0',
      'data-anchor-kind': c.centerAnchor ? 'area' : 'point',
      'data-land-water-role': isWaterRole ? 'water' : 'land',
      transform: `translate(${anchorSvgX.toFixed(2)}, ${anchorSvgY.toFixed(2)})`,
      opacity: (c.opacity ?? 1).toFixed(2),
    });
    const scaled = svgEl('g', {
      class: 'jld-marker-group',
      style: 'transform: scale(var(--jld-inv-zoom, 1)); transform-origin: 0 0; transform-box: view-box;',
    });
    const textHost = chosenFontScale < 0.99
      ? svgEl('g', { transform: `translate(${chosenDx.toFixed(1)}, ${chosenDy.toFixed(1)}) scale(${chosenFontScale.toFixed(3)})` })
      : scaled;
    const renderDx = chosenFontScale < 0.99 ? 0 : chosenDx;
    const renderDy = chosenFontScale < 0.99 ? 0 : chosenDy;

    // 10.1 無框溫和亮起：以文字下方淡淡琥珀底線標示提及，不加外框、也不改自然地物 <text> class/字級/描邊
    if (c.mentioned && !c.subBadge && !c.vertical) {
      const tw = Math.max(20, w - 10);
      const lx1 = chosenAnchor === 'middle' ? renderDx - tw / 2 : chosenAnchor === 'end' ? renderDx - tw : renderDx;
      const lx2 = lx1 + tw;
      const ly = renderDy + 3.8;
      textHost.append(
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
    const txtClass = `jld-map-label jld-map-label--${c.variant}${chosenVertical ? ' jld-map-label--vertical' : ''}${isMentionedCity ? ' jld-label-city-mentioned' : ''}${isMentionedRegion ? ' jld-mention-label--region' : ''}`;

    const txtOffsetX = chosenTwoByTwo
      ? renderDx
      : inlineBadge && !chosenVertical && chosenAnchor === 'middle'
        ? renderDx - 9.5
        : chosenVertical && inlineBadge && !chosenBadgeBelow
          ? renderDx - 9
          : renderDx;
    const txtOffsetY = chosenVertical && chosenBadgeBelow
      ? renderDy - 10.5
      : chosenTwoByTwo
        ? (c.text.length === 3 ? renderDy - 3.5 : c.text.length === 2 ? renderDy - 4 : renderDy - 13.5)
        : renderDy;
    const row2X = c.text.length === 3 ? renderDx - 9 : txtOffsetX;
    const txt = chosenTwoByTwo && c.text.length > 2
      ? svgEl(
          'text',
          {
            x: txtOffsetX.toFixed(1),
            y: txtOffsetY.toFixed(1),
            'text-anchor': 'middle',
            class: txtClass,
          },
          svgEl('tspan', { x: txtOffsetX.toFixed(1), dy: '0' }, c.text.slice(0, 2)),
          svgEl('tspan', { x: row2X.toFixed(1), dy: c.text.length === 3 ? '15.5' : '17.5' }, c.text.slice(2)),
        )
      : svgEl(
          'text',
          {
            x: txtOffsetX.toFixed(1),
            y: txtOffsetY.toFixed(1),
            'text-anchor': chosenTwoByTwo ? 'middle' : chosenAnchor,
            ...(chosenVertical ? { 'dominant-baseline': 'central' } : {}),
            class: txtClass,
          },
          c.text,
        );
    textHost.append(txt);

    if (inlineBadge) {
      const textVisualW = c.text.length * fs;
      const badgeX = chosenTwoByTwo
        ? (c.text.length === 3 ? renderDx + 10.5 : renderDx)
        : chosenBadgeBelow
          ? renderDx
          : chosenVertical
            ? renderDx + 9
            : chosenAnchor === 'middle'
              ? renderDx + textVisualW / 2 - 0.5
              : chosenAnchor === 'start'
                ? renderDx + textVisualW + 10
                : renderDx - 9;
      const badgeY = chosenTwoByTwo
        ? (c.text.length === 3 ? renderDy + 6.5 : c.text.length === 2 ? renderDy + 11.5 : renderDy + 24.5)
        : chosenVertical && chosenBadgeBelow
          ? renderDy + c.text.length * 8.2 + 2.5
          : chosenVertical
            ? renderDy
            : renderDy - 5.5;
      const pillRadius = chosenTwoByTwo
        ? (c.text.length <= 3 ? 8.5 : 9.5)
        : !chosenVertical && !chosenBadgeBelow
          ? 8.5
          : 9.5;
      textHost.append(
        svgEl('circle', { cx: badgeX.toFixed(1), cy: badgeY.toFixed(1), r: pillRadius, class: 'jld-lot-pill-bg', 'data-map-kind': 'lot' }),
        svgEl('text', { x: badgeX.toFixed(1), y: (badgeY + 5).toFixed(1), 'text-anchor': 'middle', class: 'jld-lot-pill-txt', 'aria-label': c.subBadge }, String(c.compactBadge)),
      );
    } else if (c.subBadge) {
      const pillW = 54;
      const pillH = 20;
      const px = chosenAnchor === 'middle' ? renderDx - pillW / 2 : chosenAnchor === 'end' ? renderDx - pillW : renderDx;
      const py = renderDy + 8;
      textHost.append(
        svgEl('rect', {
          x: px.toFixed(1),
          y: py.toFixed(1),
          width: pillW,
          height: pillH,
          rx: 10,
          class: 'jld-lot-pill-bg',
          'data-map-kind': 'lot',
        }),
        svgEl(
          'text',
          {
            x: (px + pillW / 2).toFixed(1),
            y: (py + 14.5).toFixed(1),
            'text-anchor': 'middle',
            class: 'jld-lot-pill-txt',
          },
          c.subBadge,
        ),
      );
    }
    if (textHost !== scaled) scaled.append(textHost);

    anchorG.append(scaled);
    textLayer.append(anchorG);
  }

  root.append(leaderLayer, textLayer);
  return { el: root, attachedSymbols, placedBoxesCss, placedIds, placedLeadersCss };
}
