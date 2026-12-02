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
}

function estimateSize(
  text: string,
  variant: LabelCandidate['variant'],
  hasSubBadge: boolean,
  vertical?: boolean,
  isMobile = false,
): { w: number; h: number } {
  const fontSize =
    variant === 'tribe'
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
  const tracking = variant === 'water-major' ? 1.28 : variant === 'region' ? 1.2 : 1.02;
  if (vertical) {
    const h = text.length * fontSize * 1.28 + 10;
    const w = fontSize + 10;
    return { w, h };
  }
  let w = 0;
  for (const ch of text) {
    w += (ch.charCodeAt(0) > 127 ? fontSize * 1.04 : fontSize * 0.62) * tracking;
  }
  w += 10;
  const h = hasSubBadge ? fontSize + 30 : fontSize + 8;
  return { w: Math.max(w, hasSubBadge ? 60 : 24), h };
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

function makeTextBox(
  cx: number,
  cy: number,
  dx: number,
  dy: number,
  anchor: 'start' | 'middle' | 'end',
  w: number,
  h: number,
  vertical?: boolean,
  hasSubBadge?: boolean,
): ScreenBox {
  const ax = cx + dx;
  const ay = cy + dy;
  const rawLeft = anchor === 'middle' ? ax - w / 2 : anchor === 'end' ? ax - w : ax;
  const rawRight = rawLeft + w;
  if (vertical) {
    return { left: rawLeft - 4, top: ay - h / 2 - 4, right: rawRight + 4, bottom: ay + h / 2 + 4 };
  }
  if (hasSubBadge) {
    // 主文字 16px＋描邊實測上緣可達 ay - 20，下方鬮次膠囊寬 54px 至 ay + 29
    const badgeLeft = anchor === 'middle' ? ax - 29 : anchor === 'end' ? ax - 57 : ax - 2;
    const badgeRight = badgeLeft + 58;
    return {
      left: Math.min(rawLeft - 3, badgeLeft),
      top: ay - 21,
      right: Math.max(rawRight + 3, badgeRight),
      bottom: ay + 30,
    };
  }
  // SVG baseline dy≈4..5 視覺框（含 Noto Sans TC 升部與字框外描邊 halo）
  return { left: rawLeft - 3, top: ay - (h * 0.90 + 2.5), right: rawRight + 3, bottom: ay + (h * 0.30 + 2.5) };
}

function clipLeaderEnd(cx: number, cy: number, box: ScreenBox, symR: number): Seg2D | null {
  const bx = (box.left + box.right) / 2;
  const by = (box.top + box.bottom) / 2;
  const vx = bx - cx;
  const vy = by - cy;
  const dist = Math.hypot(vx, vy);
  if (dist < symR + 10) return null;
  const ux = vx / dist;
  const uy = vy / dist;

  // 從符號外緣 3px 起算，止於文字框邊緣外 4px
  const startD = symR + 3;
  const halfW = (box.right - box.left) / 2 + 4;
  const halfH = (box.bottom - box.top) / 2 + 4;
  const tx = Math.abs(ux) > 1e-4 ? halfW / Math.abs(ux) : Infinity;
  const ty = Math.abs(uy) > 1e-4 ? halfH / Math.abs(uy) : Infinity;
  const endD = dist - Math.min(tx, ty);
  if (endD <= startD + 3) return null;

  return {
    x1: cx + ux * startD,
    y1: cy + uy * startD,
    x2: cx + ux * endD,
    y2: cy + uy * endD,
  };
}

/**
 * 依設計稿 §10.5 全站統一標籤碰撞退讓與三段牽引線配置。
 * - 絕不無視 collision 硬疊。
 * - 四邊嚴格內縮 14px，並完整閃避 UI 浮層矩形（版本、縮放、圖例、教學、小卡）。
 * - 第 2 階段對高優先地標啟用 26–44px 半徑、12 方位外推＋≤4 條不交叉細牽引線；仍擠則優雅隱名。
 */
export function layoutLabels(
  candidates: LabelCandidate[],
  scaleSvgToCss: number,
  occupiedBoxesCss: ScreenBox[] = [],
  frameBoundsCss: LabelLayoutBounds | null = null,
  uiOverlayBoxesCss: ScreenBox[] = [],
  isMobile = false,
): LabelLayoutResult {
  const root = svgEl('g', { class: 'jld-labels-root' });
  const leaderLayer = svgEl('g', { class: 'jld-leaders-layer', 'aria-hidden': 'true' });
  const textLayer = svgEl('g', { class: 'jld-labels-layer', 'aria-hidden': 'true' });
  const attachedSymbols: SVGGElement[] = [];

  const sorted = [...candidates].sort((a, b) => a.priority - b.priority);
  const blocked: ScreenBox[] = [...uiOverlayBoxesCss, ...occupiedBoxesCss];
  const placedBoxesCss: ScreenBox[] = [];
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

    const { w, h } = estimateSize(c.text, c.variant, Boolean(c.subBadge), c.vertical, isMobile);
    const symR = c.symbolRadiusCss ?? 9;
    const padFromSym = symR + 9;

    let chosenDx = 0;
    let chosenDy = 0;
    let chosenAnchor: 'start' | 'middle' | 'end' = c.centerAnchor ? 'middle' : 'start';
    let chosenBox: ScreenBox | null = null;
    let leaderSegCss: Seg2D | null = null;

    const fitsAll = (box: ScreenBox, extraPad = 5) =>
      insideFrame(box, frameBoundsCss, 14) &&
      !uiOverlayBoxesCss.some((u) => boxesOverlap(box, u, 6)) &&
      !blocked.some((b) => boxesOverlap(box, b, Math.max(5, extraPad)));

    if (c.centerAnchor) {
      const shifts: Array<[number, number]> = c.staysInPlace
        ? c.vertical
          ? [[0, 0], [0, -24], [0, 24], [-18, 0], [18, 0], [0, -44], [0, 44]]
          : [[0, 4], [0, -14], [0, 18], [0, 26], [18, 12], [-18, 12]]
        : c.vertical
          ? [[0, 0], [0, 28], [0, -28], [-22, 0], [22, 0], [0, 52], [0, -52]]
          : [
              [0, 4], [0, -16], [0, 20], [-28, 4], [28, 4],
              [-28, -16], [28, 20], [0, -34], [0, 38], [-46, 4], [46, 4],
            ];
      for (const [sdx, sdy] of shifts) {
        const box = makeTextBox(cx, cy, sdx, sdy, 'middle', w, h, c.vertical, Boolean(c.subBadge));
        if (fitsAll(box, 3)) {
          chosenDx = sdx;
          chosenDy = sdy;
          chosenAnchor = 'middle';
          chosenBox = box;
          break;
        }
      }
      if (!chosenBox && !c.allowLeader && !c.staysInPlace && (c.priority === 1 || c.mentioned)) {
        const extraRadii = c.priority === 1 ? [54, 72, 92] : [54];
        const extraAngles = [-90, 90, 180, 0, -135, -45, 135, 45, -150, -30, 150, 30];
        outerRegion: for (const rDist of extraRadii) {
          for (const deg of extraAngles) {
            const rad = (deg * Math.PI) / 180;
            const sdx = Math.round(Math.cos(rad) * rDist);
            const sdy = Math.round(Math.sin(rad) * rDist + 4);
            const box = makeTextBox(cx, cy, sdx, sdy, 'middle', w, h, c.vertical, Boolean(c.subBadge));
            if (fitsAll(box, 3)) {
              chosenDx = sdx;
              chosenDy = sdy;
              chosenAnchor = 'middle';
              chosenBox = box;
              break outerRegion;
            }
          }
        }
      }
      if (!chosenBox && c.allowLeader && leaderCount < 6) {
        const symR = c.symbolRadiusCss ?? 8;
        const angles = [-90, -60, -120, 0, 180, 60, 120, 90, -30, -150, 30, 150];
        const radii = [36, 48, 60, 74];
        outerCenter: for (const rDist of radii) {
          for (const deg of angles) {
            const rad = (deg * Math.PI) / 180;
            const cosA = Math.cos(rad);
            const sinA = Math.sin(rad);
            const anchor: 'start' | 'middle' | 'end' =
              cosA > 0.35 ? 'start' : cosA < -0.35 ? 'end' : 'middle';
            const dx = cosA * rDist;
            const dy = sinA * rDist + 4.5;
            const box = makeTextBox(cx, cy, dx, dy, anchor, w, h, c.vertical, Boolean(c.subBadge));
            if (!fitsAll(box, 3)) continue;
            const seg = clipLeaderEnd(cx, cy, box, symR);
            if (seg && placedLeadersCss.some((prev) => segmentsCross(seg, prev))) continue;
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
      // 第 1 階段：緊貼 8 方位（確保清空符號自身含 5px 外距）
      const offsets: Array<{ dx: number; dy: number; anchor: 'start' | 'middle' | 'end' }> = [
        { dx: padFromSym, dy: 5, anchor: 'start' },
        { dx: padFromSym, dy: -symR - 6, anchor: 'start' },
        { dx: padFromSym, dy: symR + 12, anchor: 'start' },
        { dx: -padFromSym, dy: 5, anchor: 'end' },
        { dx: 0, dy: -symR - 15, anchor: 'middle' },
        { dx: 0, dy: symR + 29, anchor: 'middle' },
        { dx: -padFromSym, dy: -symR - 6, anchor: 'end' },
        { dx: -padFromSym, dy: symR + 12, anchor: 'end' },
      ];
      for (const opt of offsets) {
        const box = makeTextBox(cx, cy, opt.dx, opt.dy, opt.anchor, w, h, false, false);
        if (fitsAll(box, 4)) {
          chosenDx = opt.dx;
          chosenDy = opt.dy;
          chosenAnchor = opt.anchor;
          chosenBox = box;
          break;
        }
      }

      // 第 2 階段：外推＋細牽引線（選取目標或高優先地標；選取目標必保留、其他最多 4 條不交叉）
      if (!chosenBox && (c.priority === 1 || (c.priority <= 4 && leaderCount < 4))) {
        const angles = c.priority === 1
          ? Array.from({ length: 24 }, (_, k) => k * 15)
          : [0, 30, -30, 60, -60, 180, 150, -150, 120, -120, 90, -90];
        const radii = c.priority === 1 ? [28, 36, 44, 54, 68, 84] : [28, 36, 44];
        const symR = c.symbolRadiusCss ?? 9;

        outer: for (const rDist of radii) {
          for (const deg of angles) {
            const rad = (deg * Math.PI) / 180;
            const cosA = Math.cos(rad);
            const sinA = Math.sin(rad);
            const anchor: 'start' | 'middle' | 'end' =
              cosA > 0.35 ? 'start' : cosA < -0.35 ? 'end' : 'middle';
            const dx = cosA * rDist;
            const dy = sinA * rDist + 4.5;
            const box = makeTextBox(cx, cy, dx, dy, anchor, w, h, false, false);
            if (!fitsAll(box, 4)) continue;

            const seg = clipLeaderEnd(cx, cy, box, symR);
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
  return { el: root, attachedSymbols, placedBoxesCss };
}
