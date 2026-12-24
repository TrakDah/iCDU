# iCDU release notes

Beta software. Program files are named MSFS-CDU.

## 1.0.0-beta.5 (2026-12-24)

- **FlyByWire A380X (release candidate):** the MFD on the iPad, with FMS 1 and FMS 2. Tap directly in the picture, and use the page
  keys, letters and numbers of the KCCU below it. The MFD has to be popped out; the PC's mouse is not used. Best on a tablet
  held upright. See `docs/a380x.md`.
- **PMDG 737 and 777 (experimental, not yet tried in the simulator):** the captain's CDU as text, with all keys. Written
  without the aircraft and only tested against pretend data. It needs a setting in PMDG's options file, see `docs/pmdg.md`.
  If you own one, please tell us what works.
- **Each aircraft has a status of its own:** verified, release candidate or experimental, now shown on the Profiles page.
- **WINDOW OFF SCREEN** now finds every pop-out of the simulator that is off the screen, also those with a name of their
  own, such as FlyByWire's.
- **HorizonSim 787-9 with GE engines** is now recognised, like the Trent version. Before, it showed INOP.
- **Profiles:** a `simObject` may end with `*` to match every folder that starts like that.

Restart MSFS after installing: the Community package has a new file for the A380X.

What was checked for this version:

- Automated tests, and installer tests in simulated Windows profiles.
- In the simulator, with builds from the day before and without the PMDG part: the A380X with its picture, FMS 1 and FMS 2
  and Hide on computer; an off-screen pop-out brought back with the amber button; changing from the A380X to the A400M (INOP),
  the A32NX and the A310 in one session, with screen and keys on the A32NX.
- **Not yet confirmed on the A380X:** every key, and typing with ENT, above all on FMS 2; choosing in the system
  menu in the bar; changing to another aircraft and back to the A380X; that the PC's keyboard works as usual after typing in a
  field.
- **Not yet tried:** this exact version in the simulator; the 787-9 with GE engines (it uses the same profile as the Trent version); PMDG in any form; the A320neo V2, A321LR, A330 and L-1011 with this
  version or beta.4. The aircraft marked "verified" in `README.txt` were verified with earlier versions.

## 1.0.0-beta.4 (2026-12-22)

- **The page updates itself:** after an update of iCDU, a page or Home Screen icon that is still open loads the new version when
  it reconnects. Coming from beta.3 or earlier, close it and open it again once (or add the icon again).
- **Less delay on the pop-out aircraft:** iCDU's own video step is about 0.15 seconds faster.
- **The picture comes back by itself** on the pop-out aircraft if iCDU is restarted while the page is open.
- **Windows that open off your screen:** after Hide on computer, MSFS may open a new pop-out where the hidden one is. The bar
  now shows an amber WINDOW OFF SCREEN button; tap it to bring the window to your main screen.
- **Aircraft without a profile** now show a dark CDU screen with INOP, AIRCRAFT NOT SUPPORTED.
- **The Windows Firewall rule is named iCDU** instead of MSFS-CDU. A rule
  named MSFS-CDU from an earlier version is left as it is; you can delete it.
- **The Home Screen icon is named iCDU** instead of CDU. This applies to icons you add from now on.

What was checked for this version:

- Automated tests, and the page in a desktop browser.
- In the simulator, with this exact version: the 747-8 and the A310, with automatic start, display and keys, and a pop-out
  that opened off the screen brought back with the amber button.
- In the simulator, with builds from the same day: automatic start and closing with the sim (beta.3); switching 747-8 to
  A310 and back to the 747-8 in one session; Select window and Hide on computer; the window restore tool after
  a crash; the picture coming back after a restart of iCDU; several pop-outs at once, with windows opening off the screen; the
  EFB and an aircraft without a profile (DHC-6) with the files in `GLOBAL-OVERRIDES.md` replaced.
- On a real PC: installing this exact version, with the new firewall rule. Upgrading from beta.3 to another folder and
  uninstalling were done with a build from the same day.
- **Not yet tried:** the final look of the INOP page on an iPad; the A320neo V2, A321LR, A330 and L-1011 with this
  version. The aircraft marked "verified" in `README.txt` were verified with earlier versions.

