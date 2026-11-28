import { expect, test } from "vitest";
import { REST_AFTER_MS, shouldRest } from "./restTimer";

test("before the limit", () => expect(shouldRest(REST_AFTER_MS - 1)).toBe(false));
test("at the limit", () => expect(shouldRest(REST_AFTER_MS)).toBe(true));
test("zero", () => expect(shouldRest(0)).toBe(false));
