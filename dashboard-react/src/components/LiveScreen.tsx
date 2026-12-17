import { levelFraction, resonanceLabel, tractView } from "../live/readout";
import { TractDiagram } from "./TractDiagram";
import { useEffect, useRef, useState } from "react";
import { getSavedDeviceId } from "../audio/inputDevices";
import { RAW_AUDIO } from "../audio/recorderController";
import { useReducedMotion } from "../lib/useReducedMotion";
import {
  distanceCue,
  LEVEL_GATE_DB,
  loadCalibration,
  normalizeX,
  type Calibration,
  GOOD_WINDOW_DB,
} from "../live/calibration";
import { loadDismissed, shouldAutoOpen } from "../live/calibrationFlow";
import { hzToCents, pushSample, useLivePitch, type LiveRange } from "../live/livePitch";
import { feed, initialDrill, type DrillStep } from "../lessons/drillRunner";
import { stepGoal } from "../lessons/drillGoals";
import { PITCH_ZONES } from "../zones";
import { overCap, type MapGoal } from "../live/mapGeometry";
import { DEFAULT_EDGES, DEFAULT_WHISPER_EDGES } from "../live/resonance";
import { ema } from "../live/smooth";
import { simulate, SCENARIOS, type Scenario } from "../live/simulator";
import type { ReferenceTarget } from "../vg-bridge";
import { CalibrationWizard } from "./CalibrationWizard";
import { DrillPanel } from "./DrillPanel";
import { LiveMap } from "./LiveMap";
import { PitchTrace } from "./PitchTrace";
import { t } from "../i18n";

const NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const RANGE_KEY = "vc:liveRange";
const X_ALPHA = 0.3;
const TRACE_LEN = 200; // ~10 s at 20 updates per second
const CUE_TEXT = { close: t("a bit close"), good: t("good distance"), far: t("a bit far") } as const;

function nearestNote(hz: number) {
  const midi = Math.round(69 + 12 * Math.log2(hz / 440));
  const cents = Math.round(hzToCents(hz, 440 * 2 ** ((midi - 69) / 12)));
  return { name: `${NAMES[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`, cents };
}

function savedRange(): LiveRange {
  try {
    return localStorage.getItem(RANGE_KEY) === "singing" ? "singing" : "speech";
  } catch {
    return "speech";
  }
}

const SCENARIO_NAMES: Record<Scenario, () => string> = {
  target: () => t("Target voice"),
  hollow: () => t("Hollow (high, dark)"),
  pressed: () => t("Pressed (low, very bright)"),
  heavy: () => t("Heavy (low, dark)"),
  alternate: () => t("Alternate dark and bright"),
  silence: () => t("Silence"),
};

