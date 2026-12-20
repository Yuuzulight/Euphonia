<p align="center">
  <picture>
    <source srcset="assets/banner-dark.svg" media="(prefers-color-scheme: dark)">
    <img src="assets/banner-light.svg" alt="Euphonia — finding the sound that feels like you" width="820">
  </picture>
</p>

Euphonia is a voice-feminization training tool. Record yourself, and it analyzes the recording and surfaces clear, actionable metrics so you can track your progress over time.

Originally created by [scratchyone](https://github.com/scratchyone) as [voice-training-ui](https://github.com/scratchyone/voice-training-ui). This fork adds automated Gemini-powered insights, a standalone desktop app, and a browser version.

These metrics are grounded in established acoustic research, not professional clinical guidance. Treat Euphonia as one tool among several in your voice training toolkit, not a definitive assessment.

For results that are meaningfully comparable over time, read the same passage with a similar microphone setup each time. The Rainbow Passage is used as the reference passage throughout this guide.

## Preview

Here's the dashboard after a take — the headline metrics up top, then resonance, which is the cue that carries a voice beyond pitch alone. Every number is framed as a compass rather than a verdict, and each card explains what it's measuring and which direction is which.

![The Euphonia dashboard showing pitch, range, loudness, variability, clarity and steadiness cards above the resonance breakdown](HLdkXJnXwAAVpuS.jpg)

Shown in **blossom**, the default. There are eight themes — three light, five dark — switchable from the header or ⚙️ Settings.

There are three ways to use Euphonia, depending on your platform and how comfortable you are working in the code:

## Desktop app (recommended if you just want to use it)

Euphonia is available as a Windows desktop app. No terminal, no account, no API key — install it, open it, record a take, and everything works instantly, including a written insight for every take. All your recordings and data stay on your own machine, in your own user folder.

**Currently Windows-only**, latest release v0.5.1. A macOS build was part of the original plan but hasn't actually been built yet. If you're on a Mac, use the developer workflow below for now.

### 1. Install it

1. Go to the [**Releases page**](../../releases) and download the latest `Euphonia Setup *.exe`.
2. Run the installer.
3. Windows will show a blue **"Windows protected your PC"** warning. That's expected — the installer isn't code-signed (no certificate; not worth the cost for a small group of friends), not a sign anything's broken. Click **"More info"**, then **"Run anyway"**.
4. The installer runs with no further prompts and launches Euphonia when done.

From then on, Euphonia checks for new versions in the background and downloads them automatically. You'll see a small toast in the corner when one's ready, with a **"restart to update"** button, so there's no need to revisit the Releases page yourself.

### 2. Record your first take — no setup needed

1. Type a short label for what you're practicing (e.g. "Rainbow Passage, morning") in the box next to the record button.
2. Click **🎙️ record**, allow microphone access if Windows asks, and read your passage.
3. Click **⏹️ stop & analyze** when you're done. The app analyzes the recording locally, in a few seconds, and adds it to your dashboard.

For results you can actually compare over time, read the *same* passage with a *similar* microphone setup each time. I use the Rainbow Passage myself.

### 3. Read your results

The dashboard shows, for your latest take: pitch, resonance (formants), loudness, steadiness (jitter/shimmer), vocal weight, and a register/phrasing breakdown of where your voice stays in or falls out of your target range. Click any metric card to see the full scale, with your past takes and real reference voices plotted alongside so you can see where you sit. The **"What do these mean?"** section at the bottom explains each metric in plain language. Every number here is meant as a compass, not a judge — a hint toward what to work on next, never a verdict.

Prefer a different look? There are eight themes, three light and five dark, one click away from the moon/sun button in the header or the picker in **⚙️ Settings** — whichever you pick is remembered on this machine.

### 4. Get a written insight for a take

Click **✨ generate insight** under "Insights for this take" for a short, honest write-up of what's working and the single clearest thing to try next. It's generated instantly from the metrics above, no setup or account required, and cached once generated so opening the same take again won't regenerate it.

### 5. (Optional) Upgrade to richer, AI-written insights

The built-in insight above is deliberately simple and reliable. It can't misread your numbers, but it also can't vary its phrasing much. If you'd like more personalized, varied writing instead, add a free **Gemini API key**:

1. Click the **⚙️** button in the top-right corner, any time.
2. Go to [aistudio.google.com/apikey](https://aistudio.google.com/apikey), sign in with a Google account, and click **Create API key**.
3. Copy the key and paste it into the Settings screen.

Once a key is added, any take showing the built-in insight will offer a **"✨ upgrade to an AI-written insight"** button that swaps in the richer version. The key is stored encrypted on your machine and never sent anywhere except Google's Gemini API. Nothing else in the app changes or requires this — it's purely an upgrade, not a setup step.

### 6. Back up, or delete, your recordings

Open **⚙️ Settings** and click **💾 export all recordings** any time to save a full copy of your recordings, audio, and analysis to a folder of your choosing. It's a plain folder, not a locked-in format, so you can move or archive it however you like.

To remove a single take, use the small 🗑️ button on its card in **All recordings**. To clear your whole history at once, use **delete all recordings** in the Settings danger zone. Both ask for confirmation first and can't be undone, so back up first if you want to keep anything.

## Browser version (works on macOS, Linux, and mobile too)

**[mashironlabs.com/euphonia](https://mashironlabs.com/euphonia/)** — no install, no account. Works on any platform with a modern browser, phone included.

This runs the same Praat voice-analysis engine as the desktop app, compiled to WebAssembly. Audio and analysis stay in your browser. Recordings live in IndexedDB for the current browser profile and site. You can export or import a full backup from Settings.

If you used Euphonia on GitHub Pages, open the [legacy transfer page](https://yuuzulight.github.io/Euphonia/transfer/) in the same browser profile, download a full backup, and import it on the [Mashiron Labs transfer page](https://mashironlabs.com/euphonia/transfer/). The backup includes recordings, audio, analysis, saved insights, and an optional theme. Re-enter any Gemini API key on the new site.

Everything from the desktop app works the same way here: instant written insights, the optional Gemini upgrade, delete/export, register & phrasing analysis — including the same eight light/dark themes, switchable from the header button or **⚙️ Settings** and remembered on this device. The one thing missing is auto-update — just refresh the page for the latest version.

**Mobile:** the layout, the record → analyze → results flow, and the populated
dashboard have been checked at phone and tablet viewports, down to 320px wide,
with an automated audit (`scripts/audit_responsive.mjs`) covering horizontal
overflow, chart label legibility, touch target sizes and modal reachability.
That audit runs in browser viewport emulation, which is not the same as a real
handset — it can't tell you how iOS Safari's collapsing toolbar behaves or how
the record button falls under a thumb. Microphone capture in particular hasn't
been verified on physical hardware. If something misbehaves on your device,
[open an issue](../../issues).

## Developer workflow

This is how you'd customize Euphonia, add features, or get the deeper hand-authored insight style instead of the desktop app's automated template or Gemini insights.

Start with `ARCHITECTURE.md`. It covers how the app works end to end — the annotation system, the color and copy conventions, the analysis methodology — and documents the desktop app's architecture in depth if you want to build on it.

The difference from the other two paths is where insights come from. Rather than generating them in the UI, this one keeps authoring in the repo: you run `analyze.py` over a take, then write that recording's insight by hand against its metrics as an annotation entry, and the dashboard renders it. `.claude/skills/analyze-voice/SKILL.md` writes that routine out step by step.

If that sounds like more than you want, use the desktop app above instead.

## Building the desktop app

Prerequisites: **uv** (Python), **Node + npm**, and **ffmpeg** on your PATH for the dev build steps below. The packaged app bundles its own copy of ffmpeg for end users.

```fish
# 1. Build the dashboard UI
cd dashboard-react && npm install && npm run build && cd ..

# 2. Freeze the analyzer into a standalone executable
uv sync
uv run scripts/build_sidecar.py          # → dist-sidecar/analyze.exe

# 3. Stage a static ffmpeg build for bundling (not committed — fetch your own)
#    See the source URL comment at the top of electron/electron-builder.yml.
#    Place the binary at: electron/resources/ffmpeg/ffmpeg.exe

# 4. Build the Electron app + installer
cd electron && npm install && npm run build && npx electron-builder
# → electron/release/*.exe (installer) and electron/release/win-unpacked/ (unpacked build)
```

To run it in dev without packaging: `cd electron && npm run build && npx electron .`. This spawns `analyze.py` via `uv run` instead of a frozen sidecar, so you'll still need `ffmpeg` on PATH.

The full architecture — the Electron shell, the `app://` protocol that bridges the renderer to your local files, the IPC surface, the Gemini insight generation — is documented in `ARCHITECTURE.md`.

## License

All code and content I wrote — `analyze.py`, the React dashboard, the annotation skill, and the docs — is licensed under the **MIT License** (see `LICENSE`).

I also dedicate my own code and content to the **public domain**, in jurisdictions where that's legally meaningful — use it under the MIT License or as public domain, whichever suits you. (Many countries lack a legal framework for public-domain dedication, which is why the MIT License is there too.) This doesn't apply to the third-party assets credited below.

**Note on the analyzer's GPL dependency:** `analyze.py` uses **Praat** (via the **parselmouth** library) at runtime, both GPLv3. This repo contains none of their code and is distributed source-only — you install parselmouth separately, via `uv` — so the source stays MIT / public domain. But if you distribute a *bundled artifact* that ships Praat/parselmouth together with this code (a compiled binary, a packaged app, a Docker image with them baked in), that combined work falls under GPLv3 and has to be licensed accordingly.

**What this means for the packaged Euphonia installer:** it bundles `analyze.exe` (a PyInstaller build that freezes in Praat/parselmouth) alongside a GPLv3 ffmpeg build. That's exactly the "bundled artifact" case above — the source code in this repo stays MIT/public domain, but the built installer, as a combined work, is licensed as a whole under GPLv3. Windows builds include [third-party notices](THIRD-PARTY-NOTICES.md), [GPLv3](LICENSES/GPL-3.0.txt) and LICENSE in `resources/licenses/`.

**Release blocker.** Verify the binaries and update the notices before publishing. Collect matching sources, covered dependencies (including the full FFmpeg build's linked libraries), patches, build and installation scripts and required notices. Verify the archives and maintain equivalent access even on external hosts. Rebuild from documented sources or omit components if necessary. Review existing downloads separately.

For GPLv3 section 6(d), place this written source offer next to each installer only after replacing the placeholder with verified links and maintain access for as long as required.

> Download the complete Corresponding Source for this installer at no additional charge from [release-specific source links].

For physical products, accompany them with source under section 6(a) or separately authorize a section 6(b) written offer of free network access to anyone possessing the object code, valid for at least three years and as long as spare parts or customer support are offered for that product model. No physical offer is made here.

## Credits & third-party assets

- **Reference voices** — the preview clips in `dashboard-react/public/reference-audio/` and the measured values in `reference.json` come from the **VCTK Corpus** (CSTR, University of Edinburgh — Veaux, Yamagishi & MacDonald), licensed **CC BY 4.0**. The clips were trimmed and transcoded but remain under CC BY 4.0. <https://datashare.ed.ac.uk/handle/10283/3443> · <https://creativecommons.org/licenses/by/4.0/>
- **Praat** (Boersma & Weenink) and **parselmouth** (Jadoul, Thompson & de Boer), both GPLv3, power `analyze.py`.
- Other dependencies (React, Vite, Electron, wavesurfer.js, NumPy, …) retain their own respective licenses.
