# iCDU: the aircraft's CDU on an iPad

iCDU shows the CDU or MCDU of the loaded aircraft in a browser on an iPad on the home network, for Microsoft Flight
Simulator 2024. There is no FMS logic of its own: the keys press the aircraft's real CDU, and the screen is mirrored
from it. iCDU is the product name; the program, its files and folders are called MSFS-CDU (kept for compatibility
with installed versions).

- User guide (installation, iPad, video aircraft, profiles, uninstall): [`installer/README.txt`](installer/README.txt),
  shipped as `README.txt`.
- [`DISCLAIMER.md`](DISCLAIMER.md), [`LICENSE`](LICENSE) (GPL-3.0-or-later),
  [`THIRD-PARTY-NOTICES.md`](THIRD-PARTY-NOTICES.md), [`docs/GLOBAL-OVERRIDES.md`](docs/GLOBAL-OVERRIDES.md).
- Release notes: [`RELEASE-NOTES.md`](RELEASE-NOTES.md).

```
iPad (Safari) <-- home network -->  MSFS-CDU.exe (port 8095)  <-- SimConnect: key presses -->  MSFS 2024
                                         ^
                                         +-- HTTP from the Community package z-msfsdeck-cdu: CDU text (text aircraft)
                                         +-- ffmpeg: video of the popped-out MCDU window (video aircraft)
```

## Aircraft

Every aircraft is a profile file in [`profiles/`](profiles/) (schema `icdu-profile/1`, design in
[`docs/architecture.md`](docs/architecture.md)). An aircraft is recognised
by its SimObject folder and preset (from SimConnect `AircraftLoaded`), not by its livery title.

| Profile | Aircraft | Keys | Screen | Status |
|---|---|---|---|---|
| `b737-wt` | WT 737 MAX | input events `FMC_EV_<key>_1` | text: `msfscdu_737.js` | verified |
| `b747-wt` | WT 747-8 | input events `FMC_B747_1_*`, CLR as H events | text: `msfsdeck_cdu_export.js` | verified |
| `b787-wt` | WT 787-10, HorizonSim 787-9 | input events `FMC_AS01B_1_*`; LSKs, page keys and CLR clicked in the MFD | text: `msfscdu_787.js` | verified |
| `cj4-wt` | WT Citation CJ4 | through the screen script (`wt-cj4-fmc`) | text: `msfscdu_737.js` (WT FMC) | verified |
| `fbw-a32nx` | FlyByWire A32NX | through the screen script (`fbw-mcdu`) | text: `msfscdu_fbw.js` | verified |
| `a310-ini` | iniBuilds A310 | L-vars | video | verified |
| `a320-ini`, `a321-ini`, `a330-ini` | iniBuilds A320neo V2, A321LR, A330 (base `.base/ini-airbus`) | L-vars `L:INI_MCDU1_*` | video | verified |
| `l1011-ini` | iniBuilds L-1011 TriStar (INS 1 + captain's PMS, own panel) | H events; INS rotaries as input events | text: `msfscdu_l1011.js` | experimental |

Users can add their own profiles and personal overrides next to the program (`user\`); see
[`user-template/PROFILES.md`](user-template/PROFILES.md). Official profiles are checked against a SHA-256 manifest
built into the exe; community profiles are used only after the user approves them on the Profiles page (`/profiles`).

## Text aircraft: how the screens are read

An MSFS package can replace a file in another package by putting a file at the same virtual path. The aircraft's own
CDU html files live in packages that win over Community, so the scripts are loaded by a small loader appended to a
shared base file each instrument already loads: `JS/dataStorage.js` (737, 747, 787, CJ4, A32NX) and
`NavSystems/Shared/Templates/Highlight/Highlight.js` (L-1011 only; its INS does not load dataStorage.js). Both files
are iCDU's own implementations of the interface (`docs/dataStorage-interface.md`, `docs/highlight-interface.md`),
tested against the original, with no Asobo code. The scripts read the CDU text from the DOM (or from the renderer on
the 747) and post it to `http://127.0.0.1:8095/api/sync`. Same method as
[lesoreilly/MSFS24-WebCDUs](https://github.com/lesoreilly/MSFS24-WebCDUs) (GPL, no code copied). Risks and the check
before each release: [`docs/GLOBAL-OVERRIDES.md`](docs/GLOBAL-OVERRIDES.md).

## Video aircraft

The popped-out MCDU window (class `AceApp`, title `WASMINSTRUMENT`, owned by the simulator process) is filmed with
iCDU's own minimal ffmpeg (`gfxcapture`, [`docs/ffmpeg-build.md`](docs/ffmpeg-build.md)), 15 fps, 512 px wide, served
as MJPEG on `/video.mjpg` while a browser is connected. Unselected, iCDU follows the window popped out last and never
moves or resizes any window. "Select window" binds to that one window and sizes it to the MCDU; "Hide on computer"
moves it off-screen; both are undone on release and on exit. `MSFS-CDU.exe --restore-window`
(`Restore-MCDU-window.cmd`) brings a hidden window back after a crash. Environment: `MSFS_CDU_FPS`, `MSFS_CDU_FFMPEG`.

## Build and release

- `npm run build` builds `dist/MSFS-CDU-<version>/` and its zip: a standalone `MSFS-CDU.exe` (Node SEA, no Node
  needed), ffmpeg, the Community package, the official profiles, the profile template, the installer, the user
  documentation and licences, `VERSION.txt` and `SHA256SUMS.txt`. From a clean working copy it also writes
  `MSFS-CDU-<version>-source.zip` (`git archive` of the same commit) and copies the FFmpeg source tarball. The build
  stops if a bundled npm package or the Node version is missing from `THIRD-PARTY-NOTICES.md`.
- `npm run release` builds and then collects a clean build into `release/iCDU <version>/` with `SHA256SUMS.txt`
  and `RELEASE-NOTES.md`, after checking that every artifact carries the same version.
- The version is `package.json` + commit (`1.0.0-beta.2+abc1234`, `.dirty` for a working copy with changes). The
  Community package's `package_version` is the `X.Y.Z` part.
- Unsigned: Windows SmartScreen may warn the first time.

## Development

1. Once: `npm install` (Node 20 or later). Tests: `npm test`.
2. Run: double-click `MSFS-CDU.cmd` (or `npm start`). The log goes to `logs/msfs-cdu.log`.
3. Sim package: `node tools/cdu-package.mjs "<your Community folder>"`, then restart the sim (Community packages load
   only at start).

## Security

The server answers only private addresses (10.x, 172.16-31.x, 192.168.x, link-local); screens and script commands
are accepted only from the PC itself; profile changes only with a JSON body from iCDU's own page. No login: anyone on
the home network can press the CDU. No telemetry, no internet services.
