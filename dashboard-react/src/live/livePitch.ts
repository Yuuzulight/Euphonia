import { useEffect, useRef, useState } from "react";
import { PitchDetector } from "pitchy";
import { LEVEL_GATE_DB } from "./calibration";
import { resonanceRaw } from "./resonance";
import { t } from "../i18n";

export const MIN_HZ = 60;
export const MAX_HZ = 1100;
const MIN_CLARITY = 0.8;
const UPDATE_MS = 50; // ~20 updates per second

export const hzToCents = (hz: number, refHz: number): number =>
  hz > 0 && refHz > 0 && Number.isFinite(hz) && Number.isFinite(refHz)
    ? 1200 * Math.log2(hz / refHz)
    : 0;

// RMS level in dBFS, floored at -100 (also for empty or silent input).
export function rmsDb(wave: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < wave.length; i++) sum += wave[i] * wave[i];
  const rms = wave.length > 0 ? Math.sqrt(sum / wave.length) : 0;
  return rms > 0 ? Math.max(-100, 20 * Math.log10(rms)) : -100;
}

export type LiveRange = "speech" | "singing";
export const RANGE_HZ: Record<LiveRange, [number, number]> = {
  speech: [80, 400],
  singing: [100, 1100],
};

// Position of hz on a log axis: 0 at lo, 1 at hi (unclamped).
export const logFraction = (hz: number, lo: number, hi: number): number =>
  Math.log(hz / lo) / Math.log(hi / lo);

// The part of [from, to] that is visible in [lo, hi], or null if none.
export function clipBand(from: number, to: number, lo: number, hi: number): [number, number] | null {
  const a = Math.max(from, lo);
  const b = Math.min(to, hi);
  return a < b ? [a, b] : null;
}

// Ring buffer: drop the oldest sample, append v (NaN = gap).
export function pushSample(buf: Float32Array, v: number | null): void {
  buf.copyWithin(0, 1);
  buf[buf.length - 1] = v ?? NaN;
}

export interface LivePitch {
  hz: number | null;
  clarity: number;
  levelDb: number;
  // Null below LEVEL_GATE_DB. Voiced (f0 passed) and unvoiced readings are on different scales.
  resonanceRaw: number | null;
  resonanceVoiced: boolean;
  error: string | null;
}

const IDLE: LivePitch = {
  hz: null, clarity: 0, levelDb: -100, resonanceRaw: null, resonanceVoiced: false, error: null,
};

// onTick fires once per analysis tick with the voiced pitch (or null).
export function useLivePitch(
  stream: MediaStream | null,
  onTick?: (hz: number | null) => void,
): LivePitch {
  const [live, setLive] = useState<LivePitch>(IDLE);
  const tickRef = useRef(onTick);
  tickRef.current = onTick;

  useEffect(() => {
    setLive(IDLE);
    if (!stream) return;
    let raf = 0;
    let ctx: AudioContext | null = null;
    let cancelled = false;

    (async () => {
      try {
        ctx = new AudioContext();
        if (ctx.state === "suspended") await ctx.resume();
        if (cancelled) return;
        const c = ctx;
        const analyser = c.createAnalyser();
        analyser.fftSize = 4096; // ~85 ms at 48 kHz: several periods of a 60 Hz voice
        c.createMediaStreamSource(stream).connect(analyser);
        const detector = PitchDetector.forFloat32Array(analyser.fftSize);
        const wave = new Float32Array(analyser.fftSize);
        const db = new Float32Array(analyser.frequencyBinCount);
        const mags = new Float32Array(analyser.frequencyBinCount);
        let last = 0;

        const tick = (now: number) => {
          raf = requestAnimationFrame(tick);
          if (now - last < UPDATE_MS) return;
          last = now;
          analyser.getFloatTimeDomainData(wave);
          const [pitch, clarity] = detector.findPitch(wave, c.sampleRate);
          const voiced = clarity >= MIN_CLARITY && pitch >= MIN_HZ && pitch <= MAX_HZ;
          const levelDb = rmsDb(wave);
          let resonance: number | null = null;
          // Above the gate, voiced or not, so whisper still gets a resonance reading.
          // Read every tick so the analyser's smoothing never blends in a stale pre-silence spectrum.
          analyser.getFloatFrequencyData(db);
          if (voiced || levelDb >= LEVEL_GATE_DB) {
            for (let i = 0; i < db.length; i++) mags[i] = Math.pow(10, db[i] / 20);
            if (levelDb >= LEVEL_GATE_DB) resonance = resonanceRaw(mags, c.sampleRate, voiced ? pitch : null);
          }
          tickRef.current?.(voiced ? pitch : null);
          setLive({
            hz: voiced ? pitch : null,
            clarity,
            levelDb,
            resonanceRaw: resonance,
            resonanceVoiced: resonance != null && voiced,
            error: null,
          });
        };
        raf = requestAnimationFrame(tick);
      } catch (e) {
        void ctx?.close();
        ctx = null;
        if (!cancelled)
          setLive({ ...IDLE, error: t("Couldn't start pitch analysis: {error}", { error: e instanceof Error ? e.message : String(e) }) });
      }
    })();

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      void ctx?.close();
    };
  }, [stream]);

  return live;
}
