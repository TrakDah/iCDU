# Global overrides

iCDU's Community package `z-msfsdeck-cdu` replaces two MSFS base files by putting its own file at the same path in
the simulator's virtual file system. Every instrument and page that loads these paths, in **every aircraft and
add-on**, gets iCDU's version instead of the simulator's. Both files are independent implementations of the original
interface plus a small loader for iCDU's export scripts. Removing the package from the Community folder restores the
simulator's own files.

| Path in the VFS | Purpose | Used by iCDU for | Interface description | Verified |
|---|---|---|---|---|
| `html_ui/JS/dataStorage.js` | Persistent key/value storage API for instruments (Get/Set/Delete/SearchStoredData) | WT 737 MAX, WT 747-8, WT 787 (787-9, 787-10), CJ4, FBW A32NX, FBW A380X | `docs/dataStorage-interface.md` | MSFS 2024 1.9.37, 2026-12-20: tests against the original; EFB, DHC-6 (GNS 430/530), 737 MAX, 747-8, 787-9; data kept over two restarts |
| `html_ui/Pages/VCockpit/Instruments/NavSystems/Shared/Templates/Highlight/Highlight.js` | The `<glasscockpit-highlight>` element (dim overlay with framed areas) | iniBuilds L-1011 TriStar (its INS/PMS does not load dataStorage.js) | `docs/highlight-interface.md` | MSFS 2024 1.9.37, 2026-12-20: tests and 12 visual cases against the original; loaded in the TriStar and exercised in the live instrument |

Paths starting with `docs/`, `src/` or `tools/` are in the source archive `MSFS-CDU-<version>-source.zip`.

**Compatibility dependencies:** if Asobo changes either original (new functions, renamed globals, other load
order), other aircraft may break while iCDU is installed. The loaders also depend on the element names of each
supported aircraft (`wtb38m-cdu`, `wt21-fmc`, `a32nx-mcdu`, `a380x-mfd`, `.wt787-mfd-screen`, the `WTB748_CDU` template,
`l1011-ins`).

## Declaration in `manifest.json`

MSFS 2024 also has a manifest key `globally_overriden_base_sim_files` (the XML form `GloballyOverridenBaseSimFiles`
is in the SDK documentation; the JSON key was found next to the other manifest keys in `FlightSimulator2024.exe`).
iCDU's manifest lists only `dataStorage.js`, under both `html_ui\JS\dataStorage.js` and `html_ui/JS/dataStorage.js`,
and not `Highlight.js`. This is how it came about (release review of 1.0.0-beta.1, 2026-12-21):

- The declaration was added on 2026-12-19, before any of the current aircraft integrations loaded through
  `dataStorage.js`. The value format was a guess, hence both slash forms. It was never tested on its own.
- `Highlight.js` has been replaced since 2026-12-19 without being declared, and the TriStar integration was verified
  in the simulator on 2026-12-20 with that manifest. So the path replacement works without the declaration.
- What the declaration does in MSFS 2024 (if anything beyond documentation, for example a warning in the Content
  Manager or a load order) has not been measured. Its value format is unverified.

The manifest is left unchanged in this release. Deciding whether to declare both files, one form only, or neither
needs a controlled test: a cold start with each manifest variant, checking the 747 (dataStorage.js), the TriStar
(Highlight.js), the EFB and an unsupported aircraft.

## Check before every release and after every major Sim Update

1. Read the simulator's current `/JS/dataStorage.js` and `Highlight.js` (Coherent debugger, port 19999) and compare
   them with the interface descriptions. Update the description, the implementation and the tests if they differ.
2. Run `npm test` with a local copy of the current originals (`ICDU_ORIG_DATASTORAGE`, `ICDU_ORIG_HIGHLIGHT`).
3. Cold start the simulator with the package installed and check: the EFB, one aircraft iCDU does not support,
   and every supported aircraft that uses an override (table above).
4. Update the "Verified" column with the simulator version and date.
