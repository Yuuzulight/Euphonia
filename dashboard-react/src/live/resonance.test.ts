import { describe, expect, it } from "vitest";
import { DEFAULT_EDGES, DEFAULT_WHISPER_EDGES, resonanceRaw } from "./resonance";

const SR = 48000;
const BINS = 2048;
const BIN_HZ = SR / (2 * BINS);

// Second-order resonator magnitude: unity at DC, peak at F with bandwidth B.
const reson = (f: number, F: number, B: number) => (F * F) / Math.hypot(F * F - f * f, B * f);
const envelope = (f: number, f2: number) => reson(f, 600, 80) * reson(f, f2, 120);

// Synthetic magnitude spectrum: F1 fixed at 600 Hz, F2 = f2Hz.
// Voiced: harmonics of pitchHz with a -12 dB/octave source tilt, each spread over a few bins.
// Whisper: flat noise-like source (deterministic hash, no Math.random).
function synth(pitchHz: number, f2Hz: number, opts?: { whisper?: boolean }): Float32Array {
  const m = new Float32Array(BINS);
  if (opts?.whisper) {
    for (let i = 1; i < BINS; i++) {
      const h = Math.sin(i * 12.9898) * 43758.5453;
      m[i] = (0.5 + (h - Math.floor(h))) * envelope(i * BIN_HZ, f2Hz);
    }
    return m;
  }
  for (let k = 1; k * pitchHz < SR / 2; k++) {
    const f = k * pitchHz;
    const a = envelope(f, f2Hz) / (k * k);
    const c = f / BIN_HZ;
    for (let i = Math.max(0, Math.floor(c) - 3); i <= Math.min(BINS - 1, Math.ceil(c) + 3); i++)
      m[i] += a * Math.exp(-0.5 * (i - c) ** 2);
  }
  return m;
}

// Voiced: the synth pitch is passed as f0Hz, as the live view passes the detected pitch.
const r = (pitch: number, f2: number) => resonanceRaw(synth(pitch, f2), SR, pitch);

describe("resonanceRaw", () => {
  it("pitch-only sweep (150..300 Hz, 5 Hz steps) moves resonanceRaw at most 0.25x of an F2 shift", () => {
    const values: number[] = [];
    for (let p = 150; p <= 300; p += 5) values.push(r(p, 1500));
    const pitchMove = Math.max(...values) - Math.min(...values);
    const f2Move = Math.abs(r(200, 1800) - r(200, 1200));
    expect(f2Move).toBeGreaterThan(0);
    expect(pitchMove).toBeLessThanOrEqual(0.25 * f2Move);
  });

  it.each([150, 220, 300])("brighter F2 gives a higher raw value at %i Hz", (pitch) => {
    expect(r(pitch, 1800)).toBeGreaterThan(r(pitch, 1200));
  });

  it("whisper: brighter F2 gives a higher raw value", () => {
    const w = (f2: number) => resonanceRaw(synth(0, f2, { whisper: true }), SR);
    expect(w(1800)).toBeGreaterThan(w(1200));
  });

  it.each([undefined, null, 200])("all-zero spectrum returns a finite dark-most number (f0 %s)", (f0) => {
    const v = resonanceRaw(new Float32Array(BINS), SR, f0);
    expect(Number.isFinite(v)).toBe(true);
    expect(v).toBeLessThan(DEFAULT_EDGES.dark);
  });

  it("high f0 with an empty lower band still returns a finite number", () => {
    expect(Number.isFinite(resonanceRaw(synth(1100, 1500), SR, 1100))).toBe(true);
  });

  it("DEFAULT_EDGES come from real speech: ordered, wide enough, and inside the real-clip range", () => {
    // values measured by scripts/measure_clips.mjs on 21 VCTK speakers (frame p5 -24.5, p50 -14.6, p95 -6.2)
    expect(DEFAULT_EDGES.dark).toBeLessThan(DEFAULT_EDGES.bright);
    expect(DEFAULT_EDGES.bright - DEFAULT_EDGES.dark).toBeGreaterThanOrEqual(10);
    expect(DEFAULT_EDGES.dark).toBeGreaterThan(-30);
    expect(DEFAULT_EDGES.bright).toBeLessThan(0);
  });

  it("DEFAULT_WHISPER_EDGES: dark is below bright and matches the synthetic whisper", () => {
    const w = (f2: number) => resonanceRaw(synth(0, f2, { whisper: true }), SR);
    expect(DEFAULT_WHISPER_EDGES.dark).toBeLessThan(DEFAULT_WHISPER_EDGES.bright);
    expect(DEFAULT_WHISPER_EDGES.dark).toBeCloseTo(w(1200), 0);
    expect(DEFAULT_WHISPER_EDGES.bright).toBeCloseTo(w(1800), 0);
  });
});
