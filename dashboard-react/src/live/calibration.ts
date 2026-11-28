// Mic-distance and own-voice calibration (pure logic, localStorage optional).
export interface Edges { dark: number; bright: number }
export interface Calibration { refLevelDb: number | null; edges: Edges | null }
export type DistanceCue = "unset" | "close" | "good" | "far";

export const GOOD_WINDOW_DB = 6;
export const LEVEL_GATE_DB = -50;
// Dark and bright must differ by at least this much, or pitch alone would swing the dot sideways.
export const MIN_EDGE_SPAN = 5;
const KEY = "vc:calibration";
const EMPTY = (): Calibration => ({ refLevelDb: null, edges: null });

export function distanceCue(levelDb: number, refDb: number | null): DistanceCue {
  if (refDb === null) return "unset";
  if (levelDb > refDb + GOOD_WINDOW_DB) return "close";
  if (levelDb < refDb - GOOD_WINDOW_DB) return "far";
  return "good";
}

export function validEdges(dark: number, bright: number): boolean {
  return Number.isFinite(dark) && Number.isFinite(bright) && bright - dark >= MIN_EDGE_SPAN;
}

export function normalizeX(raw: number, edges: Edges): number {
  const span = edges.bright - edges.dark;
  if (span === 0) return 0.5;
  return Math.min(1, Math.max(0, (raw - edges.dark) / span));
}

export function medianOf(samples: number[]): number | null {
  const s = samples.filter(Number.isFinite).sort((a, b) => a - b);
  if (!s.length) return null;
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

const num = (v: unknown) => typeof v === "number" && Number.isFinite(v);

export function loadCalibration(): Calibration {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (!p || typeof p !== "object") return EMPTY();
    const e = p.edges;
    const edgesOk = e && typeof e === "object" && num(e.dark) && num(e.bright);
    const refOk = num(p.refLevelDb);
    if ((p.refLevelDb !== null && !refOk) || (e !== null && !edgesOk)) return EMPTY();
    return {
      refLevelDb: refOk ? p.refLevelDb : null,
      edges: edgesOk ? { dark: e.dark, bright: e.bright } : null,
    };
  } catch {
    return EMPTY();
  }
}

export function saveCalibration(c: Calibration): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(c));
  } catch {
    /* storage unavailable: calibration just isn't persisted */
  }
}
