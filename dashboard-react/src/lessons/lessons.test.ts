import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { LESSONS, PITCH_BAND_HZ, loadDone, nextLesson, saveDone } from "./lessons";

const ALLOWED = [
  "https://rentry.co/Lsguide",
  "https://selenearchive.github.io/",
  "https://selenearchive.github.io/guide",
];

describe("lesson data", () => {
  it("has 12 entries with ids 1..12", () => {
    expect(LESSONS.map((l) => l.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });
  it("only lessons 2,3,4,6 have a drill", () => {
    expect(LESSONS.filter((l) => l.drill).map((l) => l.id)).toEqual([2, 3, 4, 6]);
  });
  it("every link url is allowed", () => {
    for (const l of LESSONS) for (const k of l.links) expect(ALLOWED).toContain(k.url);
  });
  it("never mentions swallow", () => {
    expect(JSON.stringify(LESSONS).toLowerCase()).not.toContain("swallow");
  });
  it("lessons 2,3,4,6 carry the safety text", () => {
    for (const l of LESSONS.filter((x) => x.drill)) expect(l.safety).toBeTruthy();
  });
  it("pitch band is F3-F4", () => {
    expect(PITCH_BAND_HZ).toEqual([174.6, 349.2]);
  });
});

describe("nextLesson", () => {
  it("picks lowest not done", () => {
    expect(nextLesson(new Set()).id).toBe(1);
    expect(nextLesson(new Set([2])).id).toBe(1);
    expect(nextLesson(new Set([1, 2])).id).toBe(3);
    expect(nextLesson(new Set(LESSONS.map((l) => l.id))).id).toBe(12);
  });
});

describe("done-state storage", () => {
  const g = globalThis as { localStorage?: unknown };
  let saved: unknown;
  let store: Record<string, string>;
  beforeEach(() => {
    saved = g.localStorage;
    store = {};
    g.localStorage = {
      getItem: (k: string) => (k in store ? store[k] : null),
      setItem: (k: string, v: string) => void (store[k] = v),
    };
  });
  afterEach(() => {
    g.localStorage = saved;
  });

  it("returns empty set on corrupt or missing data", () => {
    expect(loadDone().size).toBe(0);
    store["vc:lessonsDone"] = "{not json";
    expect(loadDone().size).toBe(0);
    store["vc:lessonsDone"] = '"x"';
    expect(loadDone().size).toBe(0);
  });
  it("round-trips", () => {
    saveDone(new Set([3, 1]));
    expect([...loadDone()].sort((a, b) => a - b)).toEqual([1, 3]);
  });
  it("survives storage that throws", () => {
    const boom = () => {
      throw new Error("denied");
    };
    g.localStorage = { getItem: boom, setItem: boom };
    expect(loadDone().size).toBe(0);
    expect(() => saveDone(new Set([1]))).not.toThrow();
  });
});
