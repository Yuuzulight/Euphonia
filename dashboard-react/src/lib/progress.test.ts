import { expect, test } from "vitest";
import { deleteOutcomeMessage, describeTransposition, formatDate, headline, progressSeries } from "./progress";
import type { Session } from "../vg-bridge";

const sing = (id: string, date: string, hits: number | null, voiced: number | null): Session => ({
  id,
  date,
  kind: "sing",
  label: "m",
  hits,
  voiced,
});
const match = (id: string, date: string, e: number | null): Session => ({
  id,
  date,
  kind: "match",
  label: "t",
  shape_error_semitones: e,
});

// Newest first, as listSessions returns them.
test("progressSeries is oldest first with fractions, skipping voiced 0/null", () => {
  const s = [
    sing("3", "2026-03", 6, 8),
    sing("2", "2026-02", 0, 0),
    sing("1b", "2026-01b", 1, null),
    match("x", "2026-01c", 1),
    sing("1", "2026-01", 2, 4),
  ];
  expect(progressSeries(s, "sing")).toEqual([
    { date: "2026-01", value: 0.5 },
    { date: "2026-03", value: 0.75 },
  ]);
});

test("progressSeries match skips null shape error", () => {
  const s = [match("2", "d2", null), match("1", "d1", 1.5)];
  expect(progressSeries(s, "match")).toEqual([{ date: "d1", value: 1.5 }]);
});

test("headline with 0 and 1 sessions", () => {
  expect(headline([], "sing")).toBe("No results yet — record a take to start your progress.");
  expect(headline([sing("1", "d", 1, 2)], "sing")).toBe(
    "First result saved — your trend appears after your next take.",
  );
  // two sessions but only one usable value
  expect(headline([sing("2", "d", 0, 0), sing("1", "d", 1, 2)], "sing")).toBe(
    "First result saved — your trend appears after your next take.",
  );
});

test("headline sing: steadier / same / lower", () => {
  const base = [sing("1", "d1", 4, 8), sing("2", "d2", 4, 8)]; // 0.5, 0.5 (oldest first)
  const newest = (h: number) => [sing("3", "d3", h, 8), ...base.slice().reverse()];
  expect(headline(newest(6), "sing")).toBe("a bit steadier than your earlier takes");
  expect(headline(newest(4), "sing")).toBe("about the same as your earlier takes");
  expect(headline(newest(2), "sing")).toBe(
    "a little lower than your usual today, that happens — notes are a compass, not a grade",
  );
});

test("headline sing uses the median of earlier values", () => {
  // earlier: 0.0, 1.0, 0.5 -> median 0.5; latest 0.5 -> same
  const s = [sing("4", "d4", 4, 8), sing("3", "d3", 4, 8), sing("2", "d2", 8, 8), sing("1", "d1", 0, 8)];
  expect(headline(s, "sing")).toBe("about the same as your earlier takes");
});

test("headline match: closer / same / further", () => {
  const s = (latest: number) => [match("3", "d3", latest), match("2", "d2", 2), match("1", "d1", 2)];
  expect(headline(s(1.5), "match")).toBe("closer to the reference than your earlier takes");
  expect(headline(s(2.1), "match")).toBe("about as close as your earlier takes");
  expect(headline(s(2.5), "match")).toBe("a little further today — try the phrase once more");
});

test("describeTransposition", () => {
  expect(describeTransposition(300)).toBe("about 3 semitones higher than written");
  expect(describeTransposition(-300)).toBe("about 3 semitones lower than written");
  expect(describeTransposition(-100)).toBe("about 1 semitone lower than written");
  expect(describeTransposition(60)).toBe("about 1 semitone higher than written");
  expect(describeTransposition(20)).toBe("right on the written pitch");
  expect(describeTransposition(-49)).toBe("right on the written pitch");
  expect(describeTransposition(null)).toBe("");
  expect(describeTransposition(-1200)).toBe("about 12 semitones lower than written");
});

test("formatDate takes the locale and survives bad input", () => {
  expect(formatDate("2026-11-18T12:00:00Z", "en-US")).toMatch(/2026/);
  expect(formatDate("not a date", "en-US")).toBe("not a date");
});

test("deleteOutcomeMessage", () => {
  expect(deleteOutcomeMessage("one", true, 3)).toBeNull();
  expect(deleteOutcomeMessage("one", false, 3)).toMatch(/Couldn't delete that result/);
  expect(deleteOutcomeMessage("all", 3, 3)).toBeNull();
  expect(deleteOutcomeMessage("all", 1, 3)).toBe("Some results could not be deleted.");
  expect(deleteOutcomeMessage("all", 0, 0)).toBeNull();
});

import { safeLabel } from "./progress";
test("safeLabel trims, truncates to 80, falls back", () => {
  expect(safeLabel("  hi  ")).toBe("hi");
  expect(safeLabel("x".repeat(100))).toHaveLength(80);
  expect(safeLabel("   ")).toBe("Untitled");
});
