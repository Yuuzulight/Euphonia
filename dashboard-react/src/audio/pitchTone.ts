export const midiToHz = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);

export interface Note { start_s: number; dur_s: number; midi: number }
export interface ScheduledTone { startS: number; durS: number; hz: number }

// Notes -> tones at their start_s offset (relative to the first valid note, so rests are kept).
// Invalid notes (non-finite, dur <= 0, start < 0) are skipped.
export function scheduleTones(notes: Note[]): ScheduledTone[] {
  const ok = notes.filter(
    (n) => n && Number.isFinite(n.start_s) && Number.isFinite(n.dur_s) && Number.isFinite(n.midi) && n.dur_s > 0 && n.start_s >= 0,
  );
  const t0 = ok.length ? Math.min(...ok.map((n) => n.start_s)) : 0;
  return ok.map((n) => ({ startS: n.start_s - t0, durS: n.dur_s, hz: midiToHz(n.midi) }));
}

// Plays scheduled tones with a sine and short ramps (no clicks).
// Resolves when finished; `stop()` ends it early. The AudioContext is always closed.
export function playTones(notes: Note[]): { done: Promise<void>; stop: () => void } {
  const ctx = new AudioContext();
  const gain = ctx.createGain();
  gain.connect(ctx.destination);
  const base = ctx.currentTime + 0.05;
  let last: OscillatorNode | null = null;
  let lastEnd = -1;
  gain.gain.setValueAtTime(0, base);
  for (const { startS, durS, hz } of scheduleTones(notes)) {
    const t = base + startS;
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(hz, t);
    osc.connect(gain);
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.2, t + 0.03);
    gain.gain.setValueAtTime(0.2, t + Math.max(durS - 0.05, 0.03));
    gain.gain.linearRampToValueAtTime(0, t + durS);
    osc.start(t);
    osc.stop(t + durS);
    if (t + durS > lastEnd) {
      lastEnd = t + durS;
      last = osc;
    }
  }
  let finish!: () => void;
  const done = new Promise<void>((r) => (finish = r));
  const end = () => {
    finish();
    void ctx.close().catch(() => {});
  };
  if (last) (last as OscillatorNode).onended = end;
  else end();
  return { done, stop: () => end() };
}
