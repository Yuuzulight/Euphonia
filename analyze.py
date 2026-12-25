"""Voice training analyzer 💗

Analyzes a recording with YIN and LPC and adds it to the dashboard.

Two layers of analysis run on every recording:
  1. Standard summary metrics (pitch, formants, voice quality, intensity) →
     appended to recordings.json for the permanent dashboard cards.
  2. Detailed register & phrasing analysis (frame-level F0 contour, register
     stability, silence-based phrase segmentation, per-phrase boundary
     behavior) → written to dashboard-react/public/analysis/<id>.json for the
     permanent "Register & phrasing" visualizer, plus a few headline numbers
     folded into the recording entry.

Usage:
    uv run analyze.py "/path/to/recording.mp3" --label "trying to be louder"
    uv run analyze.py "clip.wav" --label "pitch + bright resonance" --note "felt strained"
    uv run analyze.py "clip.wav" --label "..." --register-floor 130

recordings.json (repo root) is the source of truth. The React app in
dashboard-react/ reads everything from its public/ dir at runtime.
"""

from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
import tempfile
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT / "dashboard-react" / "public" / "wasm"))
from analysis_core import Sound, analyze, analyze_register, DEFAULT_REGISTER_FLOOR


@dataclass(frozen=True)
class Paths:
    recordings_json: Path
    mirror_recordings_json: Path | None  # dev workflow only; None when --output-root is used
    audio_dir: Path
    analysis_dir: Path


def resolve_paths(output_root: str | None) -> Paths:
    """Default (no output_root): today's dev-workflow layout, dual-written
    (repo-root recordings.json = source of truth, dashboard-react/public/
    mirrored for the Vite dev server). With output_root (the desktop app's
    per-user data dir): a single self-contained location, no mirror."""
    if output_root is None:
        app_public = ROOT / "dashboard-react" / "public"
        return Paths(
            recordings_json=ROOT / "recordings.json",
            mirror_recordings_json=app_public / "recordings.json",
            audio_dir=app_public / "audio",
            analysis_dir=app_public / "analysis",
        )
    root = Path(output_root)
    return Paths(
        recordings_json=root / "recordings.json",
        mirror_recordings_json=None,
        audio_dir=root / "audio",
        analysis_dir=root / "analysis",
    )


def to_wav_mono(src: Path) -> Path:
    """Convert any audio file to a temp mono WAV for analysis via ffmpeg."""
    if src.suffix.lower() == ".wav":
        return src
    tmp = Path(tempfile.mkdtemp()) / "analysis.wav"
    ffmpeg_bin = os.environ.get("FFMPEG_BIN", "ffmpeg")
    subprocess.run(
        [ffmpeg_bin, "-y", "-i", str(src), "-ac", "1", "-ar", "44100", str(tmp)],
        check=True,
        capture_output=True,
    )
    return tmp


def load_recordings(paths: Paths) -> list[dict]:
    if paths.recordings_json.exists():
        return json.loads(paths.recordings_json.read_text())
    return []


def save_recordings(paths: Paths, recordings: list[dict]) -> None:
    payload = json.dumps(recordings, indent=2)
    paths.recordings_json.parent.mkdir(parents=True, exist_ok=True)
    paths.recordings_json.write_text(payload)
    if paths.mirror_recordings_json is not None:
        paths.mirror_recordings_json.parent.mkdir(parents=True, exist_ok=True)
        paths.mirror_recordings_json.write_text(payload)


def backfill(paths: Paths) -> None:
    """Recompute metrics for every existing recording from its stored audio,
    preserving id/label/note/date. Use after adding a new metric (e.g. weight)."""
    recordings = load_recordings(paths)
    if not recordings:
        raise SystemExit("No recordings to backfill.")
    paths.analysis_dir.mkdir(parents=True, exist_ok=True)
    for entry in recordings:
        src = paths.audio_dir / Path(entry["audio"]).name
        if not src.exists():
            print(f"⚠️  #{entry['id']}: audio not found ({src}) — skipped")
            continue
        wav = to_wav_mono(src) if src.suffix.lower() != ".wav" else src
        sound = Sound(str(wav))
        floor = entry.get("register", {}).get("floor_hz", DEFAULT_REGISTER_FLOOR)
        entry.update(analyze(sound))
        detail, register = analyze_register(sound, floor)
        entry["register"] = register
        (paths.analysis_dir / f"{entry['id']}.json").write_text(json.dumps(detail))
        print(f"✅ #{entry['id']} backfilled — weight {entry['weight']}")
    recordings.sort(key=lambda r: r["id"])
    save_recordings(paths, recordings)
    print("💗 Backfill complete.")


