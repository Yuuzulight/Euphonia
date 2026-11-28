import { describe, expect, it } from "vitest";
import { simulate } from "../live/simulator";
import { drillSteps } from "./drillGoals";
import { feed, initialDrill, type DrillState, type DrillStep } from "./drillRunner";

type Sample = { hz: number | null; x: number | null };
const S: DrillStep[] = [
  { instruction: "a", xBand: [0, 0.35], holdMs: 1000 },
  { instruction: "b", xBand: [0.65, 1], holdPitch: true, holdMs: 1000 },
];
const dark: Sample = { hz: 200, x: 0.2 };
const bright: Sample = { hz: 200, x: 0.8 };

function run(steps: DrillStep[], rounds: number, s: DrillState, samples: [number, Sample][]) {
  return samples.reduce((acc, [t, v]) => feed(steps, rounds, acc, v, t), s);
}
const every = (from: number, to: number, v: Sample, dt = 50): [number, Sample][] => {
  const out: [number, Sample][] = [];
  for (let t = from; t <= to; t += dt) out.push([t, v]);
  return out;
};

describe("feed", () => {
  it("accumulates the hold while the goal is met", () => {
    const s = run(S, 1, initialDrill, every(0, 500, dark));
    expect(s.heldMs).toBe(500);
    expect(s.step).toBe(0);
  });
  it("a dropout inside the grace period keeps the hold", () => {
    let s = run(S, 1, initialDrill, every(0, 500, dark));
    s = feed(S, 1, s, { hz: null, x: null }, 700); // 200 ms after the last good sample
    expect(s.heldMs).toBe(500);
    s = feed(S, 1, s, dark, 750);
    expect(s.heldMs).toBe(750);
  });
  it("resets after the grace period", () => {
    let s = run(S, 1, initialDrill, every(0, 500, dark));
    s = feed(S, 1, s, { hz: null, x: null }, 900);
    expect(s.heldMs).toBe(0);
    s = feed(S, 1, s, dark, 950);
    expect(s.heldMs).toBe(0); // a fresh hold starts here
    s = feed(S, 1, s, dark, 1000);
    expect(s.heldMs).toBe(50);
  });
  it("a gap longer than the grace between good samples restarts the hold", () => {
    let s = run(S, 1, initialDrill, every(0, 500, dark));
    s = feed(S, 1, s, dark, 1000);
    expect(s.heldMs).toBe(0);
  });
  it("wrong x does not count", () => {
    const s = run(S, 1, initialDrill, every(0, 1500, bright));
    expect(s.step).toBe(0);
    expect(s.heldMs).toBe(0);
  });
  it("null samples never count, even when no band needs them", () => {
    expect(run(S, 1, initialDrill, every(0, 2000, { hz: 200, x: null })).heldMs).toBe(0);
    expect(run(S, 1, initialDrill, every(0, 2000, { hz: null, x: 0.2 })).heldMs).toBe(0); // holdPitch drill needs hz
    const pitchOnly: DrillStep[] = [{ instruction: "p", pitchBand: [174, 349], holdMs: 500 }];
    expect(run(pitchOnly, 1, initialDrill, every(0, 2000, { hz: null, x: 0.5 })).heldMs).toBe(0);
  });
  it("x-only drills do not need pitch", () => {
    const x: DrillStep[] = [{ instruction: "w", xBand: [0, 0.35], holdMs: 200 }];
    expect(run(x, 1, initialDrill, every(0, 300, { hz: null, x: 0.1 })).done).toBe(true);
  });
  it("pitch band is enforced", () => {
    const p: DrillStep[] = [{ instruction: "p", pitchBand: [174.6, 349.2], holdMs: 500 }];
    expect(run(p, 1, initialDrill, every(0, 1000, { hz: 150, x: 0.5 })).heldMs).toBe(0);
    expect(run(p, 1, initialDrill, every(0, 400, { hz: 200, x: 0.5 })).heldMs).toBe(400);
  });
  it("advances to the next step when the hold is met", () => {
    const s = run(S, 1, initialDrill, every(0, 1000, dark));
    expect(s).toMatchObject({ step: 1, round: 0, heldMs: 0, done: false });
    expect(s.anchorHz).toBe(200);
  });
  it("holdPitch: leaving 1 semitone of the starting pitch is not counted", () => {
    let s = run(S, 3, initialDrill, every(0, 1000, dark));
    s = run(S, 3, s, every(1050, 1500, { hz: 200 * 2 ** (0.5 / 12), x: 0.8 })); // within 1 st
    expect(s.heldMs).toBeGreaterThan(0);
    const held = s.heldMs;
    s = feed(S, 3, s, { hz: 200 * 2 ** (1.5 / 12), x: 0.8 }, 1550); // too far, inside the grace
    expect(s.heldMs).toBe(held);
    s = feed(S, 3, s, { hz: 200 * 2 ** (1.5 / 12), x: 0.8 }, 1900); // too far, past the grace
    expect(s.heldMs).toBe(0);
  });
  it("anchor is the pitch at the start of the round, not the previous round's", () => {
    let s = run(S, 3, initialDrill, [...every(0, 1000, dark), ...every(1050, 2050, bright)]);
    expect(s).toMatchObject({ round: 1, step: 0 });
    expect(s.anchorHz).toBeNull();
    s = feed(S, 3, s, { hz: 300, x: 0.2 }, 2100);
    expect(s.anchorHz).toBe(300);
  });
  it("rounds then done; done is final", () => {
    let t = 0;
    let s = initialDrill;
    for (let r = 0; r < 2; r++)
      for (const v of [dark, bright]) {
        s = run(S, 2, s, every(t, t + 1000, v));
        t += 1050;
      }
    expect(s.done).toBe(true);
    expect(feed(S, 2, s, dark, t + 100)).toBe(s);
  });
  it("restart is the initial state", () => {
    const s = run(S, 1, initialDrill, every(0, 1000, dark));
    expect(s.step).toBe(1);
    expect(initialDrill).toMatchObject({ round: 0, step: 0, heldMs: 0, done: false });
  });
});

