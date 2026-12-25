# Euphonia for Windows — third-party notices

Original Euphonia attribution: Copyright (c) 2026 Rachel.
See LICENSE for the current Euphonia source license.
The packaged distribution includes GPLv3 software. You may copy, modify
and redistribute the covered software under the GNU General Public License
version 3. See GPL-3.0.txt alongside this notice (LICENSES/GPL-3.0.txt in
the repository) for the complete terms, including sections 4 and 6.
There is no warranty to the extent permitted by law, including no implied
warranty of merchantability or fitness for a particular purpose.
Preserve upstream notices and any permissions for later GPL versions.

## Source access for Windows downloads (GPLv3 section 6(d))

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
