import { describe, expect, it } from "vitest";
import { translate } from "./index";

const dict = { Stop: "Detener", "Saved {n} notes": "Se guardaron {n} notas" };

describe("translate", () => {
  it("English returns the key itself", () => expect(translate(dict, "en", "Stop")).toBe("Stop"));
  it("Spanish looks the key up", () => expect(translate(dict, "es", "Stop")).toBe("Detener"));
  it("a missing Spanish key falls back to English", () => expect(translate(dict, "es", "Redo")).toBe("Redo"));
  it("fills {name} placeholders in either language", () => {
    expect(translate(dict, "es", "Saved {n} notes", { n: 3 })).toBe("Se guardaron 3 notas");
    expect(translate(dict, "en", "Saved {n} notes", { n: 3 })).toBe("Saved 3 notes");
  });
  it("leaves an unknown placeholder untouched", () => expect(translate({}, "en", "Hi {who}", { x: 1 })).toBe("Hi {who}"));
});
