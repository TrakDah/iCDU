# Working on iCDU

The product is called iCDU. The executable, installation folder and some package identifiers retain the MSFS-CDU name for compatibility. Start with the [architecture](architecture.md) and the [profile guide](../user-template/PROFILES.md).

## Local development

Use a Git checkout on Windows x64. For the reviewed beta, use **Node.js 22.19.0**. The build compares the exact runtime and bundled package versions with [third-party notices](../THIRD-PARTY-NOTICES.md).

1. Run `npm ci`, then `npm test`. Seven comparisons need local copies of MSFS files, which are excluded from the repository. See [test setup and reproducibility](REPRODUCIBILITY.md).
2. For video or a complete Windows build, [build the pinned FFmpeg](ffmpeg-build.md) in MSYS2 UCRT64. The output belongs in `vendor/ffmpeg/`. The build has been tested with spaces in both the repository path and the work path. Use separate directories for the repository and the FFmpeg work files. For a development session you can point `MSFS_CDU_FFMPEG` at a compatible executable. The packaged build still needs the vendor files.
3. For text displays, close MSFS. Check [global overrides](GLOBAL-OVERRIDES.md) for conflicts and back up any existing development copy. Run `node tools/cdu-package.mjs "<your Community folder>"` in the repository root, then start MSFS.
4. Use `npm start` or `MSFS-CDU.cmd`. Only one server can use port 8095. If the installed build starts with the sim, stop it before testing a local build. The development log is in `logs/msfs-cdu.log`.

The application build and the Community copy command generate `layout.json` in the output directory. Running `npm run package` without a destination deliberately updates the tracked file. Use that command only when maintaining the simulator package.

## How the panels connect

The browser sends keys to the local Node server. Depending on the profile, the server sends simulator events or queues commands for an instrument script. Text displays submit data on the sim PC. Video uses Windows Graphics Capture and a shared MJPEG stream on `/video.mjpg`. The target rate defaults to 15 fps. Set `MSFS_CDU_FPS` to change it.

| Profiles | Integration |
|---|---|
| `b737-wt`, `cj4-wt` | Working Title FMC reader in `msfscdu_737.js`, aircraft-specific controls |
| `b747-wt` | Renderer integration in `msfsdeck_cdu_export.js` |
| `b787-wt` | MFD reader and selected on-screen keys in `msfscdu_787.js` |
| `fbw-a32nx` | MCDU reader and button events in `msfscdu_fbw.js` |
| `fbw-a380x` | Release candidate. MFD pop-out, taps and KCCU keys in `msfscdu_a380.js`, see [A380X](a380x.md) |
| `a310-ini`, `a320-ini`, `a321-ini`, `a330-ini` | MCDU pop-out and L-vars. The last three inherit `.base/ini-airbus`. |
| `pmdg-737`, `pmdg-777` | 777: verified in the 777-200LR. 737: experimental, not yet tried in the simulator. PMDG's own SimConnect data in `src/pmdg.js`, no simulator package. See [PMDG](pmdg.md). |
| `l1011-ini` | Experimental INS and PMS integration in `msfscdu_l1011.js` |

The [official profiles](../profiles/) and base profiles have a manifest embedded in the packaged executable. User profiles live separately. See the interface notes for [dataStorage](dataStorage-interface.md) and [Highlight](highlight-interface.md). Related work on the shared script approach includes [MSFS24-WebCDUs](https://github.com/lesoreilly/MSFS24-WebCDUs).

## Building a release

Use a clean checkout and build FFmpeg first. Run `npm run build` for the Windows package in `dist/`. The version combines the package version and commit. A clean Git build also produces the corresponding source ZIP. The Windows executable is unsigned.

`npm run release` runs the build and collects the package, source ZIP, matching FFmpeg source archive, checksums and release notes under `release/`. Check that the Git working tree stays clean, including the simulator layout. Review the [release checks](GLOBAL-OVERRIDES.md) before publishing. Retain the matching source archives with the binary.
