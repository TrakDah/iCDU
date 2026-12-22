# Third-party notices

iCDU (MSFS-CDU) is licensed under the **GNU General Public License v3.0 or later** (GPL-3.0-or-later); see
`LICENSE`. This file lists every third-party component that is **distributed** in an iCDU release, with its
version, origin and license. License texts are in the `licenses/` folder of the release. Paths starting with
`docs/`, `src/` or `tools/` are in the source archive `MSFS-CDU-<version>-source.zip`, published with every release.

## Inside `MSFS-CDU.exe`

`MSFS-CDU.exe` is a Node.js Single Executable Application: a copy of the Node.js runtime with iCDU's own code and
the JavaScript libraries below bundled in (esbuild, `tools/build-exe.mjs`).

| Component | Version | Origin | License | License text |
|---|---|---|---|---|
| Node.js runtime (incl. its bundled libraries: V8, libuv, OpenSSL, ICU, zlib, llhttp and others) | 22.19.0 | https://nodejs.org | MIT, plus the licenses of its bundled libraries | `licenses/node.LICENSE.txt` |
| node-simconnect | 4.2.1 | https://github.com/EvenAR/node-simconnect (npm `node-simconnect`) | LGPL-3.0-or-later | `licenses/node-simconnect.LICENSE.txt` (LGPL-3.0) and `LICENSE` (GPL-3.0) |
| debug (dependency of node-simconnect) | 4.4.3 | https://github.com/debug-js/debug | MIT | `licenses/debug.LICENSE.txt` |
| ms (dependency of debug) | 2.1.3 | https://github.com/vercel/ms | MIT | `licenses/ms.LICENSE.txt` |
| ini (dependency of node-simconnect) | 2.0.0 | https://github.com/isaacs/ini | ISC | `licenses/ini.LICENSE.txt` |
| esbuild runtime helpers (a few lines esbuild inserts in bundled output) | 0.28.2 | https://github.com/evanw/esbuild | MIT | `licenses/esbuild.LICENSE.txt` |

The list of bundled packages is taken from esbuild's metafile for `src/main.js` (2026-12-20): node-simconnect,
debug, ms and ini. Nothing else from `node_modules` is included.

**Not distributed** (used only to build): esbuild 0.28.2 (MIT), postject 1.0.0-alpha.6 (MIT) and its dependency
commander 9.5.0 (MIT).

### node-simconnect and the LGPL

node-simconnect is combined into `MSFS-CDU.exe` by bundling. To meet LGPL-3.0 section 4 (the user must be able to
run iCDU with a modified version of the library):

- Every release is accompanied by the complete source of iCDU (`MSFS-CDU-<version>-source.zip`, made by the same
  build), which is itself GPL-3.0-or-later.
- To use a modified node-simconnect: unpack the source, run `npm ci`, replace `node_modules/node-simconnect` with
  the modified version, and run `npm run build` on Windows x64. The new `MSFS-CDU.exe` uses the modified library.
  The build needs exactly the Node.js version listed above (the build checks the running Node.js and every bundled
  package against this file; `VERSION.txt` in a release names the version it was built with) and a `vendor\ffmpeg\`
  folder: build it from the locked source as in `docs/ffmpeg-build.md`, or copy the `ffmpeg\` folder of the release
  there. See `docs/development.md`.
- node-simconnect's own source is available from its repository and from npm at the version above.

## In the MSFS Community package `z-msfsdeck-cdu`

All files are iCDU's own code (GPL-3.0-or-later). Two of them replace simulator base files through MSFS's
"Globally Overriden Base Sim Files" mechanism. Both are **independent implementations** written from a
description of the interface and contain no Asobo or Working Title code; see `GLOBAL-OVERRIDES.md`.

## FFmpeg

iCDU ships its own minimal `ffmpeg.exe` in the `ffmpeg\` folder next to `MSFS-CDU.exe` and starts it as a separate
program (by absolute path; PATH is never used or changed) for video mirroring of iniBuilds instruments.

| | |
|---|---|
| Version | FFmpeg master, commit `60a52807d7a12fa69c6780e91aefefb417e5240d` (2026-12-14), unmodified |
| Origin | https://git.ffmpeg.org/ffmpeg.git (official FFmpeg repository) |
| License | GPL-3.0-or-later (configured with `--enable-gpl --enable-version3`); text in `ffmpeg\COPYING.GPLv3` |
| Build configuration | `tools/ffmpeg/configure-flags.txt`; only gfxcapture, hwdownload, format, cropdetect, crop, scale, the MJPEG encoder/muxer and the pipe/file protocols. No external libraries; statically linked (MinGW-w64 UCRT runtime, GCC 16.2 from MSYS2) |
| Exact record | `ffmpeg\BUILDINFO.txt` (flags, compiler, source and binary SHA-256) |
| Corresponding source | `MSFS-CDU-<version>-ffmpeg-git-60a52807d7-source.tar.xz`, published with every release; build script in iCDU's source zip (`tools/ffmpeg/`, `docs/ffmpeg-build.md`) |

`ffmpeg.exe` is statically linked with the MinGW-w64 runtime and GCC support code (MSYS2 UCRT64 toolchain):

| Component | License | License text |
|---|---|---|
| MinGW-w64 runtime (CRT) | mixed permissive licenses (ZPL 2.1, MIT-style, public domain); its notices must be included in binary distributions | `licenses/mingw-w64-runtime.LICENSE.txt` |
| winpthreads (MinGW-w64) | MIT-style | `licenses/winpthreads.LICENSE.txt` |
| GCC support libraries (libgcc) | GPL-3.0 with the GCC Runtime Library Exception (no notice needed in the program) | `LICENSE` (GPL-3.0) |

## Release artifacts

Every release consists of files that carry the same version (`<version>` = `X.Y.Z[-pre]-<commit>`):
`MSFS-CDU-<version>.zip` (the package; `VERSION.txt` and `SHA256SUMS.txt` inside), `MSFS-CDU-<version>-source.zip`,
`MSFS-CDU-<version>-ffmpeg-git-60a52807d7-source.tar.xz` and a `SHA256SUMS.txt` over all of them. The Community
package's `package_version` is the `X.Y.Z` part. The build refuses to run if a bundled npm package or the Node.js
version is missing from this file, and source archives are only made from a clean, committed working copy.
