import { describe, expect, it } from "vitest";
import { setActive } from "./activeSet";

describe("setActive", () => {
  it("any active recorder keeps running; the last one off clears it", () => {
    let s: ReadonlySet<string> = new Set();
    s = setActive(s, "a", true);
    s = setActive(s, "b", true);
    s = setActive(s, "a", false); // a stale false from one never hides the other
    expect(s.size).toBe(1);
    s = setActive(s, "b", false);
    expect(s.size).toBe(0);
  });
  it("is idempotent and returns the same set when unchanged", () => {
    const s = setActive(new Set(), "a", true);
    expect(setActive(s, "a", true)).toBe(s);
    expect(setActive(s, "z", false)).toBe(s);
  });
});
