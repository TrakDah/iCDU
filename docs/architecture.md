# iCDU architecture: aircraft profiles as data, video and reconnection

Status: **version 3, implemented** in Sprint 01B (section 14) and shipped from 1.0.0-beta.1. Sections 1–17 describe the
aircraft profile system; sections 18–19 describe the video source, the reconnection handling and the popout window handling.
Section numbers are referenced from the source code and are kept stable.

History of the design: version 2 added three profile sources with personal **overrides**, shared **base profiles** in `.base`,
community profiles activated only by **explicit choice**, **verification status decided by the core**, capture only of
**approved popouts from the simulator process**, and **semantic checking** of sim commands beyond name patterns. Version 3
added inheritance of official base profiles by community profiles, a **hybrid model for namespaces** (8.4 and 9),
**approval tied to the effective functional configuration** (8.5), official verification that covers **base profiles** (9),
**more stable aircraft identification** (8.1), removal of `match` from overrides (5, 8.3) and **exact inheritance rules** for
partial objects (7.1).

## 1. Summary

Every aircraft is a self-contained folder with a `profile.json`. The profile is **pure data**: how the aircraft is recognised, which base layout is used, where the screen comes from and which sim command each key sends. All executable logic is owned by the core in `MSFS-CDU.exe`. A profile can only **choose and parameterise** what the core can already do.

Three sources, one format:

1. **Official profiles**, shipped with iCDU and replaced on upgrade.
2. **Community profiles**, downloaded folders. They are only used for an aircraft when the user has explicitly chosen them.
3. **Personal overrides**, small files with only the fields the user wants to adjust (e.g. LSK alignment). They are laid on top of the active profile and survive upgrades, while improvements in the official profile still come through.

The core finds folders regardless of name, skips dot folders (`.template`, `.base`), validates each file on its own and loads the valid ones. A broken file never affects any other.

Estimated effort at design time: about 9.5 working days (section 13).

## 2. Starting point (before Sprint 01B)

| Part | Where | Problem for the community |
|---|---|---|
| Recognition, keyboard, screen source, keys | `src/aircraft.js`: one list, key mapping as JavaScript functions | requires a change to the source code and a new exe |
| Keyboard layouts | `src/cdu-page.js` (`KEYBOARDS`: airbus, a310, b737, b787, boeing, cj4), `src/tristar-page.js` | layout and aircraft-specific details are mixed |
| Alignment of the line select keys with the video | `src/cdu-page.js` (`LINES`) | an aircraft-specific value in the page code |
| Popout size on Select | `src/window.js` (`MCDU_SIZE`) + `popoutSize` in the profile | already partly profile-driven |
| Screen readers in the sim | `sim-package/z-msfsdeck-cdu/.../MSFSDeck/msfscdu_*.js` | code that runs in the sim, cannot be data |

The key functions in `aircraft.js` follow a few patterns in practice (prefix + key name, LSK template, lookup table for special keys) and can be expressed as data without losing anything (section 6). The old `aircraft.js` has since been removed; it is kept as a test reference in `test/reference/aircraft-m0.js`.

## 3. Concepts

