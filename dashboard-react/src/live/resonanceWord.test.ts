import { describe, expect, it } from "vitest";
import { levelFraction, resonanceWord, tractView } from "./readout";

describe("resonanceWord", () => {
  it("says nothing when there is no voice", () => expect(resonanceWord(null)).toBe("none"));
  it("reads below 0.4 as toward dark", () => {
    expect(resonanceWord(0)).toBe("toward-dark");
    expect(resonanceWord(0.39)).toBe("toward-dark");
  });
  it("keeps 0.4 to 0.6 inclusive in the middle", () => {
    expect(resonanceWord(0.4)).toBe("middle");
    expect(resonanceWord(0.5)).toBe("middle");
    expect(resonanceWord(0.6)).toBe("middle");
  });
  it("reads above 0.6 as toward bright", () => {
    expect(resonanceWord(0.61)).toBe("toward-bright");
    expect(resonanceWord(1)).toBe("toward-bright");
  });
});

import { resonanceLabel } from "./readout";
describe("resonanceLabel", () => {
  it("gives the on-screen English text for each reading", () => {
    expect(resonanceLabel(0.2)).toBe("toward dark");
    expect(resonanceLabel(0.5)).toBe("in the middle");
    expect(resonanceLabel(0.8)).toBe("toward bright");
    expect(resonanceLabel(null)).toBe("no voice detected");
  });
});

describe("levelFraction", () => {
  it("maps the meter range -70..0 dB onto 0..1", () => {
    expect(levelFraction(-70)).toBe(0);
    expect(levelFraction(-35)).toBe(0.5);
    expect(levelFraction(0)).toBe(1);
  });
  it("clamps readings outside the meter", () => {
    expect(levelFraction(-120)).toBe(0);
    expect(levelFraction(6)).toBe(1);
  });
});

describe("tractView", () => {
  it("shows the sketch that matches the reading", () => {
    expect(tractView(0.2)).toBe("dark");
    expect(tractView(0.8)).toBe("bright");
  });
  it("shows both sketches (undefined) in the middle or with no voice", () => {
    expect(tractView(0.5)).toBeUndefined();
    expect(tractView(null)).toBeUndefined();
  });
});
