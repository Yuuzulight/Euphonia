import { describe, expect, it } from "vitest";
import { resolveDeviceId } from "./inputDevices";
import { dropoutMessage, partialTake } from "./partialTake";

describe("resolveDeviceId", () => {
  const devs = [{ deviceId: "a" }, { deviceId: "b" }];
  it("keeps a saved id that is still present", () => expect(resolveDeviceId("b", devs)).toBe("b"));
  it("drops a missing id", () => expect(resolveDeviceId("z", devs)).toBeUndefined());
  it("no saved id means system default", () => expect(resolveDeviceId(null, devs)).toBeUndefined());
});

describe("partialTake", () => {
  it("keeps takes of 1 s or more", () => expect(partialTake(1000)).toEqual({ keep: true, seconds: 1 }));
  it("drops shorter takes", () => expect(partialTake(999)).toEqual({ keep: false, seconds: 0 }));
  it("floors seconds", () => expect(partialTake(4900).seconds).toBe(4));
});

describe("dropoutMessage", () => {
  it("reports kept seconds", () =>
    expect(dropoutMessage({ seconds: 4 })).toBe("Headset disconnected — kept 4 seconds of your take"));
  it("singular", () => expect(dropoutMessage({ seconds: 1 })).toContain("kept 1 second of"));
  it("too short", () => expect(dropoutMessage({ seconds: 0 })).toContain("too short"));
});
