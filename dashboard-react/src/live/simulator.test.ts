import { describe, expect, it } from "vitest";
import { simulate, type Scenario } from "./simulator";

const ts = Array.from({ length: 80 }, (_, i) => i * 0.1);
const run = (s: Scenario) => ts.map((t) => simulate(s, t));

describe("simulate", () => {
  it("is deterministic", () => expect(simulate("target", 3.3)).toEqual(simulate("target", 3.3)));
  it.each([
    ["target", [190, 230], [0.62, 0.78]],
    ["hollow", [260, 380], [0.1, 0.3]],
    ["pressed", [95, 140], [0.8, 0.95]],
    ["heavy", [95, 140], [0.1, 0.3]],
  ] as const)("%s stays in its region", (s, hzR, xR) => {
    for (const r of run(s)) {
      expect(r.hz!).toBeGreaterThanOrEqual(hzR[0]);
      expect(r.hz!).toBeLessThanOrEqual(hzR[1]);
      expect(r.x!).toBeGreaterThanOrEqual(xR[0]);
      expect(r.x!).toBeLessThanOrEqual(xR[1]);
    }
  });
  it("alternate holds pitch and sweeps x", () => {
    const r = run("alternate");
    expect(Math.min(...r.map((p) => p.x!))).toBeLessThanOrEqual(0.25);
    expect(Math.max(...r.map((p) => p.x!))).toBeGreaterThanOrEqual(0.75);
    r.forEach((p) => {
      expect(p.hz!).toBeGreaterThanOrEqual(190);
      expect(p.hz!).toBeLessThanOrEqual(210);
    });
  });
  it("silence has no reading and a low level", () => {
    const r = simulate("silence", 1);
    expect(r.hz).toBeNull();
    expect(r.x).toBeNull();
    expect(r.levelDb).toBeLessThan(-60);
  });
});

describe("simulate raw and voiced", () => {
  it("raw maps x onto DEFAULT_EDGES and voiced follows hz", () => {
    const r = simulate("target", 2);
    expect(r.raw).toBeCloseTo(-23 + r.x! * 16);
    expect(r.voiced).toBe(true);
    const q = simulate("silence", 2);
    expect(q.raw).toBeNull();
    expect(q.voiced).toBe(false);
  });
});
