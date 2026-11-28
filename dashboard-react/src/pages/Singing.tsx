import { useEffect, useId, useRef, useState } from "react";
import { useRecorder } from "../audio/useRecorder";
import { dropoutMessage } from "../audio/partialTake";
import { blobToBase64, type Melody, type SingResult } from "../vg-bridge";
import { useThemeColors } from "../theme/ThemeProvider";
import { FEM, GROW, zoneColor } from "../zones";
import { playTones, type Note } from "../audio/pitchTone";
import { describeTransposition, saveTake } from "../lib/progress";
import { t } from "../i18n";

type SingMode = "exact" | "relative";
const MODE_KEY = "vc:singMode";
function loadMode(): SingMode {
  try {
    const v = localStorage.getItem(MODE_KEY);
    if (v === "exact" || v === "relative") return v;
  } catch {
    /* storage unavailable */
  }
  return "relative";
}

const NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const noteName = (midi: number) => {
  const m = Math.round(midi);
  return `${NAMES[((m % 12) + 12) % 12]}${Math.floor(m / 12) - 1}`;
};

function errorLabel(cents: number | null): string {
  if (cents === null) return t("no voice heard");
  const c = Math.round(cents);
  return Math.abs(c) < 1 ? t("right on") : c > 0 ? t("{cents} cents sharp", { cents: Math.abs(c) }) : t("{cents} cents flat", { cents: Math.abs(c) });
}

