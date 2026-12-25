"""Shared NumPy analysis for the CLI and Pyodide."""
import math
import statistics
import wave
from functools import cached_property

import numpy as np


def yin(frame, rate, floor=75., ceiling=500.):
    """Fixed-overlap squared differences and CMND (de Cheveigne & Kawahara, 2002)."""
    limit = min(math.ceil(rate / floor) + 1, len(frame) // 2)
    start = max(2, int(rate / ceiling))
    if limit <= start or np.std(frame) < 1e-5:
        return 0.
    n = len(frame) - limit
    # Sliding energy plus cross-correlation avoids a lag x sample matrix.
    energy = np.r_[0., np.cumsum(frame * frame)]
    diff = energy[n] + energy[n:] - energy[:-n] - 2 * np.correlate(frame, frame[:n])
    diff = np.maximum(diff[1:], 0.)
    cmnd = np.r_[1., diff * np.arange(1, limit + 1) / np.maximum(diff.cumsum(), 1e-20)]
    # Test the first credible period before applying bounds. Skipping short
    # lags lets multiples of an above-ceiling period masquerade as speech.
    for i in range(2, limit):
        a, b, c = cmnd[i-1:i+2]
        if b < .15 and a > b <= c:
            lag = i + .5 * (a - c) / (a + c - 2*b)
            hz = rate / lag
            if floor * .998 <= hz <= ceiling * 1.002:
                return min(ceiling, max(floor, hz))
            return 0.
    return 0.


def lpc_poles(x, rate, order=10):
    """Autocorrelation LPC via Levinson-Durbin. Return (Hz, bandwidth Hz)."""
    if len(x) <= order or not np.isfinite(x).all():
        return []
    x = (x - np.mean(x)) * np.hamming(len(x))
    r = np.array([x[k:] @ x[:len(x)-k] for k in range(order + 1)])
    error = r[0]
    coeff = np.ones(1)
    for k in range(1, order + 1):
        if error <= 1e-12:
            return []
        reflection = -(coeff @ r[k:0:-1]) / error
        if not math.isfinite(reflection) or abs(reflection) >= 1:
            return []
        coeff = np.r_[coeff, 0.] + reflection * np.r_[0., coeff[::-1]]
        error *= 1 - reflection**2
    peaks = []
    for pole in np.roots(coeff):
        if pole.imag <= 0:
            continue
        hz = float(np.angle(pole)) * rate / (2 * math.pi)
        bw = -math.log(abs(pole)) * rate / math.pi
        if 150 < hz < rate/2 - 100 and 0 < bw < 600:
            peaks.append((hz, bw))
    return sorted(peaks)


class Sound:
    def __init__(self, path):
        with wave.open(str(path), "rb") as wav:
            self.rate = wav.getframerate()
            width = wav.getsampwidth()
            raw = wav.readframes(wav.getnframes())
            if width == 3:
                b = np.frombuffer(raw, "u1").reshape(-1, 3).astype(np.int32)
                values = b[:, 0] + 256*b[:, 1] + ((b[:, 2] ^ 128) - 128)*65536
            else:
                values = np.frombuffer(raw, {1:"u1", 2:"<i2", 4:"<i4"}[width])
            mono = values.reshape(-1, wav.getnchannels()).mean(axis=1)
            if not len(mono):
                raise ValueError("Empty PCM recording")
            self.samples = (mono - (128 if width == 1 else 0)) / 2**(8*width-1)
        self.duration = len(mono) / self.rate
        self.times = np.arange(0, self.duration, .01)

    def frame(self, t, span):
        n = round(span * self.rate)
        start = max(0, min(round(t*self.rate) - n//2, len(self.samples)-n))
        return self.samples[start:start+n]

    @cached_property
    def pitch(self):
        return np.array([yin(self.frame(t, .04), self.rate) for t in self.times])

    @cached_property
    def levels(self):
        return np.array([20 * math.log10(max(np.std(self.frame(t, .03)), 1e-10) / 2e-5)
                         for t in self.times])

    def poles(self, t, ceiling):
        x = self.frame(t, .035)
        rate = min(self.rate, int(2 * ceiling))
        if rate < self.rate:
            # Fourier low-pass and resample before fitting five pole pairs.
            n = round(len(x) * rate / self.rate)
            x = np.fft.irfft(np.fft.rfft(x), n=n) * n / len(x)
        return lpc_poles(x[1:] - .97*x[:-1], rate)


def segment_phrases(sound):
    active = np.flatnonzero(sound.levels >= max(-20, sound.levels.max() - 25))
    if not len(active):
        return []
    groups = np.split(active, np.flatnonzero(np.diff(active) > 10) + 1)
    return [(float(g[0])*.01, min(sound.duration, float(g[-1]+1)*.01))
            for g in groups if g[-1]-g[0] >= 4]


# Pitch search range (Hz). Wide enough for a feminizing voice without octave errors.
PITCH_FLOOR = 75.0
PITCH_CEILING = 500.0
# Formant ceiling: 5500 Hz is the standard reference for a feminine vocal tract.
FORMANT_CEILING = 5500.0
# Default register floor (Hz): below this, the voice has "crashed" out of the
# trained register back toward chest/male pitch. Adjustable via --register-floor.
DEFAULT_REGISTER_FLOOR = 130.0
# Semitone reference (Hz). Only matters for absolute st values; variation (SD)
# is reference-independent.
SEMITONE_REF = 100.0


def clean(value: float | None) -> float | None:
    """Round and convert NaN/inf to None so it serializes cleanly to JSON."""
    if value is None:
        return None
    if isinstance(value, float) and (math.isnan(value) or math.isinf(value)):
        return None
    return round(float(value), 2)


def hz_to_st(hz: float, ref: float = SEMITONE_REF) -> float:
    """Convert a frequency to semitones — the perceptual scale for pitch."""
    return 12.0 * math.log2(hz / ref)


def sd(values: list[float]) -> float | None:
    """Sample standard deviation, or None if too few values."""
    return statistics.stdev(values) if len(values) >= 2 else None


def _iseli_correction(f_harmonic: float, f_formant: float, bw_formant: float,
                      fs: float) -> float:
    """Iseli–Alwan (2007) vocal-tract correction for one formant, in dB.

    Models a formant as a single pole pair at frequency `f_formant` with
    bandwidth `bw_formant`. Returns the dB boost that pole adds to the spectrum
    at frequency `f_harmonic` (sampling rate `fs`). Subtracting this from a
    measured harmonic amplitude recovers the *source* amplitude — removing the
    resonance (filter) contribution. Eq. (5)–(6) of Iseli, Shue & Alwan,
    "Age, sex, and vowel dependencies of the relationship between source and
    vocal-tract characteristics" (JASA 2007), as implemented in VoiceSauce.
    """
    # Pole location on the unit circle (z = r·e^{jθ}).
    r = math.exp(-math.pi * bw_formant / fs)
    omega = 2 * math.pi * f_formant / fs
    omega_h = 2 * math.pi * f_harmonic / fs
    # |H(e^{jw})|^2 contribution of this conjugate pole pair, normalised at DC.
    # Correction = 10·log10( numerator / denominator ).
    num = (r**2 - 2 * r * math.cos(omega) + 1) ** 2
    den = (
        (r**2 - 2 * r * math.cos(omega + omega_h) + 1)
        * (r**2 - 2 * r * math.cos(omega - omega_h) + 1)
    )
    if den <= 0 or num <= 0:
        return 0.0
    return 10.0 * math.log10(num / den)


def _harmonic_db(spec_freqs: np.ndarray, spec_db: np.ndarray, target_hz: float,
                 f0: float) -> float | None:
    """Peak-pick the harmonic amplitude (dB) nearest `target_hz` by searching a
    ±F0/2 window of a narrowband magnitude spectrum and taking the local max."""
    if target_hz <= 0 or f0 <= 0:
        return None
    half = max(f0 * 0.5, 20.0)
    mask = (spec_freqs >= target_hz - half) & (spec_freqs <= target_hz + half)
    if not mask.any():
        return None
    vals = spec_db[mask]
    peak = float(np.max(vals))
    if math.isnan(peak) or math.isinf(peak):
        return None
    return peak


def spectral_weight(sound: Sound) -> dict:
    """Vocal *weight* via **corrected H1*–A3*** — the Iseli–Alwan (2007) source
    spectral-tilt measure (as used in VoiceSauce).

    Operates ONLY on voiced frames (gated by the pitch track — no consonants or
    silence). Per voiced frame we measure, from a windowed narrowband FFT:
      - H1 = amplitude (dB) of the harmonic nearest F0,
      - A3 = amplitude (dB) of the harmonic nearest F3,
    then **formant-correct** both with the Iseli–Alwan vocal-tract model (each of
    F1–F3 treated as a pole with its bandwidth; we subtract the formant boost so
    we recover the *source* amplitude). This is the crucial difference from a raw
    alpha ratio. LPC supplies frequencies and bandwidths.
    The headline value is mean **corrected H1*–A3*** over voiced frames (dB).
    Larger H1*–A3* = steeper source roll-off = LIGHTER (more feminine); smaller
    (flatter) = HEAVIER. (Opposite direction from the old alpha ratio.)

    Returns:
      - h1a3c_db: mean corrected H1*–A3* over voiced frames (the headline).
      - h1a3_db:  mean UNcorrected H1–A3 over voiced frames (cheap secondary).
      - tilt_db_khz: LTAS regression slope (dB/kHz), kept as a legacy secondary.
    """
    fs = sound.rate
    dur = sound.duration
    f0s, ts = sound.pitch, sound.times
    voiced = [(float(t), float(f)) for t, f in zip(ts, f0s) if f > 0]
    max_frames = 250
    if len(voiced) > max_frames:
        step = len(voiced) / max_frames
        voiced = [voiced[int(i * step)] for i in range(max_frames)]

    h1a3c_vals: list[float] = []
    h1a3_vals: list[float] = []

    for t, f0 in voiced:
        # Narrowband windowed spectrum around this frame (>=3 pitch periods for
        # frequency resolution to separate harmonics).
        win = max(0.025, 3.0 / f0)
        t0 = t - win / 2
        t1 = t + win / 2
        if t0 < 0 or t1 > dur:
            continue
        seg = sound.samples[round(t0*fs):round(t1*fs)]
        power = abs(np.fft.rfft(seg*np.hamming(len(seg))))**2
        freqs = np.fft.rfftfreq(len(seg), 1/fs)
        with np.errstate(divide="ignore"):
            spec_db = 10.0 * np.log10(np.where(power > 0, power, np.nan))

        fb = dict(enumerate(sound.poles(t, FORMANT_CEILING), 1))
        if len(fb) < 3:
            continue
        h1 = _harmonic_db(freqs, spec_db, f0, f0)
        # A3 = harmonic nearest F3.
        f3 = fb[3][0]
        k3 = max(1, round(f3 / f0))
        a3 = _harmonic_db(freqs, spec_db, k3 * f0, f0)
        if h1 is None or a3 is None:
            continue

        # Iseli–Alwan correction: subtract each formant's boost at the harmonic
        # frequency to recover the source amplitude. H1 is near F0 → correct it
        # against all three poles; A3 sits at F3 → correct against all three too.
        h1_corr = h1
        a3_corr = a3
        for n in (1, 2, 3):
            fn, bn = fb[n]
            h1_corr -= _iseli_correction(f0, fn, bn, fs)
            a3_corr -= _iseli_correction(k3 * f0, fn, bn, fs)

        h1a3c = h1_corr - a3_corr
        h1a3 = h1 - a3
        if not (math.isnan(h1a3c) or math.isinf(h1a3c)):
            h1a3c_vals.append(h1a3c)
        if not (math.isnan(h1a3) or math.isinf(h1a3)):
            h1a3_vals.append(h1a3)

    h1a3c = float(np.mean(h1a3c_vals)) if h1a3c_vals else None
    h1a3 = float(np.mean(h1a3_vals)) if h1a3_vals else None


    # Average windowed power in roughly 100 Hz bins.
    size = round(fs / 10)
    blocks = sound.samples[:len(sound.samples)//size*size].reshape(-1, size)
    tilt = None
    if len(blocks):
        power = np.mean(abs(np.fft.rfft(blocks*np.hanning(size)))**2, axis=0)
        bands = power[5:505]
        bands = bands[:len(bands)//10*10].reshape(-1, 10).mean(axis=1)
        if np.count_nonzero(bands) >= 4:
            tilt = float(np.polyfit(np.arange(len(bands))*.1, 10*np.log10(bands+1e-24), 1)[0])
    return {
        "h1a3c_db": clean(h1a3c),
        "h1a3_db": clean(h1a3),
        "tilt_db_khz": clean(tilt),
    }


def vowel_formants(sound: Sound) -> dict:
    limit = sound.levels.max() - 10
    cand_ts = sound.times[(sound.pitch > 0) & (sound.levels >= limit)].tolist()
    max_frames = 300
    if len(cand_ts) > max_frames:
        step = len(cand_ts) / max_frames
        cand_ts = [cand_ts[int(k * step)] for k in range(max_frames)]

    def measure(ceiling: float) -> dict[int, list[float]]:
        rows = []
        for t in cand_ts:
            peaks = sound.poles(t, ceiling)
            if len(peaks) < 3:
                continue
            f1, f2, f3 = [f for f, _ in peaks[:3]]
            if not (250.0 <= f1 <= 1000.0):  # plausible vowel F1
                continue
            rows.append((t, f1, f2, f3))
        # Stability gate: drop frames where F2 jumps vs the previous kept frame
        # (transitions/glides). Keep the steady vowel cores.
        out: dict[int, list[float]] = {1: [], 2: [], 3: []}
        prev_f2 = None
        for _t, f1, f2, f3 in rows:
            if prev_f2 is not None and abs(f2 - prev_f2) > 150.0:
                prev_f2 = f2
                continue
            out[1].append(f1)
            out[2].append(f2)
            out[3].append(f3)
            prev_f2 = f2
        return out

    # Measure at both ceilings; pick the one with the tighter F2 spread (cleaner
    # track), as long as it yields enough vowel frames.
    best = None
    best_spread = float("inf")
    for ceiling in (FORMANT_CEILING, 5000.0):
        fv = measure(ceiling)
        if len(fv[2]) < 5:
            continue
        spread = statistics.pstdev(fv[2])
        if spread < best_spread:
            best_spread = spread
            best = fv
    if best is None:
        best = measure(FORMANT_CEILING)

    return {n: (statistics.median(best[n]) if best[n] else None) for n in (1, 2, 3)}


def analyze(sound: Sound) -> dict:
    """Standard summary metrics for the permanent dashboard cards."""
    duration = sound.duration
    voiced = sound.pitch[sound.pitch > 0]
    mean_f0, min_f0, max_f0, median_f0 = (
        float(fn(voiced)) if len(voiced) else math.nan
        for fn in (np.mean, np.min, np.max, np.median)
    )
    sd_f0 = sd(voiced.tolist())
    mean_formant = vowel_formants(sound)
    levels = sound.levels
    mean_int = 10 * math.log10(np.mean(10**(levels/10)))
    min_int, max_int = levels.min(), levels.max()

    return {
        "duration_s": clean(duration),
        "pitch": {
            "mean_hz": clean(mean_f0),
            "median_hz": clean(median_f0),
            "min_hz": clean(min_f0),
            "max_hz": clean(max_f0),
            "range_hz": clean(max_f0 - min_f0) if not (math.isnan(min_f0) or math.isnan(max_f0)) else None,
            "sd_hz": clean(sd_f0),
        },
        "formants": {
            "f1_hz": clean(mean_formant[1]),
            "f2_hz": clean(mean_formant[2]),
            "f3_hz": clean(mean_formant[3]),
        },
        # Keep the schema without fabricating cycle-level estimates.
        "voice_quality": {
            "hnr_db": None,
            "jitter_pct": None,
            "shimmer_pct": None,
        },
        "intensity": {
            "mean_db": clean(mean_int),
            "min_db": clean(min_int),
            "max_db": clean(max_int),
        },
        "weight": spectral_weight(sound),
    }


def analyze_register(sound: Sound, floor: float) -> tuple[dict, dict]:
    """Detailed register & phrasing analysis.

    Returns (detail, headline) where `detail` is the heavy per-frame/per-phrase
    payload written to public/analysis/<id>.json and `headline` is the compact
    summary folded into the recording entry for the dashboard cards.
    """
    f0, times = sound.pitch, sound.times
    duration = sound.duration

    # Full timeline for the contour chart (null where unvoiced).
    frames_t = [round(float(t), 3) for t in times]
    frames_hz = [round(float(h), 1) if h > 0 else None for h in f0]
    voiced = [(float(t), float(h)) for t, h in zip(times, f0) if h > 0]

    # ---- per-phrase boundary behavior + positional sub-register counts ----
    spans = segment_phrases(sound)
    phrases: list[dict] = []
    # [sub_count, total] per third of a phrase
    bins = {"onset": [0, 0], "mid": [0, 0], "offset": [0, 0]}
    for t0, t1 in spans:
        pv = [(t, h) for (t, h) in voiced if t0 <= t <= t1]
        if not pv:
            continue
        dur = (t1 - t0) or 1e-9
        onset_win = [h for (t, h) in pv if t - t0 <= 0.08] or [pv[0][1]]
        offset_win = [h for (t, h) in pv if t1 - t <= 0.12] or [pv[-1][1]]
        onset_hz = statistics.fmean(onset_win)
        offset_hz = statistics.fmean(offset_win)
        hzs = [h for (_, h) in pv]
        phrases.append({
            "start": round(t0, 3),
            "end": round(t1, 3),
            "onset_hz": round(onset_hz, 1),
            "offset_hz": round(offset_hz, 1),
            "min_hz": round(min(hzs), 1),
            "started_in_register": onset_hz >= floor,
            "ended_in_register": offset_hz >= floor,
            "sub_register_pct": round(100 * sum(h < floor for h in hzs) / len(hzs), 1),
        })
        for t, h in pv:
            rel = (t - t0) / dur
            b = "onset" if rel < 1 / 3 else "mid" if rel < 2 / 3 else "offset"
            bins[b][1] += 1
            if h < floor:
                bins[b][0] += 1

    def pct(b: list[int]) -> float | None:
        return round(100 * b[0] / b[1], 1) if b[1] else None

    # ---- overall register stability ---------------------------------------
    all_hz = [h for (_, h) in voiced]
    in_reg = [h for h in all_hz if h >= floor]
    in_register_pct = round(100 * len(in_reg) / len(all_hz), 1) if all_hz else None
    semitones_sd = clean(sd([hz_to_st(h) for h in all_hz]))
    in_register_semitones_sd = clean(sd([hz_to_st(h) for h in in_reg]))
    landed = sum(p["ended_in_register"] for p in phrases)
    landed_pct = round(100 * landed / len(phrases)) if phrases else None

    headline = {
        "floor_hz": floor,
        "in_register_pct": in_register_pct,
        "semitones_sd": semitones_sd,
        "in_register_semitones_sd": in_register_semitones_sd,
        "onset_sub_pct": pct(bins["onset"]),
        "mid_sub_pct": pct(bins["mid"]),
        "offset_sub_pct": pct(bins["offset"]),
        "phrases_landed_pct": landed_pct,
        "n_phrases": len(phrases),
    }
    detail = {
        "register_floor_hz": floor,
        "semitone_ref_hz": SEMITONE_REF,
        "duration_s": round(duration, 2),
        "time_step": 0.01,
        "frames": {"t": frames_t, "hz": frames_hz},
        "phrases": phrases,
        "summary": headline,
    }
    return detail, headline
