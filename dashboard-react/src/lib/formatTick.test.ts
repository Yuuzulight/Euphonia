import { expect, test } from "vitest";
import { formatTick } from "./formatTick";

test("narrow range uses one decimal", () => {
  expect(formatTick(0.64, 3)).toBe("0.6");
  expect(formatTick(1.4, 3)).toBe("1.4");
});
test("wide range uses whole numbers", () => {
  expect(formatTick(42.6, 100)).toBe("43");
});
test("zero and negatives", () => {
  expect(formatTick(0, 3)).toBe("0.0");
  expect(formatTick(-0.04, 3)).toBe("0.0");
  expect(formatTick(-1.26, 3)).toBe("-1.3");
  expect(formatTick(-0.2, 100)).toBe("0");
  expect(formatTick(-7.4, 100)).toBe("-7");
});
