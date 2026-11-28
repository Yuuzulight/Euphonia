import { afterEach, describe, expect, it } from "vitest";
import { distanceCue, loadCalibration, medianOf, normalizeX, saveCalibration, validEdges } from "./calibration";

const DEFAULTS = { refLevelDb: null, edges: null };
const g = globalThis as { localStorage?: unknown };
const orig = g.localStorage;
const stub = (s: unknown) => { g.localStorage = s; };
const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};
afterEach(() => { g.localStorage = orig; });

describe("distanceCue", () => {
  it("classifies", () => {
    expect(distanceCue(-20, -20)).toBe("good");
    expect(distanceCue(-10, -20)).toBe("close");
    expect(distanceCue(-30, -20)).toBe("far");
    expect(distanceCue(-20, null)).toBe("unset");
  });
});
describe("normalizeX", () => {
  it("maps and clamps", () => {
    const e = { dark: 10, bright: 20 };
    expect(normalizeX(10, e)).toBe(0);
    expect(normalizeX(20, e)).toBe(1);
    expect(normalizeX(15, e)).toBe(0.5);
    expect(normalizeX(0, e)).toBe(0);
    expect(normalizeX(99, e)).toBe(1);
  });
  it("equal edges give 0.5", () => expect(normalizeX(5, { dark: 5, bright: 5 })).toBe(0.5));
  it("inverted edges keep dark at 0", () => {
    const e = { dark: 20, bright: 10 };
    expect(normalizeX(20, e)).toBe(0);
    expect(normalizeX(10, e)).toBe(1);
  });
});
describe("medianOf", () => {
  it("handles empty, non-finite, even", () => {
    expect(medianOf([])).toBeNull();
    expect(medianOf([1, NaN, 3])).toBe(2);
    expect(medianOf([5, 1, 3])).toBe(3);
    expect(medianOf([NaN])).toBeNull();
  });
});
describe("load/save", () => {
  it("round-trips", () => {
    stub(mem());
    const c = { refLevelDb: -22, edges: { dark: 1, bright: 2 } };
    saveCalibration(c);
    expect(loadCalibration()).toEqual(c);
  });
  it("defaults without storage", () => {
    stub(undefined);
    expect(loadCalibration()).toEqual(DEFAULTS);
    expect(() => saveCalibration(DEFAULTS)).not.toThrow();
  });
  it("defaults on corrupt JSON and wrong shape", () => {
    const s = mem();
    stub(s);
    s.setItem("vc:calibration", "{nope");
    expect(loadCalibration()).toEqual(DEFAULTS);
    s.setItem("vc:calibration", JSON.stringify({ refLevelDb: "x", edges: 3 }));
    expect(loadCalibration()).toEqual(DEFAULTS);
  });
  it("survives throwing storage", () => {
    const boom = () => { throw new Error("denied"); };
    stub({ getItem: boom, setItem: boom });
    expect(loadCalibration()).toEqual(DEFAULTS);
    expect(() => saveCalibration(DEFAULTS)).not.toThrow();
  });
});

describe("validEdges", () => {
  it("needs a finite span of at least MIN_EDGE_SPAN", () => {
    expect(validEdges(10, 20)).toBe(true);
    expect(validEdges(10, 15)).toBe(true);
    expect(validEdges(10, 14.9)).toBe(false);
    expect(validEdges(10, 10)).toBe(false);
    expect(validEdges(20, 10)).toBe(false);
    expect(validEdges(NaN, 10)).toBe(false);
    expect(validEdges(0, Infinity)).toBe(false);
  });
});