export function LiveScreen(props: { goal?: MapGoal; xOnly?: boolean; hideIntro?: boolean; steps?: DrillStep[]; rounds?: number }) {
  const { goal: goalProp, xOnly = false, hideIntro = false, steps, rounds = 1 } = props;
  const [drill, setDrill] = useState(initialDrill);
  const drillIn = useRef<{ hz: number | null; x: number | null }>({ hz: null, x: null });
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [targets, setTargets] = useState<ReferenceTarget[]>([]);
  const [targetId, setTargetId] = useState("");
  const [announce, setAnnounce] = useState("");
  const [range, setRange] = useState<LiveRange>(savedRange);
  const [calibration, setCalibration] = useState<Calibration>(loadCalibration);
  const reduced = useReducedMotion();
  const [view, setView] = useState<"map" | "time">("map");
  const trace = useRef(new Float32Array(TRACE_LEN).fill(NaN));
  const [wizard, setWizard] = useState(false);
  const autoTried = useRef(false);
  const [sim, setSim] = useState(false);
  const [scenario, setScenario] = useState<Scenario>("target");
  const [simT, setSimT] = useState(0);
  const liveReal = useLivePitch(stream, (f) => pushSample(trace.current, f));
  const sr = sim ? simulate(scenario, simT) : null;
  const live = sr ? { ...liveReal, hz: sr.hz, levelDb: sr.levelDb } : liveReal;
  const smoothX = useRef<number | null>(null);
  const latestHz = useRef<number | null>(null);
  const mounted = useRef(true);
  const simRef = useRef(false);
  simRef.current = sim;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    window.euphonia?.vc?.listTargets().then(setTargets).catch(() => setTargets([]));
  }, []);

  // simulation clock: 20 Hz, stopped when off or on unmount
  useEffect(() => {
    if (!sim) return;
    const t0 = performance.now();
    const id = setInterval(() => setSimT((performance.now() - t0) / 1000), 50);
    return () => clearInterval(id);
  }, [sim]);

  // release the mic when the view goes away
  useEffect(() => () => stream?.getTracks().forEach((t) => t.stop()), [stream]);

  async function start() {
    if (sim) return; // simulation never opens the microphone
    setMessage(null);
    try {
      // browser processing would distort pitch and brightness
      const s = await navigator.mediaDevices.getUserMedia({
        audio: { ...RAW_AUDIO, deviceId: getSavedDeviceId() ?? undefined },
      });
      // unmounted (or simulation switched on) while the permission prompt was pending: release the late stream
      if (!mounted.current || simRef.current) {
        s.getTracks().forEach((t) => t.stop());
        return;
      }
      setStream(s);
    } catch (e) {
      const denied = e instanceof DOMException && e.name === "NotAllowedError";
      const none = e instanceof DOMException && e.name === "NotFoundError";
      setMessage(
        denied
          ? t("Microphone permission was denied. Allow it in your browser or system settings to listen live.")
          : none
            ? t("No microphone was found.")
            : t("Couldn't open the microphone: {error}", { error: e instanceof Error ? e.message : String(e) }),
      );
    }
  }

  function stop() {
    setStream(null);
    trace.current.fill(NaN);
  }

  const listening = stream !== null;
  const wizardReading = sr
    ? { voiced: sr.voiced, levelDb: sr.levelDb, raw: sr.raw }
    : { voiced: liveReal.resonanceVoiced, levelDb: liveReal.levelDb, raw: liveReal.resonanceRaw };

  // Offer the wizard once, right after the first time the user starts listening (never in simulation).
  useEffect(() => {
    if (!listening || sim || autoTried.current) return;
    autoTried.current = true;
    if (shouldAutoOpen(calibration, loadDismissed())) setWizard(true);
  }, [listening, sim, calibration]);
  const gated = live.levelDb < LEVEL_GATE_DB;
  const hz = gated ? null : live.hz;
  let rawX: number | null = null;
  if (!gated && live.resonanceRaw !== null) {
    // The whisper drill is whisper-scale only: a frame pitchy calls voiced would mix two scales (null resets the smoothing).
    if (live.resonanceVoiced) {
      if (!xOnly) rawX = normalizeX(live.resonanceRaw, calibration.edges ?? DEFAULT_EDGES);
    } else if (xOnly) rawX = normalizeX(live.resonanceRaw, DEFAULT_WHISPER_EDGES);
  }
  // shortcut: smoothing state advances on every render, not only per hook tick; fine at this alpha.
  if (sr) rawX = sr.x; // simulator x is already on the 0..1 map
  const x = ema(smoothX.current, rawX, X_ALPHA);
  smoothX.current = x;

  drillIn.current = { hz, x };
  // feed the drill at the data rate; the ref carries the latest reading
  useEffect(() => {
    if (!steps || drill.done) return; // no timer when there is no drill or it is finished
    const id = setInterval(() => setDrill((d) => feed(steps, rounds, d, drillIn.current, performance.now())), 50);
    return () => clearInterval(id);
  }, [steps, rounds, drill.done]);

  const target = targets.find((t) => t.id === targetId);
  const goal: MapGoal | undefined =
    (steps ? stepGoal(steps[Math.min(drill.step, steps.length - 1)]) : undefined) ??
    goalProp ??
    (target ? { pitchBand: [target.f0_p10, target.f0_p90] } : undefined);

  const note = hz === null ? null : nearestNote(hz);
  const readout = !listening && !sim
    ? t("waiting for the microphone")
    : note === null || hz === null
      ? xOnly && x !== null
        ? t("listening to your whisper")
        : t("no voice detected")
      : `${note.name} · ${Math.round(hz)} Hz`;
  const cue =
    calibration.refLevelDb !== null && listening && !gated ? distanceCue(live.levelDb, calibration.refLevelDb) : "unset";

  // screen-reader text changes at most once per second, not at 20 Hz
  latestHz.current = hz;
  useEffect(() => {
    if (!stream && !sim) {
      setAnnounce("");
      return;
    }
    const id = setInterval(() => {
      const f = latestHz.current;
      setAnnounce(
        f !== null ? nearestNote(f).name : sim ? t("Simulation") : xOnly && smoothX.current !== null ? t("Listening to your whisper") : t("No voice detected"),
      );
    }, 1000);
    return () => clearInterval(id);
  }, [stream, sim, xOnly]);

  function chooseRange(r: LiveRange) {
    setRange(r);
    try {
      localStorage.setItem(RANGE_KEY, r);
    } catch {
      /* preference just won't persist */
    }
  }

  return (
    <>
      {!hideIntro && <p className="cap">{t("Live listens without saving anything. Takes records a take for analysis.")}</p>}
      <div className="picker">
        <button className="live-primary" onClick={listening ? stop : start} disabled={sim && !listening} aria-describedby={sim ? "live-sim-hint" : undefined}>
          {listening ? t("Stop") : t("Start listening")}
        </button>
        <button type="button" className={wizard ? "active" : ""} aria-pressed={wizard} onClick={() => setWizard((w) => !w)}>
          {t("Calibrate")}
        </button>
        {(["speech", "singing"] as const).map((r) => (
          <button key={r} type="button" className={range === r ? "active" : ""} aria-pressed={range === r} onClick={() => chooseRange(r)}>
            {r === "speech" ? t("Speech (80-400 Hz)") : t("Singing (100-1100 Hz)")}
          </button>
        ))}
        {sim && (
          <span id="live-sim-hint" className="cap">
            {t("Simulation is on: turn it off to use the microphone")}
          </span>
        )}
      </div>
      {(message || live.error) && <p className="cap">{message ?? live.error}</p>}
      {wizard && (
        <CalibrationWizard
          reading={wizardReading}
          listening={listening}
          simulating={sim}
          calibration={calibration}
          onChange={setCalibration}
          onNeedMic={start}
          onClose={() => setWizard(false)}
        />
      )}
      {steps && !wizard && <DrillPanel steps={steps} rounds={rounds} state={drill} calibrated={calibration.edges !== null} onRestart={() => setDrill(initialDrill)} />}
      <div className="live-layout">
        <section className="live-card live-main" aria-label={t("Where your voice sits")}>
      <div className="picker" role="group" aria-label={t("View")}>
        <button type="button" className={view === "map" ? "active" : ""} aria-pressed={view === "map"} onClick={() => setView("map")}>
          {t("Map")}
        </button>
        <button type="button" className={view === "time" ? "active" : ""} aria-pressed={view === "time"} onClick={() => setView("time")}>
          {t("Over time")}
        </button>
      </div>
      {view === "map" ? (
        <div>
          {sim && (
            <div style={{ textAlign: "right", marginBottom: 4 }}>
              <span className="cap" style={{ padding: "2px 8px", borderRadius: 999, background: "var(--card)", border: "1px solid var(--border, currentColor)" }}>
                {t("Simulation")}
              </span>
            </div>
          )}
          <LiveMap hz={hz} x={x} range={range} goal={goal} xOnly={xOnly} reducedMotion={reduced} regions={calibration.edges !== null || sim} pitchZones={PITCH_ZONES} />
        </div>
      ) : (
        <PitchTrace buffer={trace.current} range={range} goal={goal} listening={listening} reducedMotion={reduced} />
      )}
      {view === "map" && x !== null && (x <= 0 || x >= 1) && (
        <p className="cap">{t("Your voice is past the edge of the map. Press Calibrate to fit it.")}</p>
      )}
      {view === "map" && calibration.edges === null && !wizard && (
        <p className="cap">{t("Not calibrated yet: the bright/dark position is a rough guess. Press Calibrate.")}</p>
      )}
        </section>
        <aside className="live-side">
      <div className="live-card">
      <p className={`live-readout${hz === null ? " is-idle" : ""}`}>
        {readout}
        {note && (
          <span className="cap">
            {" "}
            {t("approximate")} · {note.cents === 0 ? t("in tune") : note.cents > 0 ? t("{cents} cents sharp", { cents: Math.abs(note.cents) }) : t("{cents} cents flat", { cents: Math.abs(note.cents) })}
          </span>
        )}
      </p>
      {overCap(hz, goal) && <p className="cap">{t("Ease off, that's above the comfortable range.")}</p>}
      </div>
      {(listening || sim) && (
        <div className="live-card">
          <h3 className="live-card-title">{t("Microphone")}</h3>
          <div
            className="mic-bar"
            role="meter"
            aria-label={t("Mic level")}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(levelFraction(live.levelDb) * 100)}
          >
            {calibration.refLevelDb !== null && (
              <span className="mic-window" style={{ left: `${levelFraction(calibration.refLevelDb - GOOD_WINDOW_DB) * 100}%`, width: `${(levelFraction(calibration.refLevelDb + GOOD_WINDOW_DB) - levelFraction(calibration.refLevelDb - GOOD_WINDOW_DB)) * 100}%` }} />
            )}
            <span className="mic-fill" style={{ width: `${levelFraction(live.levelDb) * 100}%` }} />
          </div>
          <p className="cap">{cue !== "unset" ? t("Mic distance: {cue}", { cue: CUE_TEXT[cue] }) : t("Press Calibrate to set your mic distance.")}</p>
        </div>
      )}
      <div className="live-card">
        <h3 className="live-card-title">{t("Dark or bright")}</h3>
        <div className="res-bar" role="img" aria-label={resonanceLabel(x)}>
          {x !== null && <span className="res-dot" style={{ left: `${Math.round(Math.min(1, Math.max(0, x)) * 100)}%` }} />}
        </div>
        <div className="res-ends">
          <span>{t("darker")}</span>
          <strong>{resonanceLabel(x)}</strong>
          <span>{t("brighter")}</span>
        </div>
        <details>
          <summary>{t("How do I change this?")}</summary>
          <TractDiagram only={tractView(x)} />
          <p className="cap"><strong>{t("brighter")}:</strong> {t("Smile slightly, tongue forward, larynx gently up.")}</p>
          <p className="cap"><strong>{t("darker")}:</strong> {t("Yawn a little, let the larynx drop, round your lips.")}</p>
        </details>
      </div>
      <details className="live-options live-card">
        <summary>{t("Options")}</summary>
        <div className="picker">
          <label className="picker-label" htmlFor="live-target">
            {t("Target band")}
          </label>
          <select id="live-target" value={targetId} onChange={(e) => setTargetId(e.target.value)}>
            <option value="">{t("no goal band")}</option>
            {targets.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label} ({Math.round(t.f0_p10)}–{Math.round(t.f0_p90)} Hz)
              </option>
            ))}
          </select>
        </div>
        <div className="picker">
          <button type="button" className={sim ? "active" : ""} aria-pressed={sim} onClick={() => {
            if (!sim) stop(); // release the mic before switching to simulation
            setSim(!sim);
          }}>
            {t("Simulate voice")}
          </button>
          <label className="picker-label" htmlFor="live-scenario">
            {t("Scenario")}
          </label>
          <select id="live-scenario" value={scenario} onChange={(e) => setScenario(e.target.value as Scenario)}>
            {SCENARIOS.map((s) => (
              <option key={s} value={s}>
                {SCENARIO_NAMES[s]()}
              </option>
            ))}
          </select>
        </div>
      </details>
        </aside>
      </div>
      <div aria-live="polite" className="sr-only" style={{ position: "absolute", left: -9999 }}>
        {announce}
      </div>
    </>
  );
}
