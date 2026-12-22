# Backlog

Known improvements that are not scheduled. There is a feature freeze until 1.0.0-beta.3; nothing here is started before it.
From the code review of `9f7de02` (2026-12-22). "Reproduced" means that it was shown with a test, "read" that it follows
from the code.

## Next

- **A key that could not be sent looks sent** (reproduced). `/api/key` answers `ok` even if the input event is missing, for
  example before the list of input events has arrived. Answer with an error so that the page shows "Key not sent".
  `src/cdu-server.js`, `src/sim.js`
- **Fast typing may arrive in the wrong order** (read). Each key is its own request, and Wi-Fi does not keep the order. Send
  the next key when the previous one has been answered. `src/cdu-page.js`
- **The text screen lacks the video's protection against sleep** (read). `/events` is not opened again when the page wakes up.
  Test first on an iPad: lock it for five minutes with a text aircraft. `src/cdu-page.js`
- **A page that stops reading collects memory** (reproduced: about 84 MB after 3,000 screens). Close the `/events` client when
  its buffer grows too large, as the video already does. `src/cdu-server.js`

- **A new browser always starts with the 747-8 layout** (reproduced), also with a 737 or 787 loaded. The page draws the 747
  keyboard before the first status arrives, and that counts as the user's layout. The right layout can be chosen in the bar
  and is then remembered. `src/cdu-page.js`, `src/boeing-page.js`

## Later

- GitHub Actions on Windows: `npm ci` and `npm test` for every pull request.
- Select and Hide run PowerShell synchronously, so video and keys pause meanwhile. Make them asynchronous. `src/window.js`
- `package.json` says Node 20 or later, but the build needs exactly the version in `THIRD-PARTY-NOTICES.md`.
- A damaged or locked `selection.json` is read as empty and overwritten by the next choice. Keep a copy first.
  `src/profiles/selection.js`
- The scripts in the simulator read the whole screen every 120 ms even when nobody is watching. Needs new tests in the
  simulator. `sim-package/`
