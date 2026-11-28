import type { MapGoal } from "../live/mapGeometry";
import { t } from "../i18n";
import type { DrillStep } from "./drillRunner";
import { PITCH_BAND_HZ, type DrillKind } from "./lessons";

const CAP_HZ = 349.2;
const DARK: [number, number] = [0, 0.35];
const BRIGHT: [number, number] = [0.65, 1];

interface Drill {
  steps: DrillStep[];
  rounds: number;
}

const STEPPED: Partial<Record<DrillKind, Drill>> = {
  darkBright: {
    rounds: 3,
    steps: [
      { instruction: t("Hold one comfortable note and say a dark ooo"), xBand: DARK, holdMs: 2000 },
      { instruction: t("Keep the same note and move to a bright eee"), xBand: BRIGHT, holdPitch: true, holdMs: 2000 },
    ],
  },
  pitchSteps: {
    rounds: 3,
    steps: [{ instruction: t("Hold a note inside the F3 to F4 band"), pitchBand: PITCH_BAND_HZ, capHz: CAP_HZ, holdMs: 3000 }],
  },
  whisperSlide: {
    rounds: 3,
    steps: [
      { instruction: t("Whisper uh (dark)"), xBand: DARK, holdMs: 1500 },
      { instruction: t("Slide to eh (bright)"), xBand: BRIGHT, holdMs: 1500 },
    ],
  },
};

/** Ordered steps and rounds for guided drills; null for single-goal drills. */
export function drillSteps(kind: DrillKind): Drill | null {
  return STEPPED[kind] ?? null;
}

/** The map goal of one step. */
export function stepGoal(s: DrillStep): MapGoal {
  return { pitchBand: s.pitchBand, xBand: s.xBand, capHz: s.capHz };
}

export function drillGoal(kind: DrillKind): { goal: MapGoal; xOnly: boolean } {
  const first = STEPPED[kind]?.steps[0];
  const xOnly = kind === "whisperSlide";
  if (first) return { goal: stepGoal(first), xOnly };
  return { goal: { pitchBand: PITCH_BAND_HZ, capHz: CAP_HZ }, xOnly: false }; // intonation
}
