import { clipBand, logFraction } from "./livePitch";

export interface MapGoal {
  pitchBand?: [number, number];
  xBand?: [number, number];
  capHz?: number;
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** x 0..1 left to right; high pitch at the top; log pitch scale; clamped to the canvas. */
export function mapPoint(
  hz: number,
  x: number,
  range: [number, number],
  w: number,
  h: number,
): { px: number; py: number } {
  return {
    px: clamp01(x) * w,
    py: h - clamp01(logFraction(hz, range[0], range[1])) * h,
  };
}

export function overCap(hz: number | null, goal: MapGoal | undefined): boolean {
  return hz !== null && goal?.capHz !== undefined && hz > goal.capHz;
}

/** True with no goal; a reading that a constraint needs but is missing counts as outside. */
export function inGoal(hz: number | null, x: number | null, goal: MapGoal | undefined): boolean {
  if (!goal) return true;
  const { pitchBand, xBand, capHz } = goal;
  if ((pitchBand || capHz !== undefined) && hz === null) return false;
  if (xBand && x === null) return false;
  if (overCap(hz, goal)) return false;
  if (pitchBand && (hz! < pitchBand[0] || hz! > pitchBand[1])) return false;
  if (xBand && (x! < xBand[0] || x! > xBand[1])) return false;
  return true;
}

/** Ring buffer to canvas points: oldest sample at x = 0, NaN becomes a gap (null), pitch clamped to the canvas. */
export function tracePoints(
  buf: Float32Array,
  range: [number, number],
  w: number,
  h: number,
): ({ x: number; y: number } | null)[] {
  return Array.from(buf, (f, i) =>
    Number.isNaN(f) ? null : { x: (i / (buf.length - 1)) * w, y: mapPoint(f, 0, range, w, h).py },
  );
}

/** Bottom y of a label of height h, kept `inset` px inside a canvas of height H. With lineY, a label that would
 * collide with the top edge is drawn just below that line instead. */
export function clampLabelY(bottom: number, h: number, H: number, inset: number, lineY?: number): number {
  const b = lineY !== undefined && bottom - h < inset ? lineY + 3 + h : bottom;
  return Math.min(Math.max(b, inset + h), H - inset);
}

/** Keeps a dot of radius r fully inside a w x h area. clampedX is -1/1 when the point sat at the left/right edge. */
export function clampDot(px: number, py: number, r: number, w: number, h: number): { px: number; py: number; clampedX: -1 | 0 | 1 } {
  const clampedX = px <= 0 ? -1 : px >= w ? 1 : 0;
  return { px: Math.min(Math.max(px, r), w - r), py: Math.min(Math.max(py, r), h - r), clampedX };
}

/** Interior grid line positions (cols x rows cells) in a w x h area. */
export function gridLines(w: number, h: number, cols: number, rows: number): { vertical: number[]; horizontal: number[] } {
  return {
    vertical: Array.from({ length: cols - 1 }, (_, i) => ((i + 1) * w) / cols),
    horizontal: Array.from({ length: rows - 1 }, (_, i) => ((i + 1) * h) / rows),
  };
}

/** Alpha and radius of trail point i of n (0 = oldest). */
export function trailStyle(i: number, n: number): { alpha: number; radius: number } {
  const f = n <= 1 ? 1 : i / (n - 1);
  return { alpha: 0.04 + 0.38 * f, radius: 2 + 3 * f };
}

export interface Rect { x: number; y: number; w: number; h: number }

/** Coaching regions, in plot coordinates: high+dark upper-left, low+bright lower-right. */
export function regionRects(w: number, h: number): { upperLeft: Rect; lowerRight: Rect } {
  const rw = w * 0.34;
  const rh = h * 0.34;
  return {
    upperLeft: { x: w * 0.03, y: h * 0.06, w: rw, h: rh },
    lowerRight: { x: w * 0.97 - rw, y: h * 0.94 - rh, w: rw, h: rh },
  };
}

export interface ZoneBand {
  /** index into the zones array */
  i: number;
  /** top / bottom y in plot px, extended half a blur past each interior edge */
  y0: number;
  y1: number;
  /** soft edge height in px at the top / bottom (0 where the band is cut off by the visible range) */
  fadeTop: number;
  fadeBottom: number;
  /** y centre of the visible core, for the label */
  cy: number;
}

/** Soft horizontal bands for pitch zones, clipped to the visible range. blurHz is the width of each soft edge. */
export function zoneBands(
  zones: { from: number; to: number }[],
  range: [number, number],
  h: number,
  blurHz = 8,
): ZoneBand[] {
  const [lo, hi] = range;
  const y = (hz: number) => h - clamp01(logFraction(hz, lo, hi)) * h;
  const out: ZoneBand[] = [];
  zones.forEach((z, i) => {
    const core = clipBand(z.from, z.to, lo, hi);
    if (!core) return;
    const topSoft = z.to > lo && z.to < hi; // edge inside the visible range
    const botSoft = z.from > lo && z.from < hi;
    const b = blurHz / 2;
    out.push({
      i,
      y0: y(topSoft ? Math.min(z.to + b, hi) : core[1]),
      y1: y(botSoft ? Math.max(z.from - b, lo) : core[0]),
      fadeTop: topSoft ? y(z.to - b) - y(z.to + b) : 0,
      fadeBottom: botSoft ? y(z.from - b) - y(z.from + b) : 0,
      cy: (y(core[1]) + y(core[0])) / 2,
    });
  });
  return out;
}

/** Bottom y of each label (labels of height lh centred on cy, top to bottom order): all inside the canvas
 * (inset px margin), none overlapping (gap px apart). */
export function spreadLabels(cys: number[], lh: number, H: number, inset: number, gap = 2): number[] {
  const min = inset + lh;
  const max = H - inset;
  const b = cys.map((c) => clampLabelY(c + lh / 2, lh, H, inset));
  for (let i = 1; i < b.length; i++) b[i] = Math.max(b[i], b[i - 1] + lh + gap);
  for (let i = b.length - 1; i >= 0; i--) {
    b[i] = Math.min(b[i], i === b.length - 1 ? max : b[i + 1] - lh - gap);
    b[i] = Math.max(b[i], min);
  }
  return b;
}

/** Band labels and coaching-region text only fit on the canvas from this css width; below it a legend is shown instead. 0 = not measured yet. */
export const NARROW_PX = 520;
export function canvasLabelsFit(cssWidth: number): boolean {
  return cssWidth <= 0 || cssWidth >= NARROW_PX;
}
