import { expect, test } from "vitest";
import { PITCH_BAND_HZ } from "./lessons";
import { drillGoal, drillSteps } from "./drillGoals";

test("pitchSteps", () => {
  expect(drillGoal("pitchSteps")).toEqual({ goal: { pitchBand: PITCH_BAND_HZ, capHz: 349.2 }, xOnly: false });
  expect(drillSteps("pitchSteps")).toMatchObject({ rounds: 3, steps: [{ holdMs: 3000 }] });
});
test("darkBright", () => {
  expect(drillGoal("darkBright")).toEqual({ goal: { xBand: [0, 0.35] }, xOnly: false });
  const d = drillSteps("darkBright")!;
  expect(d.rounds).toBe(3);
  expect(d.steps.map((s) => [s.xBand, s.holdPitch ?? false, s.holdMs])).toEqual([
    [[0, 0.35], false, 2000],
    [[0.65, 1], true, 2000],
  ]);
});
test("whisperSlide is x only", () => {
  expect(drillGoal("whisperSlide")).toEqual({ goal: { xBand: [0, 0.35] }, xOnly: true });
  expect(drillSteps("whisperSlide")!.steps.map((s) => [s.xBand, s.holdMs])).toEqual([
    [[0, 0.35], 1500],
    [[0.65, 1], 1500],
  ]);
});
test("intonation stays a single goal", () => {
  expect(drillGoal("intonation")).toEqual({ goal: { pitchBand: PITCH_BAND_HZ, capHz: 349.2 }, xOnly: false });
  expect(drillSteps("intonation")).toBeNull();
});
