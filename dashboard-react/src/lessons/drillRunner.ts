// Pure state machine for guided drills: ordered steps, each held for holdMs, repeated for N rounds.

export interface DrillStep {
  instruction: string;
  pitchBand?: [number, number];
  xBand?: [number, number];
  /** pitch must stay within 1 semitone of the pitch at the start of the round */
  holdPitch?: boolean;
  /** only drawn on the map as the upper limit */
  capHz?: number;
  holdMs: number;
}

export interface DrillState {
  round: number; // 0-based
  step: number; // 0-based
  heldMs: number;
  lastGoodMs: number | null;
  anchorHz: number | null;
  /** first good pitches of the round's first step; their median is the anchor */
  anchorSamples: number[];
  done: boolean;
}

export const GRACE_MS = 300;
const HOLD_SEMITONES = 1;
const ANCHOR_SAMPLES = 5;
const ANCHOR_SPREAD_SEMITONES = 3; // looseness while the anchor is still being collected

function median(xs: number[]): number {
  const a = [...xs].sort((p, q) => p - q);
  const m = a.length >> 1;
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}

export const initialDrill: DrillState = { round: 0, step: 0, heldMs: 0, lastGoodMs: null, anchorHz: null, anchorSamples: [], done: false };

export function feed(
  steps: DrillStep[],
  rounds: number,
  s0: DrillState,
  sample: { hz: number | null; x: number | null },
  nowMs: number,
): DrillState {
  // A clock that went backwards (e.g. a restart) cannot continue a hold: drop it and start fresh.
  const s = s0.lastGoodMs !== null && nowMs < s0.lastGoodMs ? { ...s0, heldMs: 0, lastGoodMs: null, anchorSamples: [], anchorHz: s0.step === 0 ? null : s0.anchorHz } : s0;
  if (s.done || steps.length === 0) return s;
  const st = steps[s.step];
  const { hz, x } = sample;
  const needHz = steps.some((p) => p.pitchBand || p.holdPitch);
  let good = !(needHz && hz === null) && !(st.xBand && x === null);
  if (good && st.xBand) good = x! >= st.xBand[0] && x! <= st.xBand[1];
  if (good && st.pitchBand) good = hz! >= st.pitchBand[0] && hz! <= st.pitchBand[1];
  if (good && st.holdPitch && s.anchorHz !== null) {
    const collecting = s.step === 0 && s.anchorSamples.length < ANCHOR_SAMPLES;
    good = Math.abs(12 * Math.log2(hz! / s.anchorHz)) <= (collecting ? ANCHOR_SPREAD_SEMITONES : HOLD_SEMITONES);
  }

  if (!good) {
    // a short dropout keeps the hold; a longer one restarts it
    return s.lastGoodMs !== null && nowMs - s.lastGoodMs > GRACE_MS ? { ...s, heldMs: 0, lastGoodMs: null, anchorSamples: [], anchorHz: s.step === 0 ? null : s.anchorHz } : s;
  }
  const continuing = s.lastGoodMs !== null && nowMs - s.lastGoodMs <= GRACE_MS;
  const heldMs = continuing ? s.heldMs + (nowMs - s.lastGoodMs!) : 0;
  // the round's pitch is the median of the first good samples of its first step (one noisy sample cannot mis-anchor)
  let anchorSamples = s.anchorSamples;
  if (s.step === 0 && hz !== null) {
    if (!continuing) anchorSamples = [hz];
    else if (anchorSamples.length < ANCHOR_SAMPLES) anchorSamples = [...anchorSamples, hz];
  }
  const anchorHz = s.step === 0 && anchorSamples.length ? median(anchorSamples) : s.anchorHz;
  if (heldMs < st.holdMs) return { ...s, heldMs, lastGoodMs: nowMs, anchorHz, anchorSamples };
  const next = { ...s, heldMs: 0, lastGoodMs: null, anchorHz, anchorSamples };
  if (s.step + 1 < steps.length) return { ...next, step: s.step + 1 };
  return s.round + 1 < rounds ? { ...next, step: 0, round: s.round + 1, anchorHz: null, anchorSamples: [] } : { ...next, done: true };
}
