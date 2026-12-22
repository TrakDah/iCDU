# Reproducibility and known deviations

This page lists what is known about rebuilding iCDU from this repository and comparing the result with a published
release. None of the deviations below affects how iCDU works; they are documented so that anyone verifying a build
knows what to expect. They do not block the first public beta.

## `sim-package/z-msfsdeck-cdu/layout.json`

MSFS requires a `layout.json` that lists every file in a Community package with its size and a date. The date of each
entry is the file's **modification time** (as a Windows FILETIME, like MSFS's own layout files), so it depends on when
the files were checked out or copied.

- `npm run build` copies the package to `dist/MSFS-CDU-<version>/z-msfsdeck-cdu/` and writes `layout.json` **in that
  copy only**. The tracked file in the source tree is not touched, so `git status` stays clean after `npm run build`
  and `npm run release`, and a fresh clone gets a clean version string and the source zip.
- `node tools/cdu-package.mjs "<Community folder>"` (development) also writes `layout.json` only in the copy it puts in
  the Community folder.
- The tracked `sim-package/z-msfsdeck-cdu/layout.json` is kept so that the source tree is a complete package. It is
  rewritten only by running `node tools/cdu-package.mjs` without arguments (`npm run package`), after adding,
  removing or resizing a file in the package.
- The `date` values differ between builds and have no effect on iCDU's function; MSFS uses `path` and `size`. The
  layout of a published package therefore differs from a rebuild in the `date` fields only.

## `ffmpeg.exe`

`tools/ffmpeg/build-ffmpeg.sh` builds `vendor/ffmpeg/ffmpeg.exe` from the locked, unmodified FFmpeg commit
(`tools/ffmpeg/ffmpeg.lock`). Two independent builds from the same source tarball (identical SHA-256
`8f6fe1e3…`), the same configure flags and the same compiler (`gcc 16.2.0, Rev7, MSYS2`) gave binaries of the same
size (5 612 544 bytes) that differ in **8 bytes**:

- the PE header's `TimeDateStamp` (the link time, 3 bytes differ),
- the PE header's `CheckSum` (follows from the timestamp, 2 bytes),
- a second copy of the link timestamp further into the file (3 bytes).

A third, clean build on 2026-12-22 (fresh MSYS2 and clone, paths with spaces, same compiler) differed from the
reference in 6 bytes, in the same three fields. The code and data are otherwise byte-identical. The SHA-256 of the binary therefore differs between builds, and each
build records its own hash in `vendor/ffmpeg/BUILDINFO.txt`. A later version can make the binary bit-identical by
linking without a timestamp (for example `-Wl,--no-insert-timestamp`) or with `SOURCE_DATE_EPOCH`.

Note also that the toolchain is installed from MSYS2's rolling package repository (`pacman -Syuu`), so a build made
later may use a newer compiler than the one recorded in a release's `BUILDINFO.txt`.

## Tests that are skipped without the simulator's original files

`npm test` reports **7 skipped** tests in a plain clone. They compare iCDU's own implementations of two of the
simulator's shared files with the originals, which belong to Microsoft/Asobo and are not distributed in this repository
(see [GLOBAL-OVERRIDES.md](GLOBAL-OVERRIDES.md)):

| Test file | Skipped tests | Original needed |
|---|---|---|
| `test/datastorage.test.mjs` | 5 (same behaviour in a top window, in an iframe, without Coherent, without storage; same global names) | the sim's `html_ui/JS/dataStorage.js` |
| `test/highlight.test.mjs` | 2 (same element name and attributes; rectangles widened, moved and clipped like the original) | the sim's `html_ui/Pages/VCockpit/Instruments/NavSystems/Shared/Templates/Highlight/Highlight.js` |

To run them, point the tests to local copies of the originals taken from your own MSFS 2024 installation:

```
set ICDU_ORIG_DATASTORAGE=C:\path\to\copy\dataStorage.js
set ICDU_ORIG_HIGHLIGHT=C:\path\to\copy\Highlight.js
npm test
```

With both set, the 7 comparisons run, and all 9 tests in the two files pass (verified against MSFS 2024 1.9.37). Without them the remaining
tests still cover iCDU's own logic; only the comparison with the original is skipped.

Three tests also only run on Windows (`process.platform === 'win32'`): the installer's address choice (2) and the
window lock against a fake window from another process (1). They run in the normal Windows test run.