describe("robustness", () => {
  it("a clock that goes backwards restarts the hold instead of continuing it", () => {
    let s = run(S, 1, initialDrill, every(1000, 1500, dark));
    expect(s.heldMs).toBe(500);
    s = feed(S, 1, s, dark, 100);
    expect(s.heldMs).toBe(0);
    s = feed(S, 1, s, dark, 150);
    expect(s.heldMs).toBe(50);
  });
  const P: DrillStep[] = [{ instruction: "p", holdPitch: true, holdMs: 2000 }];
  it("anchor is the median of the first 5 good samples", () => {
    const hzs = [200, 204, 198, 202, 206, 300]; // later samples never move it
    const s = run(P, 1, initialDrill, hzs.map((hz, i): [number, Sample] => [i * 50, { hz, x: null }]));
    expect(s.anchorHz).toBe(202);
    expect(s.anchorSamples).toHaveLength(5);
  });
  it("an outlier first sample does not mis-anchor the step", () => {
    const hzs = [400, ...Array(12).fill(200)];
    const s = run(P, 1, initialDrill, hzs.map((hz, i): [number, Sample] => [i * 50, { hz, x: null }]));
    expect(s.anchorHz).toBeCloseTo(200, 5);
    expect(s.heldMs).toBeGreaterThan(0);
  });
});

describe("darkBright in simulation", () => {
  it("the alternate scenario completes the drill within 30 s", () => {
    const d = drillSteps("darkBright")!;
    let s = initialDrill;
    let doneAt = -1;
    for (let ms = 0; ms <= 30000 && doneAt < 0; ms += 50) {
      const r = simulate("alternate", ms / 1000);
      s = feed(d.steps, d.rounds, s, { hz: r.hz, x: r.x }, ms);
      if (s.done) doneAt = ms;
    }
    expect(doneAt).toBeGreaterThan(0);
  });
});