export function Singing({
  onRecordingChange,
  onSaved,
}: {
  onRecordingChange?: (id: string, recording: boolean) => void;
  onSaved?: () => void;
}) {
  const vc = window.euphonia.vc;
  const colors = useThemeColors();
  const [melodies, setMelodies] = useState<Melody[]>([]);
  const [name, setName] = useState("");
  const [state, setState] = useState<"idle" | "recording" | "scoring">("idle");
  const [result, setResult] = useState<SingResult | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [mode, setMode] = useState<SingMode>(loadMode);
  const [resultMode, setResultMode] = useState<SingMode>("relative"); // what was asked for this take
  const [saveNote, setSaveNote] = useState<string | null>(null);
  const rec = useRecorder();
  const stopping = useRef(false);
  const [playing, setPlaying] = useState(false);
  const player = useRef<{ stop: () => void } | null>(null);
  useEffect(() => () => player.current?.stop(), []);
  const [elapsed, setElapsed] = useState(0); // seconds since the mic actually started

  useEffect(() => {
    vc?.listMelodies()
      .then((m) => {
        setMelodies(m);
        setName((n) => n || m[0]?.name || "");
      })
      .catch(() => setMelodies([]));
  }, [vc]);

  const melody = melodies.find((m) => m.name === name);
  const notes = Array.isArray(melody?.notes) ? melody.notes : [];

  const id = useId();
  useEffect(() => {
    onRecordingChange?.(id, state === "recording");
    return () => onRecordingChange?.(id, false); // also covers unmount mid-recording
  }, [state]); // eslint-disable-line react-hooks/exhaustive-deps

  function hear(tones: Note[]) {
    if (!tones.length) return;
    setPlaying(true);
    const p = playTones(tones);
    player.current = p;
    p.done.finally(() => setPlaying(false));
  }
  function stopHearing() {
    player.current?.stop();
    setPlaying(false);
  }

  useEffect(() => {
    if (state !== "recording") return;
    const t0 = performance.now();
    setElapsed(0);
    const id = setInterval(() => setElapsed((performance.now() - t0) / 1000), 100);
    return () => clearInterval(id);
  }, [state]);

  // Headset dropped mid-take: finish through the normal stop path.
  useEffect(() => {
    if (rec.dropout && state === "recording") stop();
  }, [rec.dropout]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!vc) return <p className="cap">{t("Singing practice is in the desktop app only for now.")}</p>;

  async function start() {
    stopping.current = false;
    stopHearing(); // never record our own reference tone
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
      const token = await vc!.setTake(await blobToBase64(blob), blob.type);
      const r = (await vc!.run(
        ["sing", "--melody", name, ...(mode === "relative" ? ["--relative"] : [])],
        token,
      )) as SingResult;
      setResultMode(mode);
      setResult(r);
      const err = await saveTake({
        kind: "sing",
        label: name,
        mode: r.mode,
        hits: r.summary.hits,
        voiced: r.summary.voiced,
        total: r.summary.total,
        mean_abs_cents: r.summary.mean_abs_cents,
        transposition_cents: r.transposition_cents,
        low_hz: r.range?.low_hz ?? null,
        high_hz: r.range?.high_hz ?? null,
      });
      setSaveNote(err ? t("Couldn't save this result: {error}", { error: err }) : t("Saved to your progress"));
      if (!err) onSaved?.();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
    } finally {
      setState("idle");
    }
  }

  return (
    <>
      <p className="cap">
        {t("Pick a melody, press record, and sing each note for its second. The numbers are a compass for your ear, not a verdict. Within 50 cents counts as landing it.")}
      </p>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "8px 0 16px" }}>
        <select
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setResult(null);
          }}
          disabled={state !== "idle"}
          aria-label={t("Melody")}
        >
          {melodies.map((m) => (
            <option key={m.name} value={m.name}>
              {m.name}
            </option>
          ))}
        </select>
        <label className="cap" style={{ display: "flex", alignItems: "center", gap: 6 }}>
          {t("Scoring")}
          <select
            value={mode}
            onChange={(e) => {
              const v = e.target.value === "exact" ? "exact" : "relative";
              setMode(v);
              try {
                localStorage.setItem(MODE_KEY, v);
              } catch {
                /* storage unavailable */
              }
            }}
            disabled={state !== "idle"}
          >
            <option value="exact">{t("Exact pitch")}</option>
            <option value="relative">{t("In my own key")}</option>
          </select>
        </label>
        <button
          className="text-btn"
          disabled={!notes.length || state !== "idle"}
          onClick={() => (playing ? stopHearing() : hear([{ start_s: 0, dur_s: 1.5, midi: notes[0].midi }]))}
        >
          {playing ? t("Stop") : t("Hear starting note")}
        </button>
        <button
          className="text-btn"
          disabled={!notes.length || state !== "idle"}
          onClick={() => (playing ? stopHearing() : hear(notes))}
        >
          {playing ? t("Stop") : t("Hear melody")}
        </button>
        {state === "recording" ? (
          <button className="text-btn" onClick={stop}>{t("Stop")}</button>
        ) : (
          <button className="text-btn" disabled={!melody || state === "scoring" || playing} onClick={start}>
            {state === "scoring" ? t("Listening…") : t("Record")}
          </button>
        )}
      </div>
      {melodies.length === 0 && <p className="cap">{t("No melodies found.")}</p>}
      {notes.length > 0 && (
        <p style={{ fontSize: 28, fontWeight: 600, lineHeight: 1.5, letterSpacing: 1 }}>
          {notes.map((n, i) => {
            const now = state === "recording" && elapsed >= n.start_s && elapsed < n.start_s + n.dur_s;
            return (
              <span
                key={i}
                style={{
                  marginRight: 14,
                  padding: "0 6px",
                  borderRadius: 8,
                  background: now ? zoneColor(FEM, colors) : "transparent",
                }}
              >
                {noteName(n.midi)}
              </span>
            );
          })}
        </p>
      )}
      {rec.dropout && <p className="cap">{dropoutMessage(rec.dropout)}</p>}
      {note && <p className="cap" role="status">{note}</p>}
      {message && <p className="cap">{t("Couldn't score that take: {message}", { message })}</p>}
      {result && (
        <>
          <p>
            You landed <b>{result.summary.hits}</b> of <b>{result.summary.total}</b> notes.
            {result.mode === "relative" && result.transposition_cents !== null && (
              <> {t("You sang {how}.", { how: describeTransposition(result.transposition_cents) })}</>
            )}
          </p>
          {resultMode === "relative" && result.mode === "exact" && (
            <p className="cap">
              {t("Not enough sung notes to find your key, so this was scored against the written pitch")}
            </p>
          )}
          {saveNote && <p className="cap" role="status">{saveNote}</p>}
          {result.range && (
            <p>
              Your range this take: <b>{noteName(result.range.low_midi)}</b> to{" "}
              <b>{noteName(result.range.high_midi)}</b>
            </p>
          )}
          <ul style={{ listStyle: "none", padding: 0, display: "grid", gap: 6 }}>
            {result.notes.map((n, i) => (
              <li key={i} style={{ display: "flex", gap: 12, alignItems: "baseline" }}>
                <b style={{ fontSize: 20, width: 56 }}>{noteName(n.midi)}</b>
                <span
                  style={{
                    background: zoneColor(n.hit ? FEM : GROW, colors),
                    borderRadius: 8,
                    padding: "2px 10px",
                  }}
                >
                  {n.hit ? t("landed") : t("room to grow")}
                </span>
                <span className="cap">{errorLabel(n.median_cents_error)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
