import { expect, test } from "vitest";
import { availableRuns, norm, starAxes, type StarValues } from "./starAxes";
import type { ReferenceVoice } from "../types";

const none: StarValues = { pitch: null, f2: null, weight: null, hnr: null, jitter: null, melody: null, landed: null };
const by = (v: StarValues, refs: ReferenceVoice[] = []) => Object.fromEntries(starAxes(v, refs).map((a) => [a.id, a]));

test("norm hits both ends, clamps, inverts, and passes null", () => {
  expect(norm(100, 100, 260)).toBe(0);
  expect(norm(260, 100, 260)).toBe(1);
  expect(norm(180, 100, 260)).toBe(0.5);
  expect(norm(50, 100, 260)).toBe(0);
  expect(norm(999, 100, 260)).toBe(1);
  expect(norm(0, 0, 20, true)).toBe(1);
  expect(norm(20, 0, 20, true)).toBe(0);
  expect(norm(null, 0, 1)).toBeNull();
});

test("every axis maps its range ends to 0 and 1 (weight and jitter inverted)", () => {
  const lo = by({ pitch: 100, f2: 1100, weight: 20, hnr: 0, jitter: 3, melody: 0, landed: 0 });
  const hi = by({ pitch: 260, f2: 2200, weight: 0, hnr: 30, jitter: 0, melody: 7, landed: 100 });
  for (const id of Object.keys(lo)) {
    expect(lo[id].value).toBe(0);
    expect(hi[id].value).toBe(1);
  }
  expect(Object.keys(lo)).toHaveLength(7);
});

test("missing data gives null values", () => {
  expect(starAxes(none, []).every((a) => a.value === null && a.women === null && a.men === null)).toBe(true);
});

const ref = (gender: "f" | "m", p: number, f2: number, w: number, h: number, j: number): ReferenceVoice => ({
  label: "x", gender, source: "",
  pitch: { mean_hz: p, sd_hz: null }, formants: { f2_hz: f2, f3_hz: null }, intensity: { mean_db: null },
  voice_quality: { hnr_db: h, jitter_pct: j }, weight: { h1a3c_db: w },
});

test("reference means per gender; null for melody and phrase endings", () => {
  const refs = [ref("f", 180, 1650, 10, 10, 1), ref("f", 220, 1650, 0, 20, 2), ref("m", 100, 1100, 20, 0, 3)];
  const a = by(none, refs);
  expect(a.pitch.women).toBe(0.625); // mean 200 -> (200-100)/160
  expect(a.pitch.men).toBe(0);
  expect(a.f2.women).toBe(0.5); // 1650
  expect(a.weight.women).toBe(0.75); // mean 5 of 0..20, inverted
  expect(a.weight.men).toBe(0);
  expect(a.hnr.women).toBe(0.5);
  expect(a.jitter.women).toBe(0.5); // mean 1.5 of 0..3, inverted
  expect(a.melody.women).toBeNull();
  expect(a.landed.men).toBeNull();
  expect(by(none, [ref("f", 200, 1500, 5, 10, 1)]).pitch.men).toBeNull();
});

test("availableRuns: closed when complete, open runs split at gaps (also across the wrap)", () => {
  expect(availableRuns([1, 2, 3])).toEqual({ runs: [[0, 1, 2]], closed: true });
  expect(availableRuns([1, 2, 3, 4, null, null])).toEqual({ runs: [[0, 1, 2, 3]], closed: false });
  expect(availableRuns([1, null, 2, 3, null, 4])).toEqual({ runs: [[2, 3], [5, 0]], closed: false });
  expect(availableRuns([null, null])).toEqual({ runs: [], closed: false });
});
