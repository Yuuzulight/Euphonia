import { describe, expect, it } from "vitest";

// Illustration art (icons, emoji sketches) keeps its own fixed palette; everything else uses theme tokens.
const ART = /\/(icons|emojiMap)\.tsx$/;
const sources = import.meta.glob(
  ["../components/**/*.{tsx,css}", "../styles/**/*.css", "!../styles/01-base-and-themes.css"],
  { query: "?raw", import: "default", eager: true },
) as Record<string, string>;
const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");

describe("component colours come from theme tokens", () => {
  it("finds the component files", () => expect(Object.keys(sources).length).toBeGreaterThan(20));
  it("includes screen styles", () => expect(sources).toHaveProperty(["../styles/09-screens.css"]));
  for (const [path, text] of Object.entries(sources)) {
    if (ART.test(path)) continue;
    it(`${path.split("/").pop()} has no raw hex colour`, () => {
      expect(text.length, "file was read as empty (CSS not processed?)").toBeGreaterThan(0);
      expect(stripComments(text).match(/#[0-9a-fA-F]{3,8}\b/g) ?? []).toEqual([]);
    });
  }
});
