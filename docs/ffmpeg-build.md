# Building iCDU's ffmpeg.exe

iCDU bundles its own minimal `ffmpeg.exe` (Windows x64) for video mirroring of iniBuilds instruments. It is built
from the **official, unmodified FFmpeg source** at a locked commit; iCDU maintains only a build configuration,
not a fork. Everything needed is in `tools/ffmpeg/`:

| File | What |
|---|---|
| `ffmpeg.lock` | FFmpeg repository and locked commit; MSYS2 base archive and SHA-256 |
| `configure-flags.txt` | The complete `configure` flags (only what iCDU uses) |
| `build-ffmpeg.sh` | Fetches the locked commit with git (content verified by the commit hash), makes the source tarball with `git archive`, configures, builds, strips, writes `vendor/ffmpeg/` |

## Why a master commit and not release 9.1

The locked commit (`60a52807d7`, FFmpeg master 2026-12-14) is the same source as the reference build the video chain
was verified with. Release 9.1 (and its 9.1 branch) lacks gfxcapture's `dup_frames` (upstream commit `9627f9767827`,
2026-10-24): without it a window whose content does not change delivers no frames at all (tested 2026-12-20: 0 bytes
from 9.1, continuous MJPEG from the commit). Move to the first release that contains `dup_frames` when there is one.

## What is included

Only the parts iCDU's video chain uses (`src/video.js`): the `lavfi` input device; the filters `gfxcapture`
(Windows Graphics Capture), `hwdownload`, `format`, `cropdetect` (GPL), `crop`, `scale`, plus the plumbing filters
the ffmpeg CLI needs (`buffer`, `buffersink`, `abuffer`, `abuffersink`, `null`, `anull`, `aformat`, `aresample`,
`fps`, `setpts`, and the `wrapped_avframe` decoder that carries lavfi frames); the `mjpeg` encoder and muxer; the `pipe` and `file` protocols; D3D11VA and Windows threads.
No external libraries (`--disable-autodetect`), no network. Linked statically: `ffmpeg.exe` needs no DLLs beyond
Windows itself.

License of the resulting binary: **GPL-3.0-or-later** (`--enable-gpl --enable-version3`, needed for `cropdetect`).

## Build environment (developer-only)

MSYS2 is a build tool only; it is never distributed and nothing is added to PATH.

1. Download the MSYS2 base archive named in `ffmpeg.lock`, check its SHA-256, and unpack it anywhere
   (for example `C:\buildtools\msys64`).
2. Initialize and install the toolchain (from that folder):
   `usr\bin\bash.exe -lc "pacman-key --init; pacman-key --populate msys2; pacman -Syuu --noconfirm; pacman -Syuu --noconfirm; pacman -S --needed --noconfirm make nasm diffutils git mingw-w64-ucrt-x86_64-gcc mingw-w64-ucrt-x86_64-pkgconf"`
   If the command does not return after pacman reports the last package installed, a `gpg-agent.exe` started by
   `pacman-key` is keeping the shell open: end that process (it is inside the MSYS2 folder) or run
   `usr\bin\bash.exe -lc "gpgconf --kill gpg-agent"`. Nothing is lost; the toolchain is complete.
3. Build (UCRT64 environment): `set MSYSTEM=UCRT64` then
   `usr\bin\bash.exe -lc "cd /d/path/to/MSFS-CDU && tools/ffmpeg/build-ffmpeg.sh /d/path/to/workdir"`
4. `npm run build` then copies `vendor/ffmpeg/` into the release (`ffmpeg\` next to `MSFS-CDU.exe`).

`vendor/ffmpeg/BUILDINFO.txt` records the exact version, source checksum, compiler, flags and the SHA-256 of the
binary; it is shipped with the binary.

## Corresponding source

Every release is accompanied by `MSFS-CDU-<version>-ffmpeg-git-<commit>-source.tar.xz` (`git archive` of the exact,
unmodified FFmpeg commit) and by iCDU's own source zip, which contains this build script and flags.

## Verified clean build

On 2026-12-22 the build was repeated from scratch: a freshly unpacked MSYS2 base archive (SHA-256 checked against
`ffmpeg.lock`), a fresh clone of the repository, and both the repository and the work folder in paths containing
spaces. The source tarball had the same SHA-256 as the reference (`8f6fe1e3…`), `BUILDINFO.txt` matched apart from the
build time and binary hash, and `ffmpeg.exe` differed from the reference build only in the link timestamps and the
PE checksum (see below). The toolchain step took about 40 minutes, the build itself about 5.

## Known deviations

Two builds from the same source differ only in the link timestamp; see [REPRODUCIBILITY.md](REPRODUCIBILITY.md).
