import { describe, expect, it } from "vitest";
import { engineBadgeText } from "./engineBadge";

describe("engineBadgeText", () => {
  it("hides the badge once the engine is ready", () => expect(engineBadgeText("ready")).toBeNull());
  it("says it is loading while idle or loading", () => {
    expect(engineBadgeText("idle")).toContain("loading");
    expect(engineBadgeText("loading")).toContain("loading");
  });
  it("warns when the engine failed", () => expect(engineBadgeText("error")).toContain("failed"));
});
