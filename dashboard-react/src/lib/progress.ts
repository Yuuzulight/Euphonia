import type { Session, SessionInput } from "../vg-bridge";
import { t } from "../i18n";

export type Kind = "sing" | "match";

// Sessions arrive newest first (vc.listSessions); the series is oldest first.
export function progressSeries(sessions: Session[], kind: Kind): { date: string; value: number }[] {
  const out: { date: string; value: number }[] = [];
  for (const s of sessions) {
    if (s.kind !== kind) continue;
    let value: number | null | undefined;
    if (kind === "sing") {
      value = s.voiced && s.hits != null ? s.hits / s.voiced : null;
    } else {
      value = s.shape_error_semitones;
    }
    if (value != null && Number.isFinite(value)) out.push({ date: s.date, value });
  }
  return out.reverse();
}

const median = (xs: number[]) => {
  const a = [...xs].sort((p, q) => p - q);
  const m = a.length >> 1;
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
};

export function headline(sessions: Session[], kind: Kind): string {
  const vals = progressSeries(sessions, kind).map((p) => p.value);
  if (vals.length === 0 && sessions.length === 0) {
    return t("No results yet — record a take to start your progress.");
  }
  if (vals.length < 2) return t("First result saved — your trend appears after your next take.");
  const latest = vals[vals.length - 1];
  const diff = latest - median(vals.slice(0, -1));
  if (kind === "sing") {
    if (diff > 0.05) return t("a bit steadier than your earlier takes");
    if (diff >= -0.05) return t("about the same as your earlier takes");
    return t("a little lower than your usual today, that happens — notes are a compass, not a grade");
  }
  if (diff < -0.2) return t("closer to the reference than your earlier takes");
  if (diff <= 0.2) return t("about as close as your earlier takes");
  return t("a little further today — try the phrase once more");
}

export function describeTransposition(cents: number | null): string {
  if (cents === null || !Number.isFinite(cents)) return "";
  if (Math.abs(cents) < 50) return t("right on the written pitch");
  const n = Math.max(1, Math.round(Math.abs(cents) / 100));
  const up = cents > 0;
  if (n === 1) return up ? t("about 1 semitone higher than written") : t("about 1 semitone lower than written");
  return up ? t("about {n} semitones higher than written", { n }) : t("about {n} semitones lower than written", { n });
}

// Main reports a failed delete by returning false / a short count, not by throwing.
export function deleteOutcomeMessage(kind: "one" | "all", result: boolean | number, listedCount: number): string | null {
  if (kind === "one") return result === true ? null : t("Couldn't delete that result — it may be in use. Try again in a moment.");
  return typeof result === "number" && result >= listedCount ? null : t("Some results could not be deleted.");
}

export function formatDate(iso: string, locale?: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" });
}

// Main rejects labels over 80 chars; v1 targets may be longer or empty.
export const safeLabel = (label: string): string => label.trim().slice(0, 80) || "Untitled";

// Auto-save a scored take. Returns null on success or a readable error; never throws.
export async function saveTake(input: SessionInput): Promise<string | null> {
  try {
    const r = await window.euphonia.vc!.saveSession({ ...input, label: safeLabel(input.label) });
    return "error" in r ? r.error : null;
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
}
