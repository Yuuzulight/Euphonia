import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useRecorder } from "../audio/useRecorder";
import { dropoutMessage } from "../audio/partialTake";
import { blobToBase64, type MatchResult, type ReferenceTarget } from "../vg-bridge";
import type { RecordingDetail } from "../types";
import { ContourChart } from "./ContourChart";
import { fileNameOf } from "../fileName";
import { saveTake } from "../lib/progress";
import { t } from "../i18n";

const hzAt = (target: ReferenceTarget, st: number) => target.f0_median * 2 ** (st / 12);

function offsetWords(offset: number): string {
  if (Math.abs(offset) < 0.5) return t("about the same register as the reference");
  const n = Math.max(1, Math.round(Math.abs(offset)));
  const low = offset < 0;
  if (n === 1) return low ? t("about 1 semitone lower than the reference") : t("about 1 semitone higher than the reference");
  return low ? t("about {n} semitones lower than the reference", { n }) : t("about {n} semitones higher than the reference", { n });
}

// Hear a saved reference, sing the phrase, and see the two contours together.
export function PhraseMatch({
  target,
  onRecordingChange,
  onSaved,
  onBusyChange,
}: {
  target: ReferenceTarget;
  onRecordingChange?: (id: string, recording: boolean) => void;
  onSaved?: () => void;
  onBusyChange?: (targetId: string, busy: boolean) => void; // recording or scoring
}) {
  const vc = window.euphonia.vc!;
  const rec = useRecorder();
  const stopping = useRef(false);
  const [state, setState] = useState<"idle" | "recording" | "scoring">("idle");
  const [result, setResult] = useState<MatchResult | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [saveNote, setSaveNote] = useState<string | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const id = useId();
  useEffect(() => {
    onRecordingChange?.(id, state === "recording");
    return () => onRecordingChange?.(id, false); // also covers unmount mid-recording
  }, [state]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    onBusyChange?.(target.id, state !== "idle");
    return () => onBusyChange?.(target.id, false);
  }, [state]); // eslint-disable-line react-hooks/exhaustive-deps

  // Release the clip on unmount or when a delete is pending, so it can be removed.
  const stopAudio = () => {
    audio.current?.pause();
    audio.current = null;
  };
  useEffect(() => stopAudio, []);
  useEffect(() => {
    if (state !== "idle") stopAudio();
  }, [state]);

  function hear() {
    stopAudio();
    // Served by the app:// protocol from the reference-targets folder (file name only).
    const file = fileNameOf(target.source_path);
    audio.current = new Audio(`app://dashboard/reference-targets/${encodeURIComponent(file)}`);
    audio.current.play().catch((e) => setMessage(t("Couldn't play the reference: {error}", { error: String(e) })));
  }

  async function start() {
    stopping.current = false;
    setMessage(null);
    setNote(null);
    setResult(null);
    setSaveNote(null);
    try {
      await rec.start();
      setState("recording");
    } catch (e) {
      setMessage(t("Couldn't open the microphone: {error}", { error: e instanceof Error ? e.message : String(e) }));
    }
  }

  // Headset dropped mid-take: finish through the normal stop path.
  useEffect(() => {
    if (rec.dropout && state === "recording") stop();
  }, [rec.dropout]); // eslint-disable-line react-hooks/exhaustive-deps

  async function stop() {
    if (stopping.current) return; // dropout effect and Stop click can race
    stopping.current = true;
    const blob = await rec.stop();
    if (!blob) {
      setNote(t("Nothing was recorded — try again"));
      setState("idle");
      return;
    }
    setState("scoring");
    try {
      const token = await vc.setTake(await blobToBase64(blob), blob.type);
      const r = (await vc.run(["match", "--target", target.id], token)) as MatchResult;
      setResult(r);
      const err = await saveTake({
        kind: "match",
        label: target.label,
        offset_semitones: r.offset_semitones,
        shape_error_semitones: r.shape_error_semitones,
      });
      setSaveNote(err ? t("Couldn't save this result: {error}", { error: err }) : t("Saved to your progress"));
      if (!err) onSaved?.();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
    } finally {
      setState("idle");
    }
  }

  const chart = useMemo(() => {
    if (!result) return null;
    const n = result.contour_st.length;
    const detail: RecordingDetail = {
      register_floor_hz: 0,
      semitone_ref_hz: target.f0_median,
      duration_s: 1,
      time_step: 1 / Math.max(n, 1),
      frames: {
        t: result.contour_st.map((_, i) => i / Math.max(n - 1, 1)),
        hz: result.contour_st.map((st) =>
          st == null ? null : hzAt(target, result.offset_semitones + st),
        ),
      },
      phrases: [],
      summary: {} as RecordingDetail["summary"],
    };
    const k = Math.ceil(target.contour_st.length / 200);
    return { detail, overlay: target.contour_st.filter((_, i) => i % k === 0).map((st) => hzAt(target, st)) };
  }, [result, target]);

  return (
    <div style={{ margin: "12px 0" }}>
      <b>{target.label}</b>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "6px 0" }}>
        <button className="text-btn" onClick={hear}>{t("Hear reference")}</button>
        {state === "recording" ? (
          <button className="text-btn" onClick={stop}>{t("Stop")}</button>
        ) : (
          <button className="text-btn" disabled={state === "scoring"} onClick={start}>
            {state === "scoring" ? t("Listening…") : t("Practice this phrase")}
          </button>
        )}
      </div>
      {rec.dropout && <p className="cap">{dropoutMessage(rec.dropout)}</p>}
      {note && <p className="cap" role="status">{note}</p>}
      {message && <p className="cap">{t("Couldn't compare that take: {message}", { message })}</p>}
      {result && chart && (
        <>
          <p>
            {t("Your take sat {offset}. Its shape differed by about {error} semitones on average once register is lined up.", { offset: offsetWords(result.offset_semitones), error: result.shape_error_semitones.toFixed(1) })}
          </p>
          {saveNote && <p className="cap" role="status">{saveNote}</p>}
          <ContourChart detail={chart.detail} overlay={chart.overlay} plain />
          <p className="cap">{t("Solid line: your take. Dashed line: the reference. A compass, not a verdict.")}</p>
        </>
      )}
    </div>
  );
}
