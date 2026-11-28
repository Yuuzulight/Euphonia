import { useEffect, useRef, useState } from "react";
import { distanceCue, GOOD_WINDOW_DB, normalizeX, saveCalibration, type Calibration } from "../live/calibration";
import {
  CAL_PHRASE_IDS, captureStep, checkReading, stepSegments, takeSpans, unmetChecks, loadDismissed, newCapture, nextStep, prevStep, progress, resultFromCaptures, saveDismissed,
  type CalStep, type Capture, type Reading, type WizardResult,
} from "../live/calibrationFlow";
import { DEFAULT_EDGES } from "../live/resonance";
import { PHRASES } from "../phrases";
import { levelFraction } from "../live/readout";
import { TractDiagram } from "./TractDiagram";
import { t } from "../i18n";
import "./CalibrationWizard.css";

const TICK_MS = 50;
const pct = (v: number) => `${Math.round(Math.min(1, Math.max(0, v)) * 100)}%`;
const CUE = { close: () => t("a bit close"), good: () => t("good distance"), far: () => t("a bit far") } as const;
const SELENE_URL = "https://selenearchive.github.io"; // clips are linked out, never copied
const kindOf = (s: CalStep): Capture["kind"] => (s === "distance" ? "distance" : "brightness");

// Two takes as ranges on one axis; the dashed box is where they overlap (the reason the take was rejected).
function OverlapDiagram({ dark, bright }: { dark: number[]; bright: number[] }) {
  const s = takeSpans(dark, bright);
  const lo = Math.min(s.dark.lo, s.bright.lo), hi = Math.max(s.dark.hi, s.bright.hi);
  const pos = (v: number) => (hi === lo ? 50 : 6 + ((v - lo) / (hi - lo)) * 88);
  const box = (a: { lo: number; hi: number }, y: number, cls: string) => (
    <rect x={pos(a.lo)} y={y} width={Math.max(2, pos(a.hi) - pos(a.lo))} height="22" rx="11" className={cls} />
  );
  const ov = { lo: Math.max(s.dark.lo, s.bright.lo), hi: Math.min(s.dark.hi, s.bright.hi) };
  return (
    <figure className="calwiz-overlap">
      <svg viewBox="0 0 100 64" role="img" aria-label={t("Dark and bright takes overlapped")} preserveAspectRatio="none">
        {box(s.dark, 8, "calwiz-span-dark")}
        {box(s.bright, 34, "calwiz-span-bright")}
        {ov.lo < ov.hi && <rect x={pos(ov.lo)} y="4" width={pos(ov.hi) - pos(ov.lo)} height="56" rx="4" className="calwiz-span-overlap" />}
      </svg>
      <figcaption className="cap">{t("The dashed area is where they overlap. We want two clear, separate ranges.")}</figcaption>
    </figure>
  );
}

// Local copies of Selene's clips (gitignored). A missing file just hides its player.
const CLIPS = [
  { file: "size.mp3", label: () => t("Size: dark vs bright") },
  { file: "fullness.mp3", label: () => t("Fullness") },
  { file: "weight.mp3", label: () => t("Weight") },
];
function ClipExamples() {
  const [missing, setMissing] = useState<string[]>([]);
  const shown = CLIPS.filter((c) => !missing.includes(c.file));
  if (!shown.length) return null;
  return (
    <details className="calwiz-clips">
      <summary>{t("Listen to a Selene example first")}</summary>
      {shown.map((c) => (
        <label key={c.file} className="calwiz-clip">
          <span className="cap">{c.label()}</span>
          <audio controls preload="none" src={`${import.meta.env.BASE_URL}calibration-clips/${c.file}`} onError={() => setMissing((m) => [...m, c.file])} />
        </label>
      ))}
    </details>
  );
}

