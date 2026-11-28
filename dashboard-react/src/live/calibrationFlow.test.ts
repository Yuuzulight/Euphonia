import { describe, expect, it } from "vitest";
import {
  captureStep, confidenceOf, spreadOf, newCapture, stepSegments, takeSpans, unmetChecks, checkReading, nextStep, progress, resultFromCaptures, shouldAutoOpen, loadDismissed, saveDismissed,
  type Capture, type Reading,
} from "./calibrationFlow";
import { simulate } from "./simulator";

const good: Reading = { voiced: true, levelDb: -30, raw: -15 };
const bad: Reading = { voiced: false, levelDb: -90, raw: null };
const run = (s: Capture, r: Reading, ms: number, step = 50) => {
  for (let t = 0; t < ms; t += step) s = captureStep(s, r, step);
  return s;
};

describe("flow", () => {
  it("steps advance and stop at result", () => {
    expect(nextStep("distance")).toBe("dark");
    expect(nextStep("bright")).toBe("result");
    expect(nextStep("result")).toBe("result");
  });
  it("completes at 3 s of voiced time", () => {
    let s = run(newCapture("brightness"), good, 2900);
    expect(s.done).toBe(false);
    expect(progress(s)).toBeCloseTo(2900 / 3000);
    s = run(s, good, 100);
    expect(s.done).toBe(true);
    expect(progress(s)).toBe(1);
  });
  it("short gaps keep the run, 1 s of silence resets it", () => {
    let s = run(newCapture("brightness"), good, 1000);
    s = run(s, bad, 500);
    expect(s.voicedMs).toBe(1000);
    s = run(s, bad, 500);
    expect(s.voicedMs).toBe(0);
    expect(s.values).toEqual([]);
  });
  it("quiet or null raw frames are not good", () => {
    expect(captureStep(newCapture("brightness"), { ...good, levelDb: -60 }, 50).voicedMs).toBe(0);
    expect(captureStep(newCapture("brightness"), { ...good, raw: null }, 50).voicedMs).toBe(0);
    expect(captureStep(newCapture("brightness"), { ...good, voiced: false }, 50).voicedMs).toBe(0);
  });
  it("distance collects levels and needs no raw", () => {
    const s = captureStep(newCapture("distance"), { voiced: true, levelDb: -28, raw: null }, 50);
    expect(s.values).toEqual([-28]);
    expect(s.voicedMs).toBe(50);
  });
  it("done state is final", () => {
    const s = run(newCapture("distance"), good, 3000);
    expect(captureStep(s, good, 50)).toBe(s);
  });
});

describe("resultFromCaptures", () => {
  const lv = [-30, -28, -32];
  it("ok", () => {
    const r = resultFromCaptures({ levels: lv, darkRaws: [-20, -22], brightRaws: [-8, -10] });
    expect(r).toEqual({ refLevelDb: -30, edges: { dark: -21, bright: -9 }, problem: "none" });
  });
  it.each([
    ["inverted", [-8], [-20]],
    ["equal", [-15], [-15]],
    ["just under the span", [-15], [-11]],
  ])("too-close: %s keeps the level", (_n, d, b) => {
    expect(resultFromCaptures({ levels: lv, darkRaws: d, brightRaws: b })).toEqual({ refLevelDb: -30, edges: null, problem: "too-close" });
  });
  it("too-few when a capture is empty", () => {
    expect(resultFromCaptures({ levels: lv, darkRaws: [], brightRaws: [-8] }).problem).toBe("too-few");
    expect(resultFromCaptures({ levels: [], darkRaws: [], brightRaws: [] })).toEqual({ refLevelDb: null, edges: null, problem: "too-few" });
  });
});

describe("shouldAutoOpen", () => {
  it("only when fully uncalibrated and not dismissed", () => {
    expect(shouldAutoOpen({ refLevelDb: null, edges: null }, false)).toBe(true);
    expect(shouldAutoOpen({ refLevelDb: null, edges: null }, true)).toBe(false);
    expect(shouldAutoOpen({ refLevelDb: -30, edges: null }, false)).toBe(false);
    expect(shouldAutoOpen({ refLevelDb: null, edges: { dark: -20, bright: -8 } }, false)).toBe(false);
  });
  it("dismissed flag survives missing storage", () => {
    expect(loadDismissed()).toBe(false);
    expect(() => saveDismissed()).not.toThrow();
  });
});

