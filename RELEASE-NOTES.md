# iCDU release notes

Private beta, not published. Program files are named MSFS-CDU.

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