def main() -> None:
    # Keep the pipe's native encoding, escaping unsupported filenames and
    # status symbols. This also covers argparse help on Windows.
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(errors="backslashreplace")
    parser = argparse.ArgumentParser(description="Analyze a voice training recording 💗")
    parser.add_argument("audio", nargs="?", help="Path to the audio file (mp3/m4a/wav/...)")
    parser.add_argument("--label", help="What you were trying this take")
    parser.add_argument("--note", default="", help="Optional extra note")
    parser.add_argument("--date", default="", help="Override date (YYYY-MM-DD); defaults to today")
    parser.add_argument(
        "--register-floor", type=float, default=DEFAULT_REGISTER_FLOOR,
        help=f"Hz below which the voice has crashed out of register (default {DEFAULT_REGISTER_FLOOR:g})",
    )
    parser.add_argument(
        "--id", type=int, default=None,
        help="Force this recording id (e.g. insert an older take as #1). Default: next available.",
    )
    parser.add_argument(
        "--backfill", action="store_true",
        help="Recompute metrics for ALL existing recordings from their stored audio "
             "(preserves id/label/note/date). Use after adding a new metric.",
    )
    parser.add_argument(
        "--output-root", default=None,
        help="Write recordings.json/audio/analysis under this directory instead of "
             "the repo's default dev layout (used by the desktop app).",
    )
    args = parser.parse_args()
    paths = resolve_paths(args.output_root)

    if args.backfill:
        backfill(paths)
        return

    if not args.audio:
        raise SystemExit("❌ Provide an audio file, or use --backfill.")
    if not args.label:
        raise SystemExit("❌ --label is required when analyzing a new recording.")

    src = Path(args.audio).expanduser()
    if not src.exists():
        raise SystemExit(f"❌ File not found: {src}")

    paths.audio_dir.mkdir(parents=True, exist_ok=True)
    paths.analysis_dir.mkdir(parents=True, exist_ok=True)
    recordings = load_recordings(paths)
    if args.id is not None:
        if any(r["id"] == args.id for r in recordings):
            raise SystemExit(f"❌ id {args.id} already exists — pick another or renumber first.")
        rec_id = args.id
    else:
        rec_id = (max((r["id"] for r in recordings), default=0)) + 1

    needs_convert = src.suffix.lower() != ".wav"
    wav_path = to_wav_mono(src) if needs_convert else src
    print(f"🎧 Analyzing entry #{rec_id}: {src.name} ...")
    sound = Sound(str(wav_path))
    metrics = analyze(sound)
    detail, register = analyze_register(sound, args.register_floor)

    playback_name = f"{rec_id:03d}{src.suffix.lower()}"
    shutil.copy2(src, paths.audio_dir / playback_name)
    (paths.analysis_dir / f"{rec_id}.json").write_text(json.dumps(detail))

    entry = {
        "id": rec_id,
        "label": args.label,
        "note": args.note,
        "date": args.date or datetime.now().strftime("%Y-%m-%d"),
        "source_file": src.name,
        "audio": f"audio/{playback_name}",
        "detail": f"analysis/{rec_id}.json",
        **metrics,
        "register": register,
    }
    recordings.append(entry)
    recordings.sort(key=lambda r: r["id"])
    save_recordings(paths, recordings)

    p, f = metrics["pitch"], metrics["formants"]
    print(
        f"✅ Done!  pitch ~{p['mean_hz']} Hz, F1/F2/F3 = "
        f"{f['f1_hz']}/{f['f2_hz']}/{f['f3_hz']} Hz, loudness "
        f"{metrics['intensity']['mean_db']} dB"
    )
    print(
        f"🎚️  Register: {register['in_register_pct']}% in-register · "
        f"phrase endings landed {register['phrases_landed_pct']}% · "
        f"sub-register by position {register['onset_sub_pct']}/"
        f"{register['mid_sub_pct']}/{register['offset_sub_pct']}% "
        f"(onset/mid/offset)"
    )
    print("💗 Saved. Run the React dashboard (npm run dev) and refresh.")


if __name__ == "__main__":
    main()
