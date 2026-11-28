import { expect, test } from "vitest";
import { scrollOffsetPx } from "./scroll";

test("starts at 0", () => expect(scrollOffsetPx(0, 120, 100, 1000, 400)).toBe(0));
test("halfway through reading is halfway through scrollable height", () =>
  expect(scrollOffsetPx(25000, 120, 100, 1000, 400)).toBeCloseTo(300)); // 100 words at 120wpm = 50s
test("clamps at end", () => expect(scrollOffsetPx(999999, 120, 100, 1000, 400)).toBe(600));
test("zero wpm does not divide by zero", () => expect(scrollOffsetPx(5000, 0, 100, 1000, 400)).toBe(0));
test("short text never scrolls", () => expect(scrollOffsetPx(5000, 120, 10, 300, 400)).toBe(0));
test("negative or NaN inputs give 0", () => {
  expect(scrollOffsetPx(-5, 120, 100, 1000, 400)).toBe(0);
  expect(scrollOffsetPx(NaN, 120, 100, 1000, 400)).toBe(0);
  expect(scrollOffsetPx(5000, -120, 100, 1000, 400)).toBe(0);
  expect(scrollOffsetPx(5000, 120, NaN, 1000, 400)).toBe(0);
});
