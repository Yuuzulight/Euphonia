import { useEffect, useReducer, useState } from "react";
import type { Recording, ReferenceVoice } from "../types";
import type { ReferenceTarget } from "../vg-bridge";
import { fmt } from "../zones";
import { StatCard } from "./StatCard";
import { StarDiagram } from "./StarDiagram";
import { PhraseMatch } from "./PhraseMatch";
import { confirmReducer } from "../lib/deleteConfirm";
import { t } from "../i18n";

const formantLine = (f: (number | null)[]) =>
  t("F1 {first} · F2 {second} · F3 ≈ {third} (rough) Hz", { first: fmt(f[0]), second: fmt(f[1]), third: fmt(f[2]) });

export function ReferenceImport({
  latest,
  references = [],
  onRecordingChange,
  onSaved,
}: {
  latest: Recording | null;
  references?: ReferenceVoice[];
  onRecordingChange?: (id: string, recording: boolean) => void;
  onSaved?: () => void;
}) {
  const vc = window.euphonia.vc;
  const [targets, setTargets] = useState<ReferenceTarget[]>([]);
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const [confirm, dispatch] = useReducer(confirmReducer, { phase: "idle" });
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [busyIds, setBusyIds] = useState<ReadonlySet<string>>(new Set());
  const setTargetBusy = (id: string, b: boolean) =>
    setBusyIds((prev) => {
      if (prev.has(id) === b) return prev;
      const next = new Set(prev);
      if (b) next.add(id);
      else next.delete(id);
      return next;
    });

  const reload = () => vc?.listTargets().then(setTargets).catch(() => setTargets([]));
  useEffect(() => {
    reload();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (confirm.phase !== "confirming") return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && dispatch({ type: "cancel" });
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [confirm.phase]);

  useEffect(() => {
    for (const id of busyIds) dispatch({ type: "busy", id });
  }, [busyIds]);

  if (!vc) {
    return <p className="cap">{t("Reference targets are in the desktop app only for now.")}</p>;
  }

  async function importClip() {
    if (!(await vc!.pickAudio())) return;
    setBusy(true);
    setMessage(null);
    try {
      await vc!.run(["reference", "--label", label.trim() || "reference"]);
      setLabel("");
      await reload();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function removeTarget(id: string) {
    if (busyIds.has(id)) return;
    dispatch({ type: "confirm" });
    let failed = false;
    try {
      failed = !(await vc!.deleteTarget(id));
    } catch {
      failed = true;
    }
    setDeleteError(failed ? t("Couldn't delete that reference — its clip may be in use. Try again in a moment.") : null);
    dispatch({ type: "done" });
    await reload();
  }

  return (
    <>
      <p className="cap">
        {t("Import a clip of a sound you'd like to explore. These numbers are a compass beside your own baseline, not a verdict.")}
      </p>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "8px 0 16px" }}>
        <input
          type="text"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder={t("name this target (e.g. bright 'ah')")}
          aria-label={t("Reference target name")}
          maxLength={80}
        />
        <button className="text-btn" disabled={busy} onClick={importClip}>
          {busy ? t("Listening…") : t("Import reference clip")}
        </button>
      </div>
      {message && <p className="cap">{t("Couldn't use that clip: {message}", { message })}</p>}
      {deleteError && <p className="cap" role="alert">{deleteError}</p>}
      {targets.length === 0 && !message && (
        <p className="cap">{t("No reference targets yet — pick a short clip with a steady voiced sound.")}</p>
      )}
      <div className="stat-grid">
        {targets.map((tg) => (
          <div key={tg.id} style={{ display: "contents" }}>
            <StatCard
              title={t("Target: {label}", { label: tg.label })}
              value={tg.f0_median}
              unit="Hz"
              sub={t("typical range (p10–p90) {low}–{high} Hz · {formants}", { low: fmt(tg.f0_p10), high: fmt(tg.f0_p90), formants: formantLine([tg.f1, tg.f2, tg.f3]) })}
            />
            <StatCard
              title={t("Your latest take")}
              value={latest?.pitch.median_hz}
              unit="Hz"
              sub={
                latest
                  ? t("min–max {low}–{high} Hz · {formants}", {
                      low: fmt(latest.pitch.min_hz),
                      high: fmt(latest.pitch.max_hz),
                      formants: formantLine([latest.formants.f1_hz, latest.formants.f2_hz, latest.formants.f3_hz]),
                    })
                  : t("record a take to see it here")
              }
            />
            {/* a target only measures pitch and F2, so the other axes show "no data" */}
            <div style={{ gridColumn: "1 / -1" }}>
              <StarDiagram values={{ pitch: tg.f0_median, f2: tg.f2, weight: null, hnr: null, jitter: null, melody: null, landed: null }} refs={references} />
            </div>
          </div>
        ))}
      </div>
      {targets.map((tg) => (
        <div key={tg.id}>
          <PhraseMatch target={tg} onRecordingChange={onRecordingChange} onSaved={onSaved} onBusyChange={setTargetBusy} />
          {confirm.phase !== "idle" && confirm.id === tg.id ? (
            <div role="group" aria-label={t("Confirm deleting reference {label}", { label: tg.label })} style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <span>{t("Delete this reference and its copied clip? This can't be undone.")}</span>
              <button className="text-btn" disabled={confirm.phase === "deleting" || busyIds.has(tg.id)} onClick={() => removeTarget(tg.id)}>
                {t("Delete")}
              </button>
              <button className="text-btn" autoFocus disabled={confirm.phase === "deleting"} onClick={() => dispatch({ type: "cancel" })}>
                {t("Keep")}
              </button>
            </div>
          ) : (
            <button
              className="text-btn"
              aria-label={t("Delete reference {label}", { label: tg.label })}
              disabled={busyIds.has(tg.id) || confirm.phase === "deleting"}
              onClick={() => {
                setDeleteError(null);
                dispatch({ type: "ask", id: tg.id });
              }}
            >
              {t("Delete")}
            </button>
          )}
        </div>
      ))}
    </>
  );
}
