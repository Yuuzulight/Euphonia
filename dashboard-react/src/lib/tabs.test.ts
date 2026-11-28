import { expect, test } from "vitest";
import { parseTab } from "./tabs";

test.each(["today", "live", "lessons", "takes", "progress"])("accepts %s", (id) =>
  expect(parseTab(id)).toBe(id));
test("null falls back to today", () => expect(parseTab(null)).toBe("today"));
test("unknown falls back to today", () => expect(parseTab("nonsense")).toBe("today"));

import { canSwitch } from "./tabs";
test("canSwitch: free when unlocked", () => expect(canSwitch(false, "takes", "live")).toBe(true));
test("canSwitch: blocked when locked", () => expect(canSwitch(true, "takes", "live")).toBe(false));
test("canSwitch: same tab ok when locked", () => expect(canSwitch(true, "takes", "takes")).toBe(true));