## 1.0.0-beta.3 (2026-12-22)

- **Choose the folder:** the installer asks where iCDU should be. Press Enter for `iCDU` in your user folder, or paste
  another path. Program, logs and your own profiles are all in that folder. An existing installation is found and
  can be moved; your profiles and choices are copied.
- **Automatic start is optional.** Without it, start iCDU with the new `Start-iCDU.cmd`.
- **`INSTALLED-FILES.txt`** in iCDU's folder lists everything iCDU has put on the PC, also outside that folder.
  `Uninstall.cmd` and `Restore-MCDU-window.cmd` work from the folder they are in.
- **iCDU's bar is at the top** of the page in every layout, and the gear is now on the L-1011, CJ4 and A32NX too.
- **Safer page:** key presses, window buttons and profile changes are only accepted from iCDU's own page, not from other
  web pages. A malformed address no longer stops iCDU.
- **After an interruption:** iCDU no longer exits while the sim is connected because of an old 10-minute timer.
- **Profiles:** a profile file that cannot be read at that moment no longer makes profiles disappear. A late answer
  from the sim about the aircraft is no longer taken as a change.
- **Several pop-outs:** showing a hidden window again, restarting the window watcher and the order of overlapping
  windows are handled without touching other windows.

What was checked for this version:

- Automated tests, and installer tests in simulated Windows profiles.
- In the simulator, with a build from the same day that had the fixes above but not the bar at the top or the new installer
  questions: the 747-8, with automatic start, display and keys.
- **Not yet tried in the simulator:** this exact version; reconnecting after an interruption on a video aircraft;
  switching between text and video aircraft in one session; several pop-outs at once; the window restore tool; the
  compatibility checks in `GLOBAL-OVERRIDES.md`; uninstalling a real installation. The aircraft marked "verified" in
  `README.txt` were verified with earlier versions.

## 1.0.0-beta.2 (2026-12-21)

Clean-up after the release review of beta 1. No new features and no changes to the aircraft integrations.

- **Documentation in English, up to date:** `README.txt` lists every supported aircraft and variant, explains text
  and video aircraft, Select window / Hide on computer, the Profiles page, community profiles and personal overrides,
  with the real install paths. New `DISCLAIMER.md` in the package.
- **Product name iCDU** on the CDU and Profiles pages, in the installer and in the Community package title
  (`iCDU - aircraft CDU on iPad`). File names, folders, the firewall rule and the exe.xml entry keep the name MSFS-CDU
  so that upgrades and uninstalls of earlier versions keep working.
- **Installer:** the iPad address is found on any private network (10.x, 172.16-31.x, 192.168.x). The network card
  with the default gateway is chosen; if the PC has more networks, they are all listed, with VPN and virtual adapters
  marked. Texts match what the installer does (profiles kept on upgrade and uninstall).
- **Licences:** `THIRD-PARTY-NOTICES.md` is final and now includes the MinGW-w64 runtime and winpthreads notices
  that are statically linked into `ffmpeg.exe`. The build stops if a bundled package or the Node version is missing
  from the notices. `npm run release` checks that every artifact carries the same version.
- **Global overrides:** `GLOBAL-OVERRIDES.md` describes the manifest declaration as it is (only `dataStorage.js` is
  declared) and why; unchanged pending a controlled test.

## 1.0.0-beta.1 (2026-12-21)

- Aircraft profiles as files (Sprint 01B): recognition by SimObject folder and preset, Profiles page, own profiles
  with approval, personal overrides.
- Aircraft: WT 737 MAX, 747-8, 787-10, HorizonSim 787-9, WT CJ4, FlyByWire A32NX (text); iniBuilds A310, A320neo V2,
  A321LR, A330 (video); iniBuilds L-1011 TriStar (experimental).

## Known limitations

- The L-1011 TriStar has not been tried in the simulator since the move to profile files.
- Side-key alignment over the video picture may need small adjustments per aircraft (`user\overrides\`).
- Error messages for profile files on the Profiles page are still in Swedish.
- Rare: if the connection to the sim breaks during the 0.2 s a key is held, an iniBuilds key can stay pressed in the
  sim until it is pressed again.
