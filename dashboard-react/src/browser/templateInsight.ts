// Ported from electron/src/templateInsight.ts -- same deterministic,
// zero-network insight logic, adapted to call dashboard-react's own
// zones.ts (whose zoneOf returns a Zone object, not just a name string).

import { PITCH_ZONES, F2_ZONES, HNR_ZONES, JITTER_ZONES, WEIGHT_ZONES, zoneOf, type Zone } from "../zones";
import type { Recording } from "../types";
import { t } from "../i18n";

function zoneName(zones: Zone[], v: number | null | undefined): string | null {
  return zoneOf(zones, v)?.name ?? null;
}

interface Signal {
  metric: string;
  good: boolean;
  priority: number;
  strengthText?: string;
  weaknessText?: string;
  tip?: string;
}

function buildSignals(r: Recording): Signal[] {
  const pitchZone = zoneName(PITCH_ZONES, r.pitch.mean_hz);
  const f2Zone = zoneName(F2_ZONES, r.formants.f2_hz);
  const hnrZone = zoneName(HNR_ZONES, r.voice_quality.hnr_db);
  const jitterZone = zoneName(JITTER_ZONES, r.voice_quality.jitter_pct);
  const weightZone = zoneName(WEIGHT_ZONES, r.weight?.h1a3c_db);
  const offsetSub = r.register?.offset_sub_pct;
  const phrasesLanded = r.register?.phrases_landed_pct;

  const signals: Signal[] = [];

  if (offsetSub !== null && offsetSub !== undefined) {
    signals.push({
      metric: t("phrase endings"),
      good: offsetSub < 20,
      priority: 1,
      strengthText: t("your phrase endings stayed in register nicely"),
      weaknessText: t("your voice tends to fall out of register right at the end of phrases"),
      tip: t("keep your pitch gently lifted through the very last word of each sentence — it's easy to let it drop once you're running out of breath, so try leaving a little air in reserve for the ending."),
    });
  } else if (phrasesLanded !== null && phrasesLanded !== undefined) {
    signals.push({
      metric: t("phrase endings"),
      good: phrasesLanded >= 70,
      priority: 1,
      strengthText: t("most of your phrase endings landed right in register"),
      weaknessText: t("phrase endings are where things slip most often"),
      tip: t("keep your pitch gently lifted through the very last word of each sentence, saving a little breath for the ending instead of trailing off."),
    });
  }

  if (jitterZone) {
    signals.push({
      metric: t("steadiness"),
      good: jitterZone === "steady",
      priority: 2,
      strengthText: t("your voice held steady, cycle to cycle"),
      weaknessText: t("your voice has some waver in it (jitter)"),
      tip: t("sustain a single vowel for about 10 seconds, aiming for one smooth, unwavering tone from start to finish."),
    });
  }

  if (weightZone) {
    signals.push({
      metric: t("vocal weight"),
      good: weightZone === "light",
      priority: 3,
      strengthText: t("your voice has a light, airy quality to it"),
      weaknessText: t("your voice is sitting on the heavier end right now"),
      tip: t('try a gentle "sigh" onset on your first few words — starting softer and letting volume build, rather than pushing from the chest.'),
    });
  }

  if (pitchZone) {
    signals.push({
      metric: t("pitch"),
      good: pitchZone === "fem",
      priority: 4,
      strengthText: t("your average pitch is comfortably in a feminine range"),
      weaknessText: t("your average pitch is sitting lower than your target range"),
      tip: t("hum gently upward into a slightly higher, lighter placement before you start speaking, then carry that same placement into your sentences."),
    });
  }

  if (f2Zone) {
    signals.push({
      metric: t("resonance"),
      good: f2Zone === "bright",
      priority: 5,
      strengthText: t("your resonance reads bright and forward"),
      weaknessText: t("your resonance is sitting deeper than your target range"),
      tip: t("try speaking with a slight smile — it naturally brightens resonance by shortening the vocal tract."),
    });
  }

  if (hnrZone) {
    signals.push({
      metric: t("clarity"),
      good: hnrZone === "clear",
      priority: 6,
      strengthText: t("your voice comes through clear, not breathy"),
      weaknessText: t("your voice reads a bit breathy right now"),
      tip: t("focus on a clean, definite onset for each word — start with a clear attack rather than easing in with extra air."),
    });
  }

  return signals;
}

export function generateTemplateInsight(
  r: Recording,
): { summary: string; strengths: string[]; focus_area: string; tip: string } {
  const signals = buildSignals(r);
  const strengths = signals.filter((s) => s.good && s.strengthText).map((s) => s.strengthText!);
  const weaknesses = signals
    .filter((s) => !s.good && s.weaknessText)
    .sort((a, b) => a.priority - b.priority);

  const topWeakness = weaknesses[0];
  const strengthsList = strengths.slice(0, 3);
  const summaryOpening = r.label ? t("Take #{id} (\"{label}\") — here's what the numbers show.", { id: r.id, label: r.label }) : t("Take #{id} — here's what the numbers show.", { id: r.id });

  let summary: string;
  let focusArea: string;
  let tip: string;

  if (topWeakness) {
    const strengthClause = strengthsList.length
      ? t("The strongest part of this take: {strength}.", { strength: strengthsList[0] })
      : t("There's a solid foundation to build on here.");
    summary = t("{opening} {clause} The clearest place to focus next is {metric} — {weakness}, and that's the single most doable thing to work on from this take.", { opening: summaryOpening, clause: strengthClause, metric: topWeakness.metric, weakness: topWeakness.weaknessText ?? "" });
    focusArea = t("{metric}: {weakness}.", { metric: topWeakness.metric.charAt(0).toUpperCase() + topWeakness.metric.slice(1), weakness: topWeakness.weaknessText ?? "" });
    tip = topWeakness.tip ?? t("Keep practicing with the same passage so your takes stay comparable over time.");
  } else {
    summary = t("{opening} Every metric on this take is landing where you want it — {strengths}. Nothing here needs urgent attention; the best next step is just banking more takes so you can watch the trend hold steady.", { opening: summaryOpening, strengths: strengthsList.slice(0, 2).join(t(" and ")) || t("everything's tracking well") });
    focusArea = t("Consistency across takes — nothing here needs fixing, just keep practicing to lock it in.");
    tip = t("Record a few more takes of the same passage over the next week so you can see this consistency on the Trends chart, not just in one snapshot.");
  }

  if (strengthsList.length === 0) {
    strengthsList.push(t("you showed up and recorded a take — that's the part that actually moves the needle over time."));
  }

  return { summary, strengths: strengthsList, focus_area: focusArea, tip };
}
