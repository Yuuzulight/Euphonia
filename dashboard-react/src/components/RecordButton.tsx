import { isBrowserMode } from "../browser/installBridge";
import { blobToMonoWav } from "../wasm/wavEncode";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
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
  const [state, setState] = useState<"idle" | "starting" | "recording" | "saving" | "error">("idle");
  const [label, setLabel] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const rec = useRecorder();
  const stopping = useRef(false);
  const mounted = useRef(false);
  const busy = state === "starting" || state === "recording";
  useLayoutEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  useLayoutEffect(() => {
    if (!busy) return;
    onRecordingChange?.(true);
    return () => onRecordingChange?.(false);
  }, [busy, onRecordingChange]);

  // Headset dropped mid-take: finish through the normal stop path.
  useEffect(() => {
    if (rec.dropout && state === "recording") stop();
  }, [rec.dropout]); // eslint-disable-line react-hooks/exhaustive-deps

  async function start() {
    setState("starting");
    stopping.current = false;
    setNote(null);
    try {
      await rec.start();
      if (mounted.current) setState("recording");
    } catch (e) {
      if (!mounted.current) return;
      if (e instanceof DOMException && e.name === "NotAllowedError") {
        setNote(t("Microphone access denied. Allow access and try again."));
        setState("idle");
        return;
      }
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
      const take = isBrowserMode ? blob : new Blob(
        [new Uint8Array(await blobToMonoWav(blob))], { type: "audio/wav" },
      );
      const audioBase64 = await blobToBase64(take);
      await window.euphonia.createRecording({
        audioBase64,
        mimeType: take.type,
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
      {(state === "idle" || state === "starting") && (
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
          <button disabled={state === "starting"} onClick={start}>{t("🎙️ record")}</button>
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
