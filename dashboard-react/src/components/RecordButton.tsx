import { useEffect, useRef, useState } from "react";
import { useRecorder } from "../audio/useRecorder";
import { dropoutMessage } from "../audio/partialTake";
import { blobToBase64 } from "../vg-bridge";
import { t } from "../i18n";

export function RecordButton({
  onRecorded,
  onRecordingChange,
}: {
  onRecorded: () => void;
  onRecordingChange?: (recording: boolean) => void;
}) {
  const [state, setState] = useState<"idle" | "recording" | "saving" | "error">("idle");
  const [label, setLabel] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const rec = useRecorder();
  const stopping = useRef(false);
  useEffect(() => onRecordingChange?.(state === "recording"), [state]); // eslint-disable-line react-hooks/exhaustive-deps

  // Headset dropped mid-take: finish through the normal stop path.
  useEffect(() => {
    if (rec.dropout && state === "recording") stop();
  }, [rec.dropout]); // eslint-disable-line react-hooks/exhaustive-deps

  async function start() {
    stopping.current = false;
    setNote(null);
    try {
      await rec.start();
      setState("recording");
    } catch (e) {
      console.error(e);
      setState("error");
    }
  }

  async function stop() {
    if (stopping.current) return; // dropout effect and Stop click can race
    stopping.current = true;
    const blob = await rec.stop();
    if (!blob) {
      setNote(t("Nothing was recorded — try again"));
      setState("idle");
      return;
    }
    setState("saving");
    try {
      const audioBase64 = await blobToBase64(blob);
      await window.euphonia.createRecording({
        audioBase64,
        mimeType: blob.type,
        label: label.trim() || "untitled take",
      });
      setLabel("");
      setState("idle");
      onRecorded();
    } catch (e) {
      console.error(e);
      setState("error");
    }
  }

  return (
    <div className="record-panel">
      {state === "idle" && (
        <>
          {note && <span className="cap" role="status">{note}</span>}
          {rec.dropout && <span className="rec-error">{dropoutMessage(rec.dropout)}</span>}
          <input
            type="text"
            aria-label={t("what are you trying this take? ✨")}
            placeholder={t("what are you trying this take? ✨")}
            value={label}
            onChange={(e) => setLabel(e.target.value)}
          />
          <button onClick={start}>{t("🎙️ record")}</button>
        </>
      )}
      {state === "recording" && (
        <button className="is-recording" onClick={stop}>{t("⏹️ stop & analyze")}</button>
      )}
      {state === "saving" && <span className="saving">{t("analyzing… 💗")}</span>}
      {state === "error" && (
        <>
          <span className="rec-error">{t("couldn't save that take 🌧️ — try again")}</span>
          <button className="retry" onClick={() => setState("idle")}>{t("try again")}</button>
        </>
      )}
    </div>
  );
}