describe("wizard against the simulator", () => {
  const drive = (s: Capture, t0: number) => {
    let t = t0;
    while (!s.done && t < t0 + 20) {
      const p = simulate("alternate", t);
      s = captureStep(s, { voiced: p.voiced, levelDb: p.levelDb, raw: p.raw }, 50);
      t += 0.05;
    }
    return s;
  };
  it("alternate scenario reaches a valid result", () => {
    const dist = drive(newCapture("distance"), 0);
    const dark = drive(newCapture("brightness"), 0);
    const bright = drive(newCapture("brightness"), 2.5);
    const r = resultFromCaptures({ levels: dist.values, darkRaws: dark.values, brightRaws: bright.values });
    expect(r.problem).toBe("none");
    expect(r.edges!.bright).toBeGreaterThan(r.edges!.dark);
  });
  it("target scenario gives too-close", () => {
    const drv = (t0: number) => {
      let s = newCapture("brightness");
      for (let t = t0; !s.done; t += 0.05) {
        const p = simulate("target", t);
        s = captureStep(s, { voiced: p.voiced, levelDb: p.levelDb, raw: p.raw }, 50);
      }
      return s;
    };
    expect(resultFromCaptures({ levels: [-30], darkRaws: drv(0).values, brightRaws: drv(4).values }).problem).toBe("too-close");
  });
});

describe("calibration requirements", () => {
  it("brightness takes only count at the mic distance from step 1", () => {
    expect(captureStep(newCapture("brightness"), { ...good, levelDb: -10 }, 50, -30).voicedMs).toBe(0); // too close
    expect(captureStep(newCapture("brightness"), good, 50, -30).voicedMs).toBe(50);
    expect(captureStep(newCapture("brightness"), { ...good, levelDb: -10 }, 50, null).voicedMs).toBe(50); // no reference yet
  });
  it("rejects dark and bright takes that wander more than they differ", () => {
    const wobblyDark = [-30, -10, -28, -12, -20, -25, -15, -22, -18, -20];
    const wobblyBright = [-24, -6, -22, -8, -14, -19, -9, -16, -12, -14];
    expect(confidenceOf(wobblyDark, wobblyBright)).toBeLessThan(1);
    expect(resultFromCaptures({ levels: [-30], darkRaws: wobblyDark, brightRaws: wobblyBright }).problem).toBe("unsteady");
  });
  it("accepts steady takes", () => {
    expect(confidenceOf([-20, -21, -20, -22], [-8, -9, -8, -10])).toBeGreaterThan(1);
  });
});

describe("stepSegments", () => {
  it("marks the current step active, earlier ones done, later ones todo", () => {
    expect(stepSegments("distance")).toEqual(["active", "todo", "todo"]);
    expect(stepSegments("dark")).toEqual(["done", "active", "todo"]);
    expect(stepSegments("bright")).toEqual(["done", "done", "active"]);
  });
  it("marks everything done on the result step", () => {
    expect(stepSegments("result")).toEqual(["done", "done", "done"]);
  });
});

describe("takeSpans", () => {
  const wobblyDark = [-30, -10, -28, -12, -20, -25, -15, -22, -18, -20];
  const wobblyBright = [-24, -6, -22, -8, -14, -19, -9, -16, -12, -14];
  const steadyDark = [-20, -21, -20, -22];
  const steadyBright = [-8, -9, -8, -10];
  it("centres each range on its median, as wide as the take wandered", () => {
    const s = takeSpans(steadyDark, steadyBright);
    expect((s.dark.lo + s.dark.hi) / 2).toBeCloseTo(-20.5);
    expect(s.dark.hi - s.dark.lo).toBeCloseTo(spreadOf(steadyDark));
  });
  it("overlaps exactly when the takes were judged too uneven", () => {
    expect(takeSpans(wobblyDark, wobblyBright).overlaps).toBe(true);
    expect(takeSpans(steadyDark, steadyBright).overlaps).toBe(false);
    for (const [d, b] of [[wobblyDark, wobblyBright], [steadyDark, steadyBright]] as const) {
      expect(takeSpans(d, b).overlaps).toBe(confidenceOf(d, b) < 1);
    }
  });
});

describe("unmetChecks", () => {
  it("lists only what a take still needs", () => {
    const c = checkReading({ voiced: true, levelDb: -28, raw: null }, -30, true); // at distance, no brightness reading yet
    expect(unmetChecks(c)).toEqual(["resonance"]);
  });
  it("is empty when everything is met", () => {
    expect(unmetChecks(checkReading({ voiced: true, levelDb: -30, raw: -15 }, -30, true))).toEqual([]);
  });
  it("names voice and loudness first when nothing is heard", () => {
    expect(unmetChecks(checkReading({ voiced: false, levelDb: -90, raw: null }, null, true))).toEqual(["voice", "loud", "resonance"]);
  });
});
