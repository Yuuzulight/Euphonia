// Pitch-robust "resonance" (brightness) reading for the live pitch-vs-resonance map.
//
// Chosen by a synthetic spike (signal model in resonance.test.ts: harmonics with a -12 dB/oct
// tilt through F1 = 600 Hz and a movable F2). Pitch sensitivity = (max - min over a 150..300 Hz
// sweep, 5 Hz steps, F2 1500) / |r(200,1800) - r(200,1200)|; pass bar <= 0.25.
// The error is a static pitch-dependent bias, not noise: sparse harmonics sample the narrow
// formant peaks at different points, so two speakers with the same tract but different f0 read
// differently. Time smoothing cannot remove it; only knowing f0 can.
//
// Without f0 (raw spectrum):
//   (a) spectral centroid                                         sweep 7.30   FAIL (F2 order wrong)
//   (c) centroid after 900 Hz boxcar smoothing                    sweep 5.65   FAIL (F2 order wrong)
//   (b) dB power ratio above/below 1500 Hz, 300-5000 Hz           sweep 1.27   FAIL
//       same, magnitude / sqrt-magnitude                          sweep 1.11 / 0.94
//       same, split 1700 Hz, power / magnitude                    sweep 0.56 / 0.49
// With f0 (envelope = peak near each harmonic, interpolated linearly in dB):
//       power ratio above/below 1500 Hz                           sweep 0.50
//       power ratio, split 1700 Hz                                sweep 0.18 (narrow sweet spot)
//   (d) mean dB 1500-5000 Hz minus mean dB 300-1500 Hz            sweep 0.135  PASS <- chosen
//       (d) with splits 1300..1800 Hz stays 0.13..0.20; linear interpolation: 0.18
// LO_HZ is load-bearing for (d): below the first harmonic the envelope is only held flat and
// that stretch grows with f0; including 0-300 Hz raises the sweep to 1.75.
// Without f0 (whisper, noise source) the raw-spectrum power ratio (b) is kept; its scale differs
// from (d), so the two paths are not directly comparable.
const SPLIT_HZ = 1500;
const LO_HZ = 300;
const HI_HZ = 5000;
const MIN_DB = -120; // dark-most value, also returned for silence
const MAX_DB = 120;
const FLOOR = 1e-10;

const clampDb = (v: number) => Math.min(MAX_DB, Math.max(MIN_DB, v));

// Spectral envelope in dB per bin: peak within +-f0/2 of each harmonic, linear in dB between them.
function envelopeDb(mags: Float32Array, binsPerF0: number): Float32Array {
  const xs: number[] = [];
  const ys: number[] = [];
  const half = Math.max(1, Math.floor(binsPerF0 / 2));
  for (let c = binsPerF0; Math.round(c) < mags.length; c += binsPerF0) {
    let best = 0;
    for (let i = Math.max(0, Math.round(c) - half); i <= Math.min(mags.length - 1, Math.round(c) + half); i++)
      best = Math.max(best, mags[i]);
    xs.push(c);
    ys.push(20 * Math.log10(Math.max(best, FLOOR)));
  }
  const out = new Float32Array(mags.length);
  let j = 0;
  for (let i = 0; i < out.length; i++) {
    if (xs.length < 2 || i <= xs[0]) out[i] = ys[0];
    else if (i >= xs[xs.length - 1]) out[i] = ys[ys.length - 1];
    else {
      while (xs[j + 1] < i) j++;
      out[i] = ys[j] + ((i - xs[j]) / (xs[j + 1] - xs[j])) * (ys[j + 1] - ys[j]);
    }
  }
  return out;
}

// Larger = brighter. mags: linear magnitudes, bin spacing sampleRate / (2 * mags.length).
// Pass the detected pitch as f0Hz when voiced; omit it (or null) for whisper / unvoiced input.
export function resonanceRaw(mags: Float32Array, sampleRate: number, f0Hz?: number | null): number {
  const binHz = sampleRate / (2 * mags.length);
  let total = 0;
  for (let i = 0; i < mags.length; i++) total += mags[i];
  if (!(total > 0)) return MIN_DB;

  if (f0Hz != null && Number.isFinite(f0Hz) && f0Hz > 0 && f0Hz / binHz >= 1) {
    const env = envelopeDb(mags, f0Hz / binHz);
    const lo = Math.max(LO_HZ, f0Hz); // never average the flat hold below the first harmonic
    let above = 0, nAbove = 0, below = 0, nBelow = 0;
    for (let i = Math.ceil(lo / binHz); i < env.length && i * binHz <= HI_HZ; i++) {
      if (i * binHz >= SPLIT_HZ) { above += env[i]; nAbove++; }
      else { below += env[i]; nBelow++; }
    }
    if (nAbove > 0 && nBelow > 0) return clampDb(above / nAbove - below / nBelow);
    // f0 so high that one band is empty: fall through to the raw-spectrum measure
  }

  let above = 0;
  let below = 0;
  for (let i = Math.ceil(LO_HZ / binHz); i < mags.length && i * binHz <= HI_HZ; i++) {
    const e = mags[i] * mags[i];
    if (i * binHz >= SPLIT_HZ) above += e;
    else below += e;
  }
  if (!(above + below > 0)) return MIN_DB;
  return clampDb(10 * Math.log10(above / below));
}

// Measured on real speech: the 21 VCTK reference clips run through this same measure
// (scripts/measure_clips.mjs, f0 passed): per-frame p5 -24.5, p50 -14.6, p95 -6.2. The earlier
// synthetic edges (-72/-57) sat 40+ dB below real voices and pinned the dot at the map edge.
// Still a population default: your own mic and voice differ, so calibrate in the Live tab.
// Within one speaker the reading follows Praat F2 frame by frame (median r +0.62, 21 of 21 > 0).
export const DEFAULT_EDGES = { dark: -23, bright: -7 };

// No-f0 (whisper) scale differs from DEFAULT_EDGES. Synthetic-only values (whisper model in
// resonance.test.ts, F2 1200 / 1800 Hz); they need a real-microphone check before being trusted.
export const DEFAULT_WHISPER_EDGES: { dark: number; bright: number } = { dark: -28.8, bright: -10.1 };
