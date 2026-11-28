import { describe, expect, it } from "vitest";
import { midiToHz, scheduleTones } from "./pitchTone";

describe("midiToHz", () => {
  it("maps A4 and middle C", () => {
    expect(midiToHz(69)).toBe(440);
    expect(midiToHz(60)).toBeCloseTo(261.63, 2);
    expect(midiToHz(81)).toBeCloseTo(880, 6);
  });
});

describe("scheduleTones", () => {
  it("keeps rests: offsets are relative to the first note", () => {
    const t = scheduleTones([
      { start_s: 2, dur_s: 1, midi: 69 },
      { start_s: 4, dur_s: 0.5, midi: 81 },
    ]);
    expect(t).toEqual([
      { startS: 0, durS: 1, hz: 440 },
      { startS: 2, durS: 0.5, hz: 880 },
    ]);
  });
  it("skips invalid notes", () => {
    const t = scheduleTones([
      { start_s: 0, dur_s: -1, midi: 60 },
      { start_s: 0, dur_s: 0, midi: 60 },
      { start_s: NaN, dur_s: 1, midi: 60 },
      { start_s: -1, dur_s: 1, midi: 60 },
      { start_s: 1, dur_s: 1, midi: 69 },
    ]);
    expect(t).toEqual([{ startS: 0, durS: 1, hz: 440 }]);
    expect(scheduleTones([])).toEqual([]);
  });
});
