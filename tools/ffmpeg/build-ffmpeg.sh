#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-3.0-or-later
# Builds iCDU's minimal ffmpeg.exe (Windows x64, GPLv3) from official, locked FFmpeg source.
# Run in the MSYS2 UCRT64 shell (a developer dependency, see docs/ffmpeg-build.md):
#   tools/ffmpeg/build-ffmpeg.sh <work folder>
# Result: vendor/ffmpeg/ffmpeg.exe, BUILDINFO.txt and <FFMPEG_NAME>.tar.xz (corresponding source, git archive of the commit).
# Changes no FFmpeg source files: only configure flags (configure-flags.txt).
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
repo="$(cd "$here/../.." && pwd)"
work="${1:?arbetsmapp}"
. "$here/ffmpeg.lock"
mkdir -p "$work" "$repo/vendor/ffmpeg"
cd "$work"
# Fetch exactly the locked commit (git verifies the content against the commit hash) and make the source tarball from it.
[ -d ffmpeg.git ] || git clone --bare --filter=blob:none "$FFMPEG_REPO" ffmpeg.git
git -C ffmpeg.git cat-file -e "$FFMPEG_COMMIT^{commit}" 2>/dev/null || git -C ffmpeg.git fetch origin "$FFMPEG_COMMIT"
tarball="$FFMPEG_NAME.tar.xz"
git -C ffmpeg.git archive --format=tar --prefix="$FFMPEG_NAME/" "$FFMPEG_COMMIT" | xz -9 > "$tarball"
rm -rf "$FFMPEG_NAME" && tar -xJf "$tarball"
cd "$FFMPEG_NAME"
# The version line (ffmpeg -version) must point to the commit: without .git, version.sh otherwise gives RELEASE ("9.1.git").
echo "N-git-$(echo $FFMPEG_COMMIT | cut -c1-10)" > FF_VERSION
mapfile -t flags < <(grep -v '^\s*$' "$here/configure-flags.txt")
./configure "${flags[@]}" > "$work/configure.log"
for f in gfxcapture hwdownload cropdetect crop scale; do
  grep -q "^CONFIG_$(echo $f | tr a-z A-Z)_FILTER=yes" ffbuild/config.mak || { echo "The filter $f was not included (see config.log)"; exit 1; }
done
make -j"$(nproc)" ffmpeg.exe > "$work/make.log"
strip ffmpeg.exe
out="$repo/vendor/ffmpeg"
cp ffmpeg.exe "$out/ffmpeg.exe"
rm -f "$out"/ffmpeg-*.tar.xz; cp "$work/$tarball" "$out/$tarball"
cp COPYING.GPLv3 "$out/COPYING.GPLv3"
{
  echo "FFmpeg $FFMPEG_NAME for iCDU (Windows x64)"
  echo "Source: $FFMPEG_REPO commit $FFMPEG_COMMIT (unmodified)"
  echo "Source tarball: $tarball, SHA-256 $(sha256sum "$work/$tarball" | cut -d' ' -f1)"
  echo "Built: $(date -u +%Y-%m-%dT%H:%M:%SZ) with $(gcc --version | head -1)"
  echo "MSYS2 base: $MSYS2_URL"
  echo "License: GPL-3.0-or-later (configured with --enable-gpl --enable-version3)"
  echo "ffmpeg.exe SHA-256: $(sha256sum "$out/ffmpeg.exe" | cut -d' ' -f1)"
  echo "Configure flags:"; sed 's/^/  /' "$here/configure-flags.txt"
  echo "ffmpeg -version:"; "$out/ffmpeg.exe" -hide_banner -version | sed 's/^/  /'
} > "$out/BUILDINFO.txt"
echo "Done: $out/ffmpeg.exe ($(stat -c %s "$out/ffmpeg.exe") bytes)"
