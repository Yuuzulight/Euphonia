// Guided calibration: pure step and capture logic (no audio, no storage beyond the dismissed flag).
import { distanceCue, LEVEL_GATE_DB, medianOf, validEdges, type Calibration, type Edges } from "./calibration";

export type CalStep = "distance" | "dark" | "bright" | "result";
export interface Reading { voiced: boolean; levelDb: number; raw: number | null }
export interface Capture {
  kind: "distance" | "brightness";
  voicedMs: number;
  silentMs: number;
  values: number[]; // levels (distance) or raw brightness (dark/bright), current run only
  done: boolean;
}

export const CAPTURE_MS = 3000;
export const RESET_AFTER_SILENCE_MS = 1000;
const DISMISS_KEY = "vc:calibrationDismissed";

const ORDER: CalStep[] = ["distance", "dark", "bright", "result"];
export const nextStep = (s: CalStep): CalStep => ORDER[Math.min(ORDER.indexOf(s) + 1, ORDER.length - 1)];
export const prevStep = (s: CalStep): CalStep => ORDER[Math.max(ORDER.indexOf(s) - 1, 0)];

export const newCapture = (kind: Capture["kind"]): Capture => ({ kind, voicedMs: 0, silentMs: 0, values: [], done: false });

// Phrases read aloud during calibration (ids from phrases.ts); the first is the default.
export const CAL_PHRASE_IDS = ["heat-fire", "bright-ee", "morning", "evening"];

// What each take must satisfy right now, so the screen can show exactly what is missing.
export function checkReading(r: Reading, refDb: number | null, needsRaw: boolean) {
  return {
    voice: r.voiced,
    loud: r.voiced && r.levelDb >= LEVEL_GATE_DB,
    distance: refDb === null || !r.voiced || distanceCue(r.levelDb, refDb) === "good",
    resonance: !needsRaw || r.raw !== null,
  };
}

// The requirements still failing, in the order the user should fix them.
export function unmetChecks(c: ReturnType<typeof checkReading>): (keyof typeof c)[] {
  return (["voice", "loud", "distance", "resonance"] as const).filter((k) => !c[k]);
}

export function captureStep(s: Capture, r: Reading, dtMs: number, refDb: number | null = null): Capture {
  if (s.done) return s;
  // Dark/bright takes only count at the mic distance set in step 1, so levels stay comparable.
  const c = checkReading(r, s.kind === "brightness" ? refDb : null, s.kind === "brightness");
  const good = c.voice && c.loud && c.distance && c.resonance;
  if (good) {
    const v = s.kind === "distance" ? r.levelDb : (r.raw as number);
    const voicedMs = s.voicedMs + dtMs;
    return { ...s, voicedMs, silentMs: 0, values: [...s.values, v], done: voicedMs >= CAPTURE_MS };
  }
  const silentMs = s.silentMs + dtMs;
  return silentMs >= RESET_AFTER_SILENCE_MS ? { ...s, voicedMs: 0, silentMs: 0, values: [] } : { ...s, silentMs };
}

export const progress = (s: Capture): number => Math.min(1, s.voicedMs / CAPTURE_MS);

// Width of the middle 80% of a take: how much the voice wandered while holding the sound.
export function spreadOf(samples: number[]): number {
  const s = samples.filter(Number.isFinite).sort((a, b) => a - b);
  if (s.length < 2) return 0;
  const at = (p: number) => s[Math.min(s.length - 1, Math.floor(p * s.length))];
  return at(0.9) - at(0.1);
}

// >= 1 means the dark and bright takes are separated by more than they wander (no overlap); below that the edges are unreliable.
export const confidenceOf = (dark: number[], bright: number[]): number => {
  const d = medianOf(dark), b = medianOf(bright);
  if (d === null || b === null) return 0;
  const wander = (spreadOf(dark) + spreadOf(bright)) / 2;
  return wander === 0 ? Infinity : Math.abs(b - d) / wander;
};

export type SegmentState = "done" | "active" | "todo";
// The 3-segment step bar: distance, dark, bright.
export function stepSegments(step: CalStep): SegmentState[] {
  const at = ORDER.indexOf(step);
  return [0, 1, 2].map((i) => (i < at ? "done" : i === at ? "active" : "todo"));
}

export interface Span { lo: number; hi: number }
// Each take as median +/- half its spread. Two spans overlap exactly when confidenceOf() < 1,
// so the retry diagram can never disagree with the verdict.
export function takeSpans(dark: number[], bright: number[]): { dark: Span; bright: Span; overlaps: boolean } {
  const span = (v: number[]): Span => {
    const m = medianOf(v) ?? 0, h = spreadOf(v) / 2;
    return { lo: m - h, hi: m + h };
  };
  const d = span(dark), b = span(bright);
  return { dark: d, bright: b, overlaps: confidenceOf(dark, bright) < 1 };
}

export type Problem = "none" | "too-close" | "too-few" | "unsteady";
export interface WizardResult { refLevelDb: number | null; edges: Edges | null; problem: Problem }

export function resultFromCaptures(c: { levels: number[]; darkRaws: number[]; brightRaws: number[] }): WizardResult {
  const refLevelDb = medianOf(c.levels);
  const dark = medianOf(c.darkRaws);
  const bright = medianOf(c.brightRaws);
  if (dark === null || bright === null) return { refLevelDb, edges: null, problem: "too-few" };
  if (!validEdges(dark, bright)) return { refLevelDb, edges: null, problem: "too-close" };
  if (confidenceOf(c.darkRaws, c.brightRaws) < 1) return { refLevelDb, edges: null, problem: "unsteady" };
  return { refLevelDb, edges: { dark, bright }, problem: "none" };
}

export const shouldAutoOpen = (c: Calibration, dismissed: boolean): boolean =>
  c.refLevelDb === null && c.edges === null && !dismissed;

export function loadDismissed(): boolean {
  try {
    return localStorage.getItem(DISMISS_KEY) === "1";
  } catch {
    return false;
  }
}

export function saveDismissed(): void {
  try {
    localStorage.setItem(DISMISS_KEY, "1");
  } catch {
    /* it just reopens next time */
  }
}
