"""Run serially with python -m unittest scripts.test_clean_analysis."""
import io
import json
import math
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch
import wave

import numpy as np

import analyze
from analysis_core import yin, lpc_poles

ROOT = Path(__file__).resolve().parents[1]


class AnalysisTests(unittest.TestCase):
    def test_voicing(self):
        for frame in (np.zeros(800), np.ones(800), np.random.default_rng(42).normal(size=800)):
            self.assertEqual(yin(frame, 16000), 0.)

    def test_above_ceiling(self):
        for rate in (16000, 44100):
            for hz in (550, 600, 900):
                with self.subTest(rate=rate, hz=hz):
                    frame = np.sin(2*np.pi*hz*np.arange(round(rate*.04))/rate)
                    self.assertEqual(yin(frame, rate), 0.)

    def test_invalid_lpc(self):
        with patch("numpy.roots", side_effect=AssertionError):
            for bad in (math.nan, math.inf, -math.inf):
                x = np.arange(128, dtype=float)
                x[40] = bad
                self.assertEqual(lpc_poles(x, 16000), [])

    def test_short_clip(self):
        with patch("numpy.roots", side_effect=AssertionError):
            for n in (0, 1, 10):
                x = np.arange(n, dtype=float)
                self.assertEqual(lpc_poles(x, 16000), [])
                self.assertEqual(yin(x, 16000), 0.)
            row = self.run_pcm(np.array([.25]), 16000)
            self.assertIsNone(row["pitch"]["mean_hz"])
            self.assertIsNone(row["formants"]["f1_hz"])

    def test_legacy_pipe(self):
        for encoding in ("cp1252", "ascii"):
            buf = io.BytesIO()
            with io.TextIOWrapper(buf, encoding=encoding) as stream, patch.object(sys, "stdout", stream):
                self.run_pcm(np.zeros(800), 16000)
                stream.flush()
                self.assertEqual(stream.encoding, encoding)
                self.assertIn("Saved.", buf.getvalue().decode(encoding))

    def test_pitch(self):
        for rate in (16000, 44100):
            for hz in (75, 103.7, 220, 329.63, 440, 500):
                phase = np.arange(round(rate*.04)) * (2*math.pi*hz/rate)
                for frame in (np.sin(phase), .5*np.sin(phase)+np.sin(2*phase)+.4*np.sin(3*phase)):
                    with self.subTest(rate=rate, hz=hz):
                        found = yin(frame, rate)
                        self.assertLess(abs(found-hz), .35)
                        self.assertLess(abs(1200*math.log2(found/hz)), 2)

    def test_vowel_filter(self):
        rate = 11000
        target = [500, 1500, 2500, 3500, 4500]
        # Five damped resonators excited by a 100 Hz pulse train.
        x = np.zeros(rate//2)
        x[::110] = 1
        for f in target:
            radius = math.exp(-math.pi*85/rate)
            a = 2*radius*math.cos(2*math.pi*f/rate)
            x[1] += a*x[0]
            for i in range(2, len(x)):
                x[i] += a*x[i-1] - radius**2*x[i-2]
        peaks = lpc_poles(x, rate)
        np.testing.assert_allclose([f for f, _ in peaks], target, atol=35)
        # Exercise actual windowing, pre-emphasis and vowel gating too.
        self.assertEqual(len(peaks), 5)
        # Add a first-order glottal spectral tilt before pre-emphasis.
        for i in range(1, len(x)):
            x[i] += .97*x[i-1]
        metrics = self.run_pcm(x / np.max(abs(x)), rate)
        self.assertAlmostEqual(metrics["pitch"]["mean_hz"], 100, delta=.1)
        np.testing.assert_allclose(list(metrics["formants"].values()), target[:3], atol=65)

    def run_pcm(self, samples, rate):
        with tempfile.TemporaryDirectory() as folder:
            src = Path(folder)/"take.wav"
            with wave.open(str(src), "wb") as out:
                out.setparams((2, 2, rate, 0, "NONE", ""))
                out.writeframes(np.repeat(samples*30000, 2).astype("<i2").tobytes())
            args = ["analyze.py", str(src), "--label", "test", "--output-root", folder]
            with patch.object(sys, "argv", args), patch("subprocess.run", side_effect=AssertionError):
                analyze.main()
            row = json.loads((Path(folder)/"recordings.json").read_text())[0]
            detail = json.loads((Path(folder)/row["detail"]).read_text())
            json.dumps([row, detail], allow_nan=False)
            self.assertEqual(detail["summary"], row["register"])
            return row

    def test_desktop_rate(self):
        row = self.run_pcm(np.sin(np.arange(8820)*2*np.pi*222/44100), 44100)
        self.assertAlmostEqual(row["pitch"]["mean_hz"], 222, delta=.1)
        self.assertEqual(row["register"]["in_register_pct"], 100)

    def test_silence_pcm(self):
        row = self.run_pcm(np.zeros(4410), 44100)
        self.assertIsNone(row["pitch"]["mean_hz"])
        self.assertEqual(row["register"]["n_phrases"], 0)

    def test_allowlist(self):
        config = (ROOT/"electron/electron-builder.yml").read_text(encoding="utf8")
        sources = [line.strip()[8:] for line in config.splitlines() if line.startswith("  - from: ")]
        self.assertEqual(sources, ["../dashboard-react/dist", "../dist-sidecar/analyze.exe",
                                   "../THIRD-PARTY-NOTICES.md", "../LICENSES/GPL-3.0.txt",
                                   "../NOTICE", "../LICENSE", "resources/icon.ico"])
        self.assertIn("to: sidecar/analyze.exe", config)
        self.assertIn("  - dist/main.js", config)
        self.assertIn("  - dist/preload.js", config)
        for line in config.splitlines():
            if line.strip().startswith("- "):
                self.assertNotRegex(line.lower(), r"ffmpeg|wasm|\.whl|recordings\.json|[ ]audio/|analysis/")
                if "*" in line:
                    self.assertIn(line.strip(), ['- "assets/*.js"', '- "assets/*.css"', '- "assets/*.woff2"'])
        self.assertFalse(list((ROOT/"dashboard-react/public").rglob("*.whl")))
