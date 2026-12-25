# Euphonia for Windows — third-party notices

Third-party components retain their own terms. Mashiron-NC-1.0 restrictions
do not apply to rights granted under those terms.

Original Euphonia attribution: Copyright (c) 2026 Rachel.
See LICENSE for the current Euphonia source license.

## Replacement analyzer source configuration

The shared NumPy analyzer uses YIN and LPC. Windows resource rules omit
the Parselmouth wheel and FFmpeg CLI. Electron's separate ffmpeg.dll remains
subject to binary, codec, source and license checks by release engineering
and counsel. No rebuilt installer has been verified by this source review.

## Historical Windows v0.5.1 distribution

The historical distribution includes GPLv3 software. You may copy, modify
and redistribute the covered software under the GNU General Public License
version 3. See GPL-3.0.txt alongside this notice (LICENSES/GPL-3.0.txt in
the repository) for the complete terms, including sections 4 and 6.
There is no warranty to the extent permitted by law, including no implied
warranty of merchantability or fitness for a particular purpose.
Preserve upstream notices and any permissions for later GPL versions.

### Historical source access for Windows downloads (GPLv3 section 6(d))

Use the [release matching your installer](https://github.com/Yuuzulight/Euphonia/releases)
for Euphonia source and build scripts. For the inspected v0.5.1 payload,
download the [Euphonia release source](https://github.com/Yuuzulight/Euphonia/archive/6031e718ff9e1d2ad34dcd78b4a3dfaa53464425.tar.gz)
and the following upstream sources at no additional charge.

* **Praat 6.1.38**, Paul Boersma and David Weenink, University of Amsterdam,
  is embedded in the Python extension in analyze.exe. Use the
  [embedded Praat tree](https://github.com/YannickJadoul/Parselmouth/tree/v0.4.7/praat)
  in the archive below, including its integration changes.
* **praat-parselmouth 0.4.7**, Yannick Jadoul and contributors.
  [Download the source including Praat](https://files.pythonhosted.org/packages/4f/28/2c1204fe3e7aeb6942051ff6776e31da52c7ab5b7df2ca438f371bd60d8a/praat_parselmouth-0.4.7.tar.gz)
  (SHA-256 6dd81d246ce1eef5fd93d8cbdaf1bef61ca40ef1d2fc12aa23996a28071181e6).
  See praat/sys/praat_version.h and the included LICENSE.
* **ffmpeg.exe 8.1.2-full_build-www.gyan.dev**, FFmpeg developers and
  contributors. [Gyan's Windows build record](https://github.com/GyanD/codexffmpeg/releases/tag/8.1.2)
  identifies [FFmpeg core source at 38b88335f99e76ed89ff3c93f877fdefce736c13](https://codeload.github.com/FFmpeg/FFmpeg/tar.gz/38b88335f99e76ed89ff3c93f877fdefce736c13).
  The full build enables GPL components and version 3 terms.

**Source availability gap.** These links do not establish complete
Corresponding Source for the Windows binaries. In particular the FFmpeg
core archive lacks the full build's external library sources and build
recipes. Report missing materials on the [project issue tracker](https://github.com/Yuuzulight/Euphonia/issues).
This reporting channel does not replace direct source access.

## Reference voices (CC BY 4.0)

Christophe Veaux, Junichi Yamagishi and Kirsten MacDonald, Centre for
Speech Technology Research, University of Edinburgh.
[CSTR VCTK Corpus 0.92](https://datashare.ed.ac.uk/handle/10283/3443).
Euphonia trimmed and transcoded excerpts for reference-audio/*.mp3
and derived measurements for reference.json. The adapted clips remain
under [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/).
No endorsement is implied.

## Historical browser analyzer in prior dashboard resources

Praat-Parselmouth 0.5.0.dev0 (Yannick Jadoul and contributors), GPL-3.0-or-later, includes Praat and pybind11 notices inside the wheel under dist-info/licenses. The WebAssembly build adapts the declaration and call in praat/sys/HyperPage.cpp to pass optionalEditor. The native 0.4.7 source above does not cover this build. Matching patched source and change date remain to be supplied.

## Desktop and dashboard package inventory

Electron 45.0.0 (MIT) includes separately licensed Chromium, Node.js and other components. Consult the matching Electron license and Chromium credits for their individual terms. The following entries reflect production lockfile declarations. Full upstream notices still need to accompany release binaries.

### Desktop

- **Python-2.0** - argparse 2.0.1.
- **MIT** - builder-util-runtime 9.7.0, debug 4.4.3, electron-updater 6.8.9, fs-extra 10.1.0, js-yaml 4.3.2, jsonfile 6.2.1, lazy-val 1.0.5, lodash.escaperegexp 4.1.2, lodash.isequal 4.5.0, ms 2.1.3, tiny-typed-emitter 2.1.0, universalify 2.0.1.
- **ISC** - semver 7.7.4, graceful-fs 4.2.11.
- **BlueOak-1.0.0** - sax 1.6.1.

### Dashboard

- **BSD-3-Clause** - @wavesurfer/react 1.0.12, wavesurfer.js 7.12.8.
- **MIT** - fft.js 4.0.4, js-tokens 4.0.0, loose-envify 1.4.0, pitchy 4.1.0, react 18.3.1, react-dom 18.3.1, react-icons 5.6.0, scheduler 0.23.2.

## Additional runtime and artwork credits

- CPython 3.13 series (Python Software Foundation License and included notices), NumPy 2.5.0 (BSD-3-Clause plus separately licensed bundled libraries), and the PyInstaller 6.21.0 bootloader (GPL with distribution exception).
- Feather icons via react-icons/fi, MIT, Copyright (c) 2013-2023 Cole Bemis. See [Feather license](https://github.com/feathericons/feather/blob/main/LICENSE).
- Quicksand Latin variable font, Copyright 2011 The Quicksand Project Authors, Reserved Font Name Quicksand. See [SIL Open Font License 1.1](https://github.com/google/fonts/blob/main/ofl/quicksand/OFL.txt).
