# PMDG 737 and 777

iCDU has profiles for the PMDG 737 NG (`pmdg-737`) and the PMDG 777 (`pmdg-777`). They show the captain's CDU as text.

| Aircraft | Status |
|---|---|
| 777-200LR | **Verified** in MSFS 2024 (2026-12-29): recognised, with screen and keys |
| Other 777 variants | Same profile as the 777-200LR, not yet tried |
| 737 | Experimental: written without the aircraft and tested against pretend data only |

If you own one that has not been tried, please [tell us what works](https://github.com/TrakDah/iCDU/issues).

## Turn on the CDU screen

PMDG does not send the CDU screen until you ask for it. iCDU does not change PMDG's files; you do it once per aircraft.

1. Make a copy of the options file.
2. Open `737_Options.ini` or `777_Options.ini`. It is in the aircraft's `work` folder. In MSFS 2024:
   - Microsoft Store: `%LOCALAPPDATA%\Packages\Microsoft.Limitless_8wekyb3d8bbwe\LocalState\WASM\MSFS2024\pmdg-aircraft-<type>\work\`
   - Steam: `%APPDATA%\Microsoft Flight Simulator 2024\WASM\MSFS2024\pmdg-aircraft-<type>\work\`

   `<type>` is for example `738` or `77w`. If the file is missing, load the aircraft once first.
3. Add these lines last in the file. If there already is an `[SDK]` section, put the two settings there instead.
   Leave an empty line at the end.

   ```ini
   [SDK]
   EnableDataBroadcast=1
   EnableCDUBroadcast.0=1

   ```
4. Load the aircraft again. On the 777-200LR this was enough; if the screen stays empty, restart the simulator.

`EnableCDUBroadcast.0` is the captain's screen. `EnableDataBroadcast` is only used for the lamp on EXEC.

## What to check on an aircraft that has not been tried

- **The aircraft is recognised:** the top bar says *Connected: PMDG 737* or *PMDG 777*. If not, send the SimObject name shown
  on the Profiles page.
- **The screen** matches the cockpit: text, colours, small text, arrows and the boxes for required entries.
- **Every key**, especially FMC COMM on the 777. Hold CLR to see whether it clears the whole line.
- **The EXEC lamp** follows the cockpit. This is the least certain part.
- **No power:** a cold and dark aircraft should say *CDU has no power*. iCDU can say the same when the two settings are missing.
- **Changing aircraft** to another one and back, in the same session.

The log (`logs\msfs-cdu.log`) says `CDU: first screen from sim` when the screen arrives, or that no CDU screen has come.

## How it works

`src/pmdg.js` reads the client data area `PMDG_NG3_CDU_0` or `PMDG_777X_CDU_0` through SimConnect. It holds 24 columns of 14
cells, three bytes each (symbol, colour, flags), and a power flag. Keys are sent as `ROTOR_BRAKE` with the key's event number
times 100, plus 1 for press and 4 for release. The Community package is not involved.

A profile can only choose these integrations. It cannot send event numbers of its own.

## Sources

The names, numbers and byte layout are interface facts. No PMDG file and no code from these projects is included in iCDU.
PMDG installs its own SDK header with the aircraft, in `Documentation\SDK`; check against that if something is wrong.

| Source | Used for |
|---|---|
| [node-simconnect's PMDG sample](https://github.com/EvenAR/node-simconnect/blob/master/samples/typescript/pmdgCduScreen.ts) | screen layout, working on a 737; key numbers for A to C |
| [MobiFlight's 737 and 777 scripts](https://github.com/MobiFlight/MobiFlight-Connector/tree/main/src/MobiFlightConnector/Scripts/Winwing) | symbols, colours and flags on both aircraft |
| [MobiFlight's CDU guide](https://docs.mobiflight.com/game-controllers/winctrl/winctrl-cdu/detailed-aircraft-information/) | options files and their folders |
| [simconnect-mcp](https://github.com/martinboucek/simconnect-mcp) | all key numbers, position of the EXEC lamp, tests on a 737 and a 777 |
| [pmdg-777-cdu-air-manager](https://github.com/kyleawayan/pmdg-777-cdu-air-manager) | 777 key numbers, press and release |

DaemonCDU was looked at but not used: its key numbers and 777 area names differ from all of the above.
