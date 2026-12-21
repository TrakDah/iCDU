# Interface of `html_ui/JS/dataStorage.js` (specification for iCDU's own implementation)

The simulator's fs-base file `/JS/dataStorage.js` is loaded by many instruments. iCDU replaces the file (Globally Overriden
Base Sim Files) to get its loader in. Since 2026-12-20 iCDU's file is an **independent implementation** of the same
interface, not Asobo's text. The interface is described here in our own words; the implementation was written against this
description and is tested against the original's behaviour (`test/datastorage.test.mjs`, requires a local copy of the original).

## Global names (ordinary function declarations in a classic script, i.e. properties on `window`)

| Name | Behaviour |
|---|---|
| `OnDataStorageReady()` | If `window.document` exists: dispatch the event `dataStorageReady` (a plain `Event`) on the document. |
| `GetDataStorage()` | `null` if `Coherent.isAttached` is false. In an iframe (`window.frameElement` set): `window.top.datastorage`. Otherwise the global `datastorage`. |
| `GetStoredData(key)` | `storage.getData(key)`; `null` if there is no storage or if the call throws. |
| `SetStoredData(key, data)` | `storage.setData(key, data)` and its return value; `null` as above. |
| `DeleteStoredData(key)` | `storage.deleteData(key)` and its return value; `null` as above. |
| `SearchStoredData(key)` | `storage.searchData(key)` (a list of `{ key, data }`); `null` as above. |

## On load

1. `RegisterViewListener("JS_LISTENER_DATASTORAGE", OnDataStorageReady)`.
2. `checkAutoload()` (defined by the sim's other scripts).

## Known, intentional differences

- The original's `SearchStoredData` writes every match to the console. iCDU's does not (log output only).
- If `checkAutoload` is missing, iCDU's file skips the call instead of throwing.

## Dependency on Sim Updates

Checked before every release and after major Sim Updates (docs/GLOBAL-OVERRIDES.md): compare the sim's current
`/JS/dataStorage.js` with the table above (new functions, changed names or a changed order on load).
Verified against MSFS 2024 1.9.37 (2026-12-20): automated comparison tests 6/6; in the sim the EFB, DHC-6 (GNS 430/530),
737 MAX, 747-8, 787-9; stored data read across two restarts (written with the original and with iCDU's file).