- **Core**: `MSFS-CDU.exe` with all executable logic: sim connection, key queue, video source, window handling, the pages and the screen readers in the sim package.
- **Base layout** (`layout`): keyboard and screen shape that the core draws, with fixed key ids: `airbus-mcdu`, `a310-mcdu`, `boeing-cdu`, `b737-cdu`, `b787-cdu`, `b737ng-cdu`, `b777-cdu`, `cj4-fmc`, `l1011-pms-ins`.
- **Integration** (`integration`): a named, core-owned component for the screen or keys that cannot be data: `wt-cdu-747`, `wt-fmc` (737/CJ4), `wt-787-mfd`, `fbw-mcdu`, `ini-l1011`, `pmdg-737`, `pmdg-777`. The screen scripts in the sim package are entirely core-owned for now.
- **Popout type** (`popout`): a core-defined kind of popped-out window that may be captured, e.g. `msfs-wasm-instrument`. The profile names a type, never a free window title.
- **Transport**: how a press reaches the sim: `lvar` (write 1, wait, write 0), `input` (input event with a value) or `integration` (the core's script in the sim).
- **Base profile**: a shared implementation for several aircraft, in `.base\<name>\profile.json`. Never loaded as an aircraft of its own, only via `extends`.
- **Profile**: a folder with `profile.json` that ties together recognition, layout, screen source and keys.
- **Override**: a file `overrides\<profile-id>.json` with a few permitted adjustment fields.

## 4. Folder structure

```
<installation folder>\                       chosen in the installer (program files replaced on upgrade)
  MSFS-CDU.exe
  PROFILES.md                                 guide + schema reference
  profiles\                                   OFFICIAL (the core verifies against a built-in list, section 9)
    .base\
      ini-airbus\profile.json                 shared iniBuilds Airbus (L:INI_MCDU1_*, video, airbus-mcdu)
    a310-ini\profile.json
    a320-ini\profile.json                     extends .base/ini-airbus
    a321-ini\profile.json                     extends .base/ini-airbus
    a330-ini\profile.json                     extends .base/ini-airbus
    b737-wt\  b747-wt\  b787-wt\  cj4-wt\  fbw-a32nx\  l1011-ini\

<installation folder>\user\                  the user's (never touched by an upgrade; the uninstaller leaves it)
  profiles\                                   COMMUNITY
    .template\profile.json + PROFILES.md      always ignored; a valid example with // comments
    my-a339\profile.json                      the folder name does not matter
  overrides\                                  PERSONAL ADJUSTMENTS
    a310-ini.json                             file name = profile id
  selection.json                              the user's explicit choice of community profile per aircraft
```

- The user's folder sits next to iCDU, `<installation folder>\user\`, rather than in `%APPDATA%\MSFS-CDU\`, so that it is easy to find. Official profiles are replaced on every upgrade. Everything under `user\` except `.template` is never touched by the installer; the uninstaller leaves it and says so. This follows T1–T4 (Transparency by Design).
- The installer only creates and refreshes `user\profiles\.template` (the example) and never overwrites anything else.
- A community profile is distributed as a zip with one folder. The user unpacks it into `profiles\` and then chooses it on the iPad.
- Only one level is read: `profiles\<folder>\profile.json` and `overrides\<id>.json`. Subfolders (except `.base` in the official folder), shortcuts and junctions are ignored.

## 5. Profile format (schema `icdu-profile/1`)

JSON (UTF-8). A versioned schema, built into the exe and documented in `PROFILES.md`.

```jsonc
{
  "schema": "icdu-profile/1",            // required; the major version must be supported
  "id": "a310-ini",                      // ^[a-z0-9][a-z0-9-]{1,39}$
  "name": "iniBuilds A310",              // 1–40 characters, plain text
  "version": "1.0.0",                    // the profile's own version (semver)
  "author": "iCDU",                      // plain text, optional
  "extends": null,                       // optional: ".base/<name>" (one level, section 7)

  "match": {
    "titleWords": ["A310"],              // whole words in TITLE, case-insensitive
    "notTitleWords": [],
    "priority": 0                        // -100..100, only decides between profiles of the SAME source
  },

  "layout": "a310-mcdu",
  "layoutTweaks": { "labels": {}, "hide": [] },

  "screen": {                            // exactly one of: video | integration
    "source": "video",
    "popout": "msfs-wasm-instrument",    // a popout type from the core's list, no free window title
    "popoutSize": { "w": 450, "h": 400 },
    "lskLines": [0.094, 0.080]
  },

  "controls": {
    "transport": "lvar",                 // lvar | input | integration
    "namespace": "A310_MCDU1_",          // ALL L-vars/input events must start with this (section 9)
    "pressMs": 200,                      // 40–1000
    "holdMs": 1200,                      // 300–3000
    "letters": "L:A310_MCDU1_{key}",
    "lsk": "L:A310_MCDU1_LSK{n}{side}",
    "keys": { "DIR": "L:A310_MCDU1_DIR_TO", "CLR": "L:A310_MCDU1_CLR" }
  }
}
```

Removed since v1: `status` (verification is set by the core) and `window` (replaced by `popout`).

Rules:

- Unknown fields give an error. This catches typos and prevents future fields from being used in secret.
- Key ids in `keys`, `labels` and `hide` must exist in the chosen layout.
- Templates may only contain `{key}`, `{n}` and `{side}`. The result must pass both the name pattern and the semantic check (section 9).
- Values are always presses (1 → wait → 0) or, for knobs, `set` within a declared `min..max` (at most 0–9).

### Override format (`overrides\<profile-id>.json`)

```json
{ "screen": { "lskLines": [0.094, 0.080] } }
```

Permitted fields in an override (anything else gives an error):

| Field | Why it is permitted |
|---|---|
| `screen.lskLines`, `screen.popoutSize` | purely visual |
| `controls.pressMs`, `controls.holdMs` | timing within the same limits as the profile |
| `layoutTweaks.labels`, `layoutTweaks.hide` | cosmetic |
| `name` | display name |

An override can **not** change `match`, key mappings, transport, namespace, screen source, popout type or `extends`. `match` was removed in version 3: an override is applied *after* the profile has been chosen, so it cannot also influence the choice. Own liveries and other variants are instead tied to a profile by **assignment** (8.3), which is part of the choice. Changed mappings require a community profile of one's own (with explicit choice). That way a personal adjustment can never block official improvements or sneak in sim commands.

## 6. Example profiles

### Base profile `.base/ini-airbus` (shared by the A320, A321, A330)

```json
{
  "schema": "icdu-profile/1",
  "id": "ini-airbus",
  "name": "iniBuilds Airbus (base)",
  "version": "1.0.0",
  "layout": "airbus-mcdu",
  "screen": {
    "source": "video",
    "popout": "msfs-wasm-instrument",
    "popoutSize": { "w": 450, "h": 400 },
    "lskLines": [0.060, 0.055]
  },
  "controls": {
    "transport": "lvar",
    "namespace": "INI_MCDU1_",
    "pressMs": 200,
    "letters": "L:INI_MCDU1_{key}",
    "lsk": "L:INI_MCDU1_LSK{n}{side}",
    "keys": {
      "DIR": "L:INI_MCDU1_DIR", "PROG": "L:INI_MCDU1_PROG", "PERF": "L:INI_MCDU1_PERF",
      "INIT": "L:INI_MCDU1_INIT", "DATA": "L:INI_MCDU1_DATA", "FPLN": "L:INI_MCDU1_FPLAN",
      "RADNAV": "L:INI_MCDU1_RADNAV", "FUEL": "L:INI_MCDU1_FUEL", "SEC": "L:INI_MCDU1_SEC",
      "ATC": "L:INI_MCDU1_ATC", "MENU": "L:INI_MCDU1_MENU", "AIRPORT": "L:INI_MCDU1_AIRPORT",
      "PREV": "L:INI_MCDU1_PREV", "NEXT": "L:INI_MCDU1_NEXT", "UP": "L:INI_MCDU1_UARROW",
      "DOWN": "L:INI_MCDU1_DOWN", "DOT": "L:INI_MCDU1_DECIMAL", "PLUSMINUS": "L:INI_MCDU1_PLUS",
      "DIV": "L:INI_MCDU1_SLASH", "SP": "L:INI_MCDU1_SPACE", "OVFY": "L:INI_MCDU1_OVERFLY",
      "CLR": "L:INI_MCDU1_CLR"
    }
  }
}
```

### A330 (inherits the base profile)

```json
{
  "schema": "icdu-profile/1",
  "id": "a330-ini",
  "name": "iniBuilds A330",
  "version": "1.0.0",
  "extends": ".base/ini-airbus",
  "match": { "titleWords": ["A330"] }
}
```

A change that only applies to the A320 is made in `a320-ini` and does not affect the A330. A change in `.base/ini-airbus` applies to all three, intentionally.

### A310 (own layout, own L-vars, no base profile)

```json
{
  "schema": "icdu-profile/1",
  "id": "a310-ini",
  "name": "iniBuilds A310",
  "version": "1.0.0",
  "match": { "titleWords": ["A310"] },
  "layout": "a310-mcdu",
  "screen": {
    "source": "video",
    "popout": "msfs-wasm-instrument",
    "popoutSize": { "w": 450, "h": 400 },
    "lskLines": [0.094, 0.080]
  },
  "controls": {
    "transport": "lvar",
    "namespace": "A310_MCDU1_",
    "pressMs": 200,
    "letters": "L:A310_MCDU1_{key}",
    "lsk": "L:A310_MCDU1_LSK{n}{side}",
    "keys": {
      "DIR": "L:A310_MCDU1_DIR_TO", "ENGOUT": "L:A310_MCDU1_ENGOUT", "PROG": "L:A310_MCDU1_PROG",
      "REF": "L:A310_MCDU1_REF", "INIT": "L:A310_MCDU1_INIT", "FPLN": "L:A310_MCDU1_FPLAN",
      "SEC": "L:A310_MCDU1_SEC_PLAN", "TOAPPR": "L:A310_MCDU1_TO_APPR", "MODE": "L:A310_MCDU1_MODE",
      "TACT": "L:A310_MCDU1_TACT_MODE", "MENU": "L:A310_MCDU1_MENU", "NEXT": "L:A310_MCDU1_NEXT",
      "UP": "L:A310_MCDU1_UARROW", "DOWN": "L:A310_MCDU1_DOWN", "DOT": "L:A310_MCDU1_DOT",
      "MINUS": "L:A310_MCDU1_MINUS", "PLUS": "L:A310_MCDU1_PLUS", "DIV": "L:A310_MCDU1_SLASH",
      "CLR": "L:A310_MCDU1_CLR"
    }
  }
}
```

### 787 (text via a core integration, input events + MFD clicks)

```json
{
  "schema": "icdu-profile/1",
  "id": "b787-wt",
  "name": "Boeing 787",
  "version": "1.0.0",
  "match": { "titleWords": ["787", "B787"] },
  "layout": "b787-cdu",
  "screen": { "source": "integration", "integration": "wt-787-mfd" },
  "controls": {
    "transport": "input",
    "namespace": "FMC_AS01B_1_",
    "letters": "FMC_AS01B_1_KEYBOARD_{key}",
    "keys": {
      "EXEC": "FMC_AS01B_1_BUTTON_EXEC", "DEL": "FMC_AS01B_1_BUTTON_DEL", "SP": "FMC_AS01B_1_BUTTON_SP",
      "DOT": "FMC_AS01B_1_BUTTON_DOT", "DIV": "FMC_AS01B_1_BUTTON_DIV",
      "PLUSMINUS": "FMC_AS01B_1_BUTTON_PLUSMINUS", "PREVPAGE": "FMC_AS01B_1_BUTTON_PREVPAGE",
      "NEXTPAGE": "FMC_AS01B_1_BUTTON_NEXTPAGE"
    },
    "integrationKeys": "wt-787-mfd"
  }
}
```

`integrationKeys`: the LSKs, the page keys (INIT REF, RTE, LEGS …) and CLR are handled by the core integration `wt-787-mfd` (clicks in the MFD and H events). The profile can only choose the integration, not change it.

### L-1011 TriStar (own panel, text via a core integration, knobs)

```json
{
  "schema": "icdu-profile/1",
  "id": "l1011-ini",
  "name": "iniBuilds L-1011 TriStar",
  "version": "1.0.0",
  "match": { "titleWords": ["L1011", "L-1011"] },
  "layout": "l1011-pms-ins",
  "screen": { "source": "integration", "integration": "ini-l1011" },
  "controls": {
    "transport": "integration",
    "integrationKeys": "ini-l1011",
    "namespace": "AIRLINER_INS_1_",
    "rotaries": {
      "INS_1_DISPLAY": { "input": "AIRLINER_INS_1_ROTARY_MODE", "min": 0, "max": 8 },
      "INS_1_AUTO":    { "input": "AIRLINER_INS_1_ROTARY_AUTO", "min": 0, "max": 2 },
      "INS_1_WPT":     { "input": "AIRLINER_INS_1_ROTARY_WPT",  "min": 0, "max": 9 }
    }
  }
}
```

## 7. Base layouts, base profiles and inheritance

- The core ships the base layouts (key ids, rows, screen shape). A new layout requires a new core version.
- `layoutTweaks` may change the text on existing keys and hide keys, not add or move them.
- **Base profiles** live in `.base\<name>\`. They are never loaded as aircraft of their own and have no `match`.
- `"extends": ".base/<name>"`: **one level**, only from a base profile. A base profile may not itself have `extends`.
- Community profiles may inherit **official, verified** base profiles one level deep, but cannot have their own `.base` in v1. An official profile then never depends on anything downloaded, and a community profile is always a single readable folder.

### 7.1 Exact merge rules

The same rule is used in both steps: **base profile → profile** and **effective profile → override**.

1. **Objects are merged recursively, key by key.** A key missing in the upper layer is kept from the lower one.
2. **Scalars and lists are replaced in their entirety.** `lskLines: [0.094, 0.080]` replaces the whole list; `match.titleWords` is not merged with the base profile's.
3. **Discriminators replace their whole object.** If the upper layer gives `screen.source` or `controls.transport` with a *different* value from the lower one, the whole `screen` or `controls` respectively is replaced, because the fields of a video screen (`popout`, `popoutSize`, `lskLines`) do not apply to an integration and vice versa. The same value counts as an ordinary merge.
4. **Nothing can be deleted.** `null` is not allowed. To remove a key, `layoutTweaks.hide` is used; to remove a mapping, the profile must stop inheriting.
5. **Validation in two steps.** Each layer is validated on its own against a *partial* schema (correct types, permitted fields, the override field list). The merged result is then validated against the *full* schema. Error messages say which layer the field came from.

Example: the base profile has `screen: { source: "video", popout: "msfs-wasm-instrument", popoutSize: {w:450,h:400}, lskLines: [0.060, 0.055] }`. An override `{ "screen": { "lskLines": [0.062, 0.057] } }` gives `screen: { source: "video", popout: "msfs-wasm-instrument", popoutSize: {w:450,h:400}, lskLines: [0.062, 0.057] }`. An override `{ "screen": { "popoutSize": { "h": 420 } } }` gives `popoutSize: { w: 450, h: 420 }`.

The rule and the examples are unit tests (M1).

## 8. Discovery, identification, choice and approval

Loading, in the same order every time:

1. Official: `<installation folder>\profiles\` and `.base\`.
2. Community: `<installation folder>\user\profiles\`.
3. Overrides: `<installation folder>\user\overrides\`.
4. Within each source: folders/files in ordinal, case-insensitive name order. Dot folders, shortcuts and folders without `profile.json` are skipped (the latter are logged).

### 8.1 Aircraft identification

Recognition based only on `TITLE` is not enough: in MSFS it is often the livery's name ("B787 10 Orbit Livery", "737 Max 8 BBJ"), and several implementations of the same type exist (iniBuilds A320neo V2, FlyByWire A32NX and Asobo's A320neo), and users install new liveries.

The core therefore builds an **aircraft identity** from several signals, from most to least stable:

| Signal | Source in SimConnect | Example | Property |
|---|---|---|---|
| `simObject` | the system state `AircraftLoaded` (the path to `aircraft.cfg`); the core extracts the package/SimObject folder name | `a310-300`, `FlyByWire_A320_NEO` | tells implementations apart; the same for all liveries of the same aircraft |
| `atcModel`, `atcType` | SimVars `ATC MODEL`, `ATC TYPE` | `A310`, `AIRBUS` | set by the developer, independent of the livery |
| `title` | SimVar `TITLE` | `A310 Air Liberté` | last resort |

The profile's `match` has fields for each signal, always **exact, case-insensitive comparisons or whole words**, never regex.

#### Measurements M0b (2026-12-21, MSFS 2024)

| Aircraft (TITLE) | AircraftLoaded: SimObject | preset (publisher/name) | ATC MODEL |
|---|---|---|---|
| A310 | `a310-300` | `inibuilds/a310 passenger` | `ATCCOM.AC_MODEL A310.0.text` |
| A320neo V2 | `microsoft-a320neo` | `inibuilds/a20n` | `ATCCOM.AC_MODEL_A20N.0.text` |
| A320neo V2 VIP | `microsoft-a320neo` | `inibuilds/a20n_vip` | same |
| FBW A32NX (3 liveries) | `FlyByWire_A320_NEO` | – | `ATCCOM.AC_MODEL_A20N.0.text` |
| A330-300 (GE) | `microsoft-a330` | `inibuilds/a330-300 (ge)` | empty |
| FBW A380X (2 liveries) | `FlyByWire_A380_842` | – | `ATCCOM.AC_MODEL A380.0.text` |
| A400M Cargo | `a400m` | `inibuilds/a400m_cargo` | `A400M` |
| 737 Max 8 Passengers | `asobo_b737max` | `asobo/b737max8_passengers` | `N738B` |
| 747-8i | `asobo_b747_8i` | `microsoft/a_b747_8_passenger` | `ATCCOM.AC_MODEL_B748.0.text` |
| 787-9 HorizonSim (RR) | `HorizonSim_B787_9_TRENT` | – | `B789` |
| 787-9 HorizonSim (GE) | `HorizonSim_B787_9_GENX` | – | `B789` |
| Citation CJ4 | `asobo_cj4` | `asobo/cj4` | `ATCCOM.AC_MODEL_C25C.0.text` |
| A321 | `microsoft-a321` | `inibuilds/a21n` | `ATCCOM.AC_MODEL_A20N.0.text` |
| B787 10 Orbit Livery | `Asobo_B787_10` | – | `ATCCOM.AC_MODEL_B78X.0.text` |
| L1011-500 | `inibuilds-l1011` | `inibuilds/l1011-500-stair` | empty |

Not measured: Asobo's own A320neo, other liveries of the A330 and 737.

Conclusions:

1. **The SimObject folder is not enough on its own.** The iniBuilds A320neo V2 lives in `microsoft-a320neo`, probably the same SimObject as Asobo's own A320neo; it is the **preset publisher** (`inibuilds`) that tells them apart. MSFS 2024 aircraft have the form `SimObjects\Airplanes\<simObject>\presets\<publisher>\<preset>\config\aircraft.cfg`; older packages (FBW, HorizonSim) have no presets.
2. **Liveries do not change AircraftLoaded.** FBW A32NX (three liveries) and A380X (two) gave the same path; variants in MSFS 2024 (A320 VIP) are presets of their own.
3. **TITLE is unstable.** While the FBW A32NX was loading, TITLE changed from "FlyByWire A320neo F10 Johan Rod Ghost" to "Airbus A320 Neo FlyByWire" after 5 s.
4. **AircraftLoaded can be stale right after a change.** On one A380X load it pointed to the previous aircraft (A330) while TITLE was already "Pride A380X". The identity must be read again until the path and TITLE are stable, and again on every TITLE change.
5. **ATC MODEL is not usable as the primary signal**: sometimes a translation key (`ATCCOM.AC_MODEL_A20N.0.text`), sometimes a code (`B789`), sometimes something else (`N738B` for the 737) and sometimes empty (A330, L1011). **ATC TYPE** is only the manufacturer. **ATC ID** and **ATC AIRLINE** are set by the user/flight and are not used.

#### Identity model (locked before M3)

The core extracts from AircraftLoaded:

- `simObject`: the folder after `SimObjects\Airplanes\` (`microsoft-a320neo`, `FlyByWire_A320_NEO`).
- `preset`: `<publisher>/<preset>` if the path has `presets` (`inibuilds/a20n`), otherwise empty.

`match` has the fields `simObject` (exact names, or the start of a name followed by `*`), `preset` (exact `publisher/preset` or `publisher/*`), `atcModel` (the core normalises `ATCCOM.AC_MODEL_A20N.0.text` and `ATCCOM.AC_MODEL A310.0.text` to `A20N`/`A310`) and `titleWords`. All comparisons are case-insensitive and otherwise exact.

Ranking: **simObject + preset** > **simObject** > **atcModel** > **titleWords**. A profile with `preset` only matches if both simObject and preset agree. Only after that are `priority`, the number of matched words and the id (alphabetically) used.

Examples: A320neo V2 `simObject: ["microsoft-a320neo"], preset: ["inibuilds/*"]`; FBW A32NX `simObject: ["FlyByWire_A320_NEO"]`; A310 `simObject: ["a310-300"], preset: ["inibuilds/*"]`; 747 `simObject: ["asobo_b747_8i"]`; HorizonSim 787-9 `simObject: ["HorizonSim_B787_9_TRENT", "HorizonSim_B787_9_GENX"]`. `titleWords` is kept as a fallback (e.g. for aircraft loaded without AircraftLoaded).

Stability: the identity counts as settled when three reads in a row (one per second) agree, and it is checked again after 15 and 30 s and on every TITLE change. If the profile changes after the identity has settled, it is logged.

Assignment (8.3) uses `simObject` + `preset` as the key for "all liveries of this aircraft". "This livery only" also uses TITLE (and can therefore be affected by point 3).

### 8.2 Which profile is used

1. **Assignment**: if the user has assigned the aircraft's identity to a profile on the iPad (8.3), and the profile is approved (8.5): that one.
2. Otherwise the **official** profile that matches best according to 8.1.
3. Otherwise matching **community profiles** are shown as suggestions on the iPad. Nothing is activated until the user chooses and approves.
4. Last, an **override** with the profile's id is laid on top (7.1).

A community profile can **never** take over an aircraft through a higher `priority`, the same id or a broader `match`. `priority` only decides between profiles within the same source.

### 8.3 Assignment

`selection.json` is written only by iCDU, when the user chooses on the iPad:

```json
{
  "schema": "icdu-selection/1",
  "assignments": [
    { "identity": { "simObject": "INI_A339" }, "profile": "community-a339", "fingerprint": "sha256:…", "approvedAt": "2026-12-21T10:40:00Z" },
    { "identity": { "simObject": "INI_A330", "title": "A330-300 SAS" }, "profile": "a330-ini" }
  ],
  "allowExperimental": false
}
```

- An assignment applies to the **identity** the iPad showed when the user chose: normally `simObject`, and only if that is missing `atcModel` or `title`. The user chooses on the iPad whether the choice applies to "this aircraft, all liveries" (`simObject`) or "this livery only" (`simObject` + `title`).
- This is the way for own liveries and variants. It also explains why `match` does not belong in an override: an override is only applied after the profile has been chosen.
- Assignment to an official profile needs no approval. Assignment to a community profile requires approval (8.5).

### 8.4 Id rules (deterministic)

- Official ids are reserved. A community profile with an official id is rejected, with a message that the id is reserved for the official profile and that the community profile needs its own id.
- Two community profiles with the same id: the first in name order is loaded, the other is marked "duplicate id, ignored" with both folder names.
- Two official profiles with the same id: a build error, caught by a test.
- Conflicts are logged with all candidates, and the iPad shows which profile is active and where it comes from.

### 8.5 Approval tied to the effective functional configuration

An approval applies to exactly the function the user saw, not just the profile's name.

- **Functional configuration** = the effective profile after inheritance (base profile + profile; an override cannot change functional fields): `layout`, `screen.source`, `screen.popout`, `screen.integration`, `controls.transport`, `controls.namespace`, `letters`, `lsk`, `keys`, `rotaries`, `integrationKeys`, plus the actual command names the templates give for every key in the layout.
- **Non-functional** (changes without a new approval): `name`, `author`, `version`, `match`, `lskLines`, `popoutSize`, `labels`, `hide`, `pressMs`, `holdMs`.
- **Fingerprint** = SHA-256 of the functional configuration as canonical JSON (sorted keys, expanded command names per key id). It is saved in the assignment together with the time.
- The fingerprint is recomputed on every load. **If it differs** (the community profile changed, or the official base profile it inherits from changed in an upgrade), the assignment is **dormant**: the profile is not used, and the iPad shows which commands were added, removed or changed and asks for a new approval.
- The approval always shows: the profile's name and folder, base profile, namespace, whether the namespace is known or experimental (9.1), the number of commands and the full list on request.

## 9. Security model

Starting point: a community profile is untrusted input from a forum. OWASP's distinction applies: **syntactic** validation (the right form) is not enough, **semantic** validation (a permitted meaning) is also needed.

| Threat | Protection |
|---|---|
| Code injection in the exe | Profiles are read with `JSON.parse` and validated against the schema. No `eval`, `require`, `import`, `Function` or dynamic modules; no scripts in profile folders are read. |
| Code injection on the iPad (XSS) | All profile texts are set with `textContent`, never `innerHTML`. Character set and length are limited. No URLs, no HTML and no images from profiles in v1. |
| Code injection in the sim | The screen scripts are entirely core-owned. `integration`/`integrationKeys` are chosen from the core's list; an unknown id gives an error. |
| Syntactically malformed sim commands | Only `lvar` and `input` directly. L-var `^L:[A-Za-z0-9_]{1,64}$`, input event `^[A-Z0-9_]{1,64}$`. No K, H or A: variables, no SimVars. Presses are always 1/0; knob `set` within a declared `min..max` (at most 0–9). |
| **Semantically unsuitable sim commands** (right form, wrong function) | **Hybrid model**, see 9.1. A syntactically correct name, or a CDU token in the name, is no guarantee of what the command does. Known namespaces have a list of approved commands in the core; unknown ones are experimental, off by default and require a separate approval. Absolute blocks always apply. Commands are only sent as the result of a press on the iPad, through the existing queue. |
| Capture of the wrong window | The profile names a **popout type**, not a title. The core defines the type `msfs-wasm-instrument` as: class `AceApp`, title `WASMINSTRUMENT`, **owned by the simulator's main window and belonging to the simulator process** (the process id is checked). Other programs cannot be captured, regardless of title. Still at most one video source, and only the selected window is moved/resized, on the user's Select/Hide. `popoutSize` is limited to 200–1200 px. |
| False verification | The profile cannot set its status. **The core decides** (9.2): official = present in the installation folder **and** the file's SHA-256 is in the exe's built-in manifest, **and the same applies to the base profile it inherits from**. The status `verified`/`candidate`/`experimental` is in the manifest, not in the profile. Community = always "community, not verified". A changed official file is treated as community and requires an explicit choice; a changed official base profile is not loaded at all. |
| Path attacks | Profiles contain no paths (except `extends`, which may only be `.base/<name>` with `[a-z0-9-]`). The core only reads `<folder>\profile.json` and `overrides\<id>.json`; `..`, absolute paths and reparse points (shortcuts, junctions) are rejected with `lstat`, and the resolved path must lie under the right root. |
| Resource abuse | `profile.json` at most 64 KiB, an override at most 4 KiB; at most 200 profile folders and 200 overrides; strings at most 64 characters; at most 200 keys; no user regex (`match` is whole words, no ReDoS); reload at most every 2 s. |
| Circumventing product limits | One video source, no automatic window moves, no network traffic and no telemetry are built into the core. The schema has no fields for them, and unknown fields give an error. |
| A personal override taking over | An override can only change the visual and timing fields in section 5. Mappings, sources and `match` cannot be changed. |
| An approved profile changed afterwards | The approval applies to the fingerprint of the effective functional configuration including inheritance (8.5). Every functional change, also in the inherited base profile, makes the assignment dormant until the user approves again. |

### 9.1 Hybrid model for sim commands

The core has a built-in, versioned **namespace register**. Each entry gives the transport and exactly which commands are approved:

```json
{ "namespace": "INI_MCDU1_", "transport": "lvar", "status": "known",
  "allow": { "names": ["L:INI_MCDU1_DIR", "L:INI_MCDU1_CLR", "…"],
             "patterns": ["L:INI_MCDU1_{A-Z0-9}", "L:INI_MCDU1_LSK{1-6}{L|R}"] } }
```

The patterns in the register are the core's own, with fixed character classes, not regexes written by profiles.

| The profile's namespace | What applies | The user's step |
|---|---|---|
| **Known**, all commands are in the register's `allow` | The profile can be loaded as community (not verified). | Approve the profile (8.5). |
| **Known**, but at least one command is missing from `allow` | The whole profile is treated as **experimental**. | As for an unknown namespace. |
| **Unknown** | **Experimental**, off by default. | 1) Turn on "Allow experimental profiles" (a setting on the iPad, off by default, `allowExperimental` in `selection.json`). 2) Approve the profile separately, with the whole command list visible and a clear warning. The profile is always shown marked EXPERIMENTAL. |

**Absolute blocks**, apply to all profiles and cannot be approved away:

- No K events, H events, A: variables, SimVars or calculator code from profiles (H events and clicks only exist in the core's integrations).
- The core's block list of names and prefixes that control the simulator itself or critical systems, e.g. `XMLVAR_`, pause, slew, camera, time, weather, position, fuel, engines, fire, doors and landing gear. The list lives in the core and grows with the core versions.
- Values are always presses 1/0, or knob `set` within a declared range of at most 0–9.
- Commands are only sent as the result of a press on the iPad, never on load or in the background.

A CDU token in the name (`MCDU`, `FMC` …) gives **no** rights. It is only used as a warning signal: an unknown namespace without a CDU token gets an extra warning in the approval.

New known namespaces are added to the core when an aircraft has been verified, and come with the next core version. The corresponding community profiles then automatically become non-experimental, but the assignment still requires a new approval if the fingerprint changed.

### 9.2 Official verification, including base profiles

- The build writes a **manifest** with SHA-256 for every official file, both `profiles\<id>\profile.json` and `profiles\.base\<name>\profile.json`, plus the status (`verified`/`candidate`/`experimental`) per profile. The manifest is embedded in the exe, not stored as a file next to it.
- An official profile is verified only if **both** its own hash and the hash of the base profile it inherits from match.
- An official **base profile** whose hash does not match is not loaded. All profiles that inherit it, official and community, get the error "base profile changed: .base/ini-airbus" and are not loaded.
- A community profile may only inherit base profiles that passed the check.
- Test (M1): change one byte in a base profile and check that all inheriting profiles are stopped with the right error.

## 10. Validation and fault isolation

- Each file is validated on its own, in its own `try`. An error in one file never stops others.
- A profile or override is loaded entirely or not at all. "Do what it can" applies at the file level: all valid ones are loaded, the invalid ones are listed with the reason. An invalid override is ignored and the active profile is used without it.
- Error messages point to the file and field, e.g.:
  - `my-a339\profile.json: controls.keys.FPLAN: the key does not exist in the layout "airbus-mcdu" (did you mean FPLN?)`
  - `my-a339\profile.json: controls.keys.DIR: "L:FUEL_PUMP_1" does not start with the namespace "A339_MCDU1_"`
  - `overrides\a310-ini.json: controls.letters: the field may not be changed in an override`
  - `x\profile.json: schema "icdu-profile/2" is not supported by this version (supports 1)`
  - `test\profile.json: line 14, column 3: invalid JSON (missing comma)`
- The status shows in the log, in `GET /api/profiles` (id, source, folder, status, override, errors) and in a list on the iPad under the gear.

## 11. Reloading without recompiling

- The core watches the folders (`fs.watch`, debounce 2 s) and has a "Reload profiles" button on the iPad (`POST /api/profiles/reload`).
- The reload builds a new set in the background and swaps atomically. A press in progress finishes first.
- **Cosmetic change** (only `lskLines`, `popoutSize`, `labels`, `hide`, `name`, timings): nothing reconnects, and the Select/Hide state, the selected window and the video are kept.
- **Functional change** (mappings, layout, screen source): the profile is swapped as on an aircraft change. If the active profile becomes invalid, the core keeps the last valid version until the aircraft changes, and shows the warning.

## 12. Tests

In addition to unit tests for the loader, schema and security rules:

| Test | What it secures |
|---|---|
| **Equivalence** (M3) | For every existing profile and every key id in the layout, the new engine gives exactly the same `pressSeq` (including long presses and knobs) as the old `aircraft.js` (`test/reference/aircraft-m0.js`). |
| **Identification** | Identities measured in M0b (`simObject`, `atcModel`, `title`) for the ten aircraft and several liveries give the right profile; FBW A32NX, iniBuilds A320neo V2 and Asobo's A320neo are told apart; the matching order in 8.1 is followed. All known TITLE strings and liveries from the logs (e.g. "B787 10 Orbit Livery", "Boeing 787-9 (RR) HorizonSim House", "737 Max 8 BBJ", "A330-300 (GE)", "L1011-500 Cabin w/ Lounge", "FlyByWire A320neo F10 …") give the same profile as before; unknown ones give none. |
| **Long presses and L-var reset** | Every L-var is written back to 0 after a press, also when a new press arrives during the wait and when the connection drops in the middle. |
| **Alignment** | `lskLines` from the profile and override give the same padding as the old `LINES` for Airbus and A310. |
| **Profile change while connected** | Aircraft change and reload with the iPad connected: no double streams, the right layout is drawn, the queue is emptied. |
| **Cosmetic reload** | A changed `lskLines` in an override keeps Select/Hide, the selected window and the video stream. |
| **Security** | JSON fuzzing; namespace violations; blocked names; reserved ids; reparse points; size limits; a community profile trying to take over via priority/id/match. |
| **Merging** (M1) | The rules in 7.1 with the examples there: partial `screen`, partial `popoutSize`, a discriminator change, lists are replaced, `null` is rejected, errors point out the layer. |
| **Approval** (M5) | The fingerprint changes on functional changes in the profile *and* in the inherited base profile, but not on cosmetic ones; a changed fingerprint makes the assignment dormant. |
| **Verification** (M1) | A changed byte in an official profile or base profile gives the right status and stops inheriting profiles. |
| **Hybrid model** (M2) | A known namespace with a command outside `allow` becomes experimental; experimental ones are not loaded without `allowExperimental` and a separate approval; absolute blocks cannot be approved away. |
| **Window block** | The popout type does not capture windows titled `WASMINSTRUMENT` from another process. |

## 13. Migration plan and effort

| Step | Content | Effort |
|---|---|---|
| M0 | Freeze the working zip as an internal reference (tag + archive + sha256) to compare against. | 0.25 d |
| M0b | Passive measurement: log `AircraftLoaded`, `ATC MODEL`, `ATC TYPE` and `TITLE` for the ten aircraft and some liveries. No commands to the sim. Locks the identity format (8.1). | 0.25 d |
| M1 | Schema, loader, validation, error report, discovery, id rules, `.base`/`extends` with merge rules (7.1), overrides, manifest and verification incl. base profiles (9.2). | 2.5 d |
| M2 | Generic key engine (templates, `rotaries`, `integrationKeys`), namespace register, hybrid model and absolute blocks (9.1). | 1.75 d |
| M3 | Identity and matching (8.1), convert the 10 profiles (+ `.base/ini-airbus`), equivalence and identification tests. | 1.25 d |
| M4 | The pages read layout, `layoutTweaks`, `lskLines`, `popoutSize` from the profile; popout type with process check. | 1.25 d |
| M5 | Reload, `/api/profiles`, assignment, fingerprint and approval on the iPad (8.3, 8.5), the experimental setting, `selection.json`, `.template`, `PROFILES.md`, installer. | 1.75 d |
| M6 | Security and regression tests (section 12), tests in the sim with the A310, A330, 787 and TriStar against the M0 reference. | 0.5 d |
| | **Total** | **≈ 9.5 d** |

The version 3 additions were designed in detail **before** the corresponding step was implemented: 7.1 and 9.2 before M1, 9.1 before M2, 8.1 after M0b and before M3, 8.3 and 8.5 before M5. Every step was its own commit that could be reverted.

## 14. Sprint placement

A dedicated **Sprint 01B – Aircraft Profiles**, before the external beta:

1. Freeze the working zip package as an internal reference (M0).
2. Carry out M0b–M6 with the frozen version as the comparison.
3. The external beta only after that, because the profile format determines how the community works going forward.

All product principles apply unchanged (Transparency by Design T1–T4, at most one video source, no automatic moves of other windows, no automatic test presses to the sim).

Not in this sprint: an **iCDU Profile Designer** (a local web page to choose an aircraft, move LSK lines with sliders, change key texts, test mappings and export a profile). The architecture makes it simple later, but it is a sprint of its own.

## 15. What a community user can do on their own

**Entirely on their own, without a change in the core:**

- Aircraft whose MCDU keys are **L-vars or input events within a namespace the core knows** and whose MCDU can be **popped out** as a simulator window (video), with an existing base layout. Examples: other variants of iniBuilds Airbuses, liveries and models that share a namespace with a supported aircraft.
- Aircraft with an **unknown namespace** as an **experimental** profile: fully working for users who turn on experimental profiles and approve the command list. Once the aircraft has been verified, the core can add the namespace as known.
- Aircraft that share a screen integration with an existing aircraft, e.g. another WT-based aircraft with the same FMC DOM as the 737/CJ4 (`wt-fmc`), if the keys are input events.
- **Personal adjustments** of any aircraft via `overrides\` (alignment, popout size, timings, labels, hidden keys), without losing official improvements.
- **Own liveries and variants** are tied to a profile by assignment on the iPad (8.3).
- Sharing profiles as a zip with one folder; the recipient chooses it explicitly.

**Still requires the core:**

- **New screen reading** (text from a new instrument): code in the sim, core-owned.
- **New base layouts** (another keyboard shape, new keys).
- Keys that can only be reached with **H events, K events, custom SimConnect events or clicks** (FBW, the 787's MFD keys, PMDG-like SDKs): new integrations in the core, which profiles can then reference.
- Making a new namespace **known** (non-experimental): the core adds it with approved commands to the register.
- **Touch screen/cursor** (A400M, A380X with KCCU).
- Aircraft whose MCDU cannot be popped out and that have no screen integration.
- Anything that would require more than one video source, automatic window handling or networking.

## 16. Decisions

| Question | Decision |
|---|---|
| The architecture | Implemented as Sprint 01B after M0 |
| Folder for user profiles | `<installation folder>\user\profiles\` (overrides in `user\overrides\`, choices in `user\selection.json`); not `%APPDATA%` |
| Replacing official profiles | Yes, but only through an explicit choice on the iPad; never via id or priority |
| `extends` | Yes, in v1, one level, from shared base profiles in `.base` |
| Community profiles and base profiles | May inherit official base profiles one level deep |
| Screen scripts | Entirely core-owned for now |
| Namespaces | Hybrid model: known namespaces and approved commands in the core; unknown ones experimental, off by default, a separate explicit approval; absolute blocks always apply; a CDU token is no guarantee |
| Profile Designer | Not in this sprint |

## 17. Open questions

None. The questions left open before M0b were answered by the measurements in 8.1: `simObject` is the same for all liveries of an aircraft and, together with `preset`, tells FBW, iniBuilds and Asobo apart; `ATC MODEL`/`ATC TYPE` are not stable enough to be the primary signal.

## 18. Video source and reconnection (aircraft with `screen.source: "video"`)

Aircraft whose MCDU text cannot be read (the iniBuilds Airbuses) are shown as video: the user pops out the captain's MCDU
in the sim, iCDU captures that window and streams it to the iPad.

### 18.1 Server side (`src/video.js`, `GET /video.mjpg`)

- **One ffmpeg process at most.** ffmpeg captures the selected window with Windows Graphics Capture
  (`gfxcapture=hwnd=…`, FFmpeg 8+) and writes concatenated JPEG images (`-f mjpeg`, 15 fps by default, 512 px wide).
  The bundled `ffmpeg.exe` is always started with an absolute path, never from `PATH`.
- **Only while someone is watching.** ffmpeg starts when the first video client connects and the window and its size
  are known. It is stopped 5 s after the last client has gone, so a short app switch on the iPad does not restart it.
  It is restarted only when the captured window changes, or once after Select/Unselect changed the window's size;
  a size change by the user does not restart it (gfxcapture scales the window into the start size).
- **Fan-out as MJPEG** (`multipart/x-mixed-replace`) to every client from the same ffmpeg output. The latest frame is
  sent to a new client at once.
- **Backpressure per client.** Each frame is written to a client in a single `write()`. If that returns `false` the
  client is *blocked*: the following whole frames are skipped for that client (never partial frames, nothing is
  queued) until `drain`. A client that stays blocked for 10 s (`BLOCKED_LIMIT_MS`) is closed. Memory per client is
  therefore at most one frame beyond the socket's buffer, and a slow or half-open client (an iPad that fell asleep)
  never affects the others. TCP keep-alive is enabled on the socket as an extra guard.
- **At most one stream per page.** Each page sends its page id in the stream URL. A new stream from the same page id
  closes that page's older stream at once (logged as *replaced by a newer stream from the same page*). There is no
  limit per IP address: Safari and the home-screen app on the same iPad, or a browser on the PC, each keep their own stream.
- **Diagnostics.** Every opened and closed video client is logged with its address, page id and reconnect number,
  duration, the reason for closing, frames sent and skipped, and the number of active clients. Nothing is logged per frame.

### 18.2 Page side (`src/cdu-page.js`)

A multipart image in Safari usually gives no `error` event when the connection dies after the first frame, and a page
restored from the back/forward cache or the home-screen app can hold dead connections. The page therefore manages the
stream explicitly:

- **A new element per connection.** Every (re)connect creates a new `img` element with a unique URL
  (`/video.mjpg?c=<page id>&g=<generation>&t=<time>`). The old element is torn down first: handlers removed, `src`
  emptied and the element removed from the DOM, so that WebKit aborts the request and frees the connection.
- **Generations.** A counter increases on every teardown. Every timer and callback checks its generation, so an old
  timer or event can never restart a torn-down stream.
- **Active unsubscribe when hidden.** On `visibilitychange` to hidden the page tears down its stream and cancels any
  pending reconnect. A hidden page never starts a stream. When the page becomes visible again the stream is
  re-established, also after a short hide.
- **Signals.** `visibilitychange` (visible again after an unsubscribe), `pageshow` with `persisted` (restored from the
  cache) and `online` request a reconnect. Simultaneous signals are merged into a single reconnect (one 300 ms timer),
  and a stream started less than 1.5 s ago is not restarted again. The element's `error` event remains as a fallback:
  a reported error gives a new stream after 2 s.
- **Local watchdog.** A timer ticks every 5 s. If more than 15 s have passed between two ticks (iOS froze the page)
  and the page is visible, the stream is re-established. This does not depend on the server's status: ffmpeg may have
  stopped while the page was asleep.
- **No periodic restarts.** A working stream is never restarted on a timer; only on an error, after the page has been
  hidden or frozen, or when the network comes back.
- **"Reconnecting…".** A new image stays hidden until its first frame has arrived; meanwhile the screen shows a
  discreet "Connecting…" or "Reconnecting…" instead of a broken-image icon. The pop-out instructions are only shown
  when no popped-out window exists.

The behaviour is covered by `test/video-clients.test.mjs` (backpressure, skipped frames, the 10 s limit, one stream
per page, a short hide without an ffmpeg restart) and was accepted on an iPad in the sim after sleep, app switching
and a network loss, in Safari and in the home-screen app.

## 19. Popout window handling (IC-03)

`src/window.js` follows the popped-out MCDU window with a single PowerShell process that checks once a second; there is
no native module.

- **Only the window the user chose is ever touched.** Unlocked, iCDU follows the most recently popped-out candidate
  (a window of the popout type, 9) and never moves or resizes it. No other popout is ever moved, restored or resized
  automatically. A popout outside every screen (MSFS may open a new one where the hidden one is) is reported on the
  iPad in amber, and is put on the main screen only when the user taps it. This works on every aircraft: where the
  screen is text, or there is no profile, iCDU follows no window but still reports the ones outside every screen.
- **Select** binds the capture to the current window and gives it the MCDU's own size (the position is kept), so the
  image has no black borders. **Unselect** gives it back its earlier size and follows the next popout that opens.
- **Hide** parks the selected window off screen (and selects it); **Reveal** puts it back where it was. Windows Graphics
  Capture keeps capturing a parked window, but not a minimised one, so a minimised window is restored.
- The state lives only in the server. It survives a reload of the iPad page but is never saved to disk: a window handle
  is only valid for one sim session, and a saved Hide must never move a new, unconfirmed window. On exit, and with
  `MSFS-CDU.exe --restore-window`, a parked window is put back.
