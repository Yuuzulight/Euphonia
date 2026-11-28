import { describe, expect, it } from "vitest";
import { ema } from "./smooth";

describe("ema", () => {
  it("resets on null next", () => expect(ema(0.5, null, 0.3)).toBeNull());
  it("returns next when no prev", () => expect(ema(null, 0.8, 0.3)).toBe(0.8));
  it("blends", () => expect(ema(0, 1, 0.3)).toBeCloseTo(0.3));
});
