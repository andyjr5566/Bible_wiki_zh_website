import { RELIEF_META } from '../ui/data';

const { N, origin_x, origin_y, width, height } = RELIEF_META;
const RAD = Math.PI / 180;

export function lonToX(lon: number): number {
  return ((lon + 180) / 360) * N - origin_x;
}

export function latToY(lat: number): number {
  const rad = lat * RAD;
  return (1 - Math.asinh(Math.tan(rad)) / Math.PI) * (N / 2) - origin_y;
}

export function project(lon: number, lat: number): [number, number] {
  return [lonToX(lon), latToY(lat)];
}

export function pointsToPath(coords: readonly [number, number][], close = false): string {
  if (coords.length === 0) return '';
  const parts: string[] = [];
  for (let i = 0; i < coords.length; i++) {
    const [x, y] = project(coords[i][0], coords[i][1]);
    parts.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(2)},${y.toFixed(2)}`);
  }
  if (close) parts.push('Z');
  return parts.join(' ');
}

export interface ViewBoxRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * 將 [south, west, north, east] 經緯度框轉成符合容器長寬比的 SVG viewBox，
 * 並自動夾在暫用底圖有效範圍 [0..width, 0..height] 內。
 */
export function bboxToViewBox(
  bbox: readonly [number, number, number, number],
  aspect: number,
): ViewBoxRect {
  const [south, west, north, east] = bbox;
  const x0 = Math.max(0, Math.min(width - 40, lonToX(west)));
  const x1 = Math.max(x0 + 40, Math.min(width, lonToX(east)));
  const y0 = Math.max(0, Math.min(height - 40, latToY(north)));
  const y1 = Math.max(y0 + 40, Math.min(height, latToY(south)));

  let w = x1 - x0;
  let h = y1 - y0;
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;

  const safeAspect = Math.max(0.35, Math.min(2.8, aspect || 1));
  if (w / h < safeAspect) {
    w = h * safeAspect;
  } else {
    h = w / safeAspect;
  }

  // 不超過整張底圖尺寸
  if (w > width) {
    w = width;
    h = w / safeAspect;
  }
  if (h > height) {
    h = height;
    w = h * safeAspect;
  }

  const x = Math.max(0, Math.min(width - w, cx - w / 2));
  const y = Math.max(0, Math.min(height - h, cy - h / 2));
  return { x, y, w, h };
}

export function clampViewBox(vb: ViewBoxRect, aspect: number): ViewBoxRect {
  const safeAspect = Math.max(0.35, Math.min(2.8, aspect || 1));
  const maxW = width * 1.45;
  const w = Math.max(90, Math.min(maxW, vb.w));
  const h = w / safeAspect;
  const x = Math.max(-w * 0.35, Math.min(width - w * 0.65, vb.x));
  const y = Math.max(-h * 0.35, Math.min(height - h * 0.65, vb.y));
  return { x, y, w, h };
}