export function CalibrationWizard(props: {
  reading: Reading;
  listening: boolean;
  simulating: boolean;
  calibration: Calibration;
  onChange: (c: Calibration) => void;
  onNeedMic: () => void;
  onClose: () => void;
}) {
  const { reading, listening, simulating, calibration, onChange, onNeedMic, onClose } = props;
  const active = listening || simulating;
  const [step, setStep] = useState<CalStep>("distance");
  const [cap, setCap] = useState(() => newCapture("distance"));
  const [result, setResult] = useState<WizardResult | null>(null);
  const [note, setNote] = useState("");
  const [phraseIdx, setPhraseIdx] = useState(0);
  const phrase = PHRASES.find((p) => p.id === CAL_PHRASE_IDS[phraseIdx % CAL_PHRASE_IDS.length]);
  const data = useRef<{ levels: number[]; dark: number[]; bright: number[] }>({ levels: [], dark: [], bright: [] });
  const readingRef = useRef(reading);
  readingRef.current = reading;
  const calRef = useRef(calibration);
  calRef.current = calibration;

  const go = (s: CalStep) => {
    setStep(s);
    setCap(newCapture(kindOf(s)));
    setNote("");
  };
  const commit = (c: Calibration) => {
    saveCalibration(c);
    onChange(c);
  };
  const skip = () => {
    if (calibration.refLevelDb === null && calibration.edges === null && !loadDismissed()) saveDismissed();
    onClose();
  };

  // Capture clock; stops with the mic, the result step and unmount.
  useEffect(() => {
    if (!active || step === "result") return;
    let last = performance.now();
    const id = setInterval(() => {
      const now = performance.now();
      const dt = now - last;
      last = now;
      setCap((c) => captureStep(c, readingRef.current, dt, calRef.current.refLevelDb));
    }, TICK_MS);
    return () => clearInterval(id);
  }, [active, step]);

  // The microphone went away mid-capture: drop the partial run, no stuck state.
  const wasActive = useRef(active);
  useEffect(() => {
    if (!active) {
      setCap(newCapture(kindOf(step)));
      // Only a mic that was running and stopped is news; a wizard opened before the first Start is not.
      if (wasActive.current) setNote(t("The microphone stopped. Start it again to continue this step."));
    } else {
      setNote("");
    }
    wasActive.current = active;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  // Esc leaves the wizard, same as "Not now". The ref keeps the handler on the latest props.
  const skipRef = useRef(skip);
  skipRef.current = skip;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && skipRef.current();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A capture finished: keep its values and move on.
  useEffect(() => {
    if (!cap.done || step === "result") return;
    if (step === "distance") {
      data.current.levels = cap.values;
      const ref = resultFromCaptures({ levels: cap.values, darkRaws: [], brightRaws: [] }).refLevelDb;
      commit({ ...calRef.current, refLevelDb: ref });
    } else if (step === "dark") {
      data.current.dark = cap.values;
    } else {
      data.current.bright = cap.values;
      const r = resultFromCaptures({ levels: data.current.levels, darkRaws: data.current.dark, brightRaws: data.current.bright });
      setResult(r);
      if (r.edges) commit({ refLevelDb: r.refLevelDb ?? calRef.current.refLevelDb, edges: r.edges });
    }
    go(nextStep(step));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cap.done]);

  const num = step === "distance" ? 1 : step === "dark" ? 2 : 3;
  const frac = progress(cap);
  const hearing = cap.silentMs === 0 && cap.voicedMs > 0;
  const cue = calibration.refLevelDb !== null && reading.voiced ? distanceCue(reading.levelDb, calibration.refLevelDb) : "unset";
  const markerX = reading.raw !== null && reading.voiced ? normalizeX(reading.raw, DEFAULT_EDGES) : null;

  let body;
  if (!active) {
    body = (
      <>
        <p className="calwiz-instr">{t("Start the microphone first")}</p>
        {note && <p className="cap">{note}</p>}
        <div className="picker calwiz-actions">
          <button type="button" className="calwiz-main" onClick={onNeedMic}>{t("Start listening")}</button>
          <button type="button" onClick={skip}>{t("Not now")}</button>
        </div>
      </>
    );
  } else if (step === "result" && result) {
    const e = result.edges;
    body = (
      <>
        <p className="calwiz-instr">
          {e ? t("All set. Your dark and bright are saved.") : result.problem === "too-close" ? t("Dark and bright sounded too alike") : result.problem === "unsteady" ? t("Your takes were too uneven to trust") : t("We didn't hear enough")}
        </p>
        {result.problem === "unsteady" && <OverlapDiagram dark={data.current.dark} bright={data.current.bright} />}
        {e ? (
          <div className="calwiz-result" role="img" aria-label={t("Your dark and bright markers")}>
            <span className="calwiz-mark calwiz-mark-dark" style={{ left: "10%" }} />
            <span className="calwiz-mark calwiz-mark-bright" style={{ left: "90%" }} />
            <span className="calwiz-tag" style={{ left: "10%" }}>{t("dark")}</span>
            <span className="calwiz-tag" style={{ left: "90%" }}>{t("bright")}</span>
          </div>
        ) : (
          <p className="cap">
            {result.problem === "unsteady"
              ? t("Hold the same note and keep the sound steady for the full 3 seconds, so dark and bright don't overlap.")
              : result.problem === "too-close"
              ? t("Try a bigger difference: for dark, yawn a little and round your lips; for bright, smile and bring the tongue forward. Keep the same note both times. Your mic distance is kept.")
              : t("Speak a little louder or closer, and keep the sound going for the full 3 seconds.")}
          </p>
        )}
        <div className="picker calwiz-actions">
          {e ? (
            <>
              <button type="button" className="calwiz-main" onClick={onClose}>{t("Done")}</button>
              <button type="button" onClick={() => go("distance")}>{t("Redo")}</button>
            </>
          ) : (
            <>
              <button type="button" className="calwiz-main" onClick={() => go("dark")}>{t("Redo dark and bright")}</button>
              <button type="button" onClick={skip}>{t("Not now")}</button>
            </>
          )}
        </div>
      </>
    );
  } else {
    const instr =
      step === "distance"
        ? t("Say something in your normal voice")
        : step === "dark"
          ? t("Hold one comfortable note and say a dark ooo")
          : t("Keep the same note and say a bright eee");
    const how =
      step === "distance"
        ? t("Stay where you will normally sit. Keep going for 3 seconds.")
        : step === "dark"
          ? t("Yawn a little, let the larynx drop, round your lips.")
          : t("Smile slightly, tongue forward, larynx gently up.");
    const ref = calibration.refLevelDb;
    const chk = checkReading(reading, step === "distance" ? null : ref, step !== "distance");
    const NEEDS = { voice: t("Voice heard"), loud: t("Loud enough"), distance: t("Same mic distance as step 1"), resonance: t("Brightness measured") };
    const unmet = unmetChecks(chk).filter((k) => step !== "distance" || k === "voice" || k === "loud");
    body = (
      <>
        <p className="calwiz-instr">{instr}</p>
        {phrase && (
          <p className="calwiz-phrase">
            {t("Read this:")} <q>{phrase.text}</q>{" "}
            <button type="button" className="text-btn" onClick={() => setPhraseIdx(phraseIdx + 1)}>{t("Next phrase")}</button>
          </p>
        )}
        <p className="cap">{how}</p>
        {step !== "distance" && (
          <details className="calwiz-clips">
            <summary>{t("What am I changing in my throat and mouth?")}</summary>
            <p className="cap">
              {step === "dark"
                ? t("Dark: a longer, roomier tube. The larynx sits low and the lips are rounded, like a yawn or saying “oo”.")
                : t("Bright: a shorter, narrower tube. The larynx rises a little, the tongue moves forward and the lips spread, like a smile or saying “ee”.")}
            </p>
            <TractDiagram only={step === "dark" ? "dark" : "bright"} />
          </details>
        )}
        {unmet.length === 0 ? (
          <p className="cap" role="status">{t("Everything is in place.")}</p>
        ) : (
          <ul className="calwiz-checks" aria-label={t("Requirements for this take")}>
            {unmet.map((k) => <li key={k}>○ {NEEDS[k]}</li>)}
          </ul>
        )}
        {step !== "distance" && <ClipExamples />}
        <p className="cap">
          <a href={SELENE_URL} target="_blank" rel="noreferrer">{t("Hear Selene's calibration clips")}</a>
        </p>
        <div className="calwiz-row">
          <span className="cap">{step === "distance" ? t("Level") : t("Voice heard")}</span>
          <div
            className="calwiz-bar"
            role="progressbar"
            aria-label={t("Capture progress")}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(frac * 100)}
          >
            <i style={{ width: pct(frac) }} />
          </div>
          <span className="cap calwiz-pct">{hearing ? t("Listening") : t("Waiting for voice")}</span>
        </div>
        {step === "distance" ? (
          <div className="calwiz-row">
            <span className="cap">{t("Mic level")}</span>
            <div className="calwiz-meter" aria-hidden="true">
              {ref !== null && (
                <span
                  className="calwiz-window"
                  style={{ left: pct(levelFraction(ref - GOOD_WINDOW_DB)), width: pct(levelFraction(ref + GOOD_WINDOW_DB) - levelFraction(ref - GOOD_WINDOW_DB)) }}
                />
              )}
              <span className="calwiz-level" style={{ width: pct(levelFraction(reading.levelDb)) }} />
            </div>
            <span className="cap calwiz-pct" />
          </div>
        ) : (
          <div className="calwiz-row">
            <span className="cap">{t("Brightness")}</span>
            <div className="calwiz-meter" aria-hidden="true">
              {markerX !== null && <span className="calwiz-dot" style={{ left: pct(markerX) }} />}
            </div>
            <span className="cap calwiz-pct">{t("dark")} / {t("bright")}</span>
          </div>
        )}
        {cue !== "unset" && step !== "distance" && <p className="cap">{t("Mic distance: {cue}", { cue: CUE[cue]() })}</p>}
        <div className="picker calwiz-actions">
          {step !== "distance" && (
            <button type="button" onClick={() => go(prevStep(step))}>{t("Back")}</button>
          )}
          <button type="button" onClick={skip}>{step === "distance" ? t("Not now") : t("Skip")}</button>
        </div>
      </>
    );
  }

  return (
    <section className="calwiz" aria-label={t("Calibration")}>
      <div className="calwiz-steps" role="img" aria-label={t("Step {n} of 3", { n: num })}>
        {stepSegments(step).map((st, i) => <span key={i} className={`calwiz-seg is-${st}`} />)}
      </div>
      <p className="calwiz-meta" aria-live="polite">
        {step === "result" ? t("Calibration result") : t("Step {n} of 3", { n: num })}
      </p>
      {body}
    </section>
  );
}
