// SPDX-License-Identifier: GPL-3.0-or-later
// Real windows (Windows only), with an own window class so that no simulator window can be touched (GH3 review, IC-03):
// a minimised popout that iCDU only follows stays minimised, and restoring without a handle never guesses between two
// windows with the same title.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parkScript, restoreScript, runPowerShellSync, restoreWindowCli } from '../src/window.js';
import { sleep, CLS, TITLE, fakeWindows, runPark } from './helpers/windows.mjs';

const win32 = { skip: process.platform !== 'win32', timeout: 120000 };

test('Window live: a minimised popout that is only followed stays minimised; a selected one is restored', win32, async () => {
  const follow = fakeWindows(1, { min: true, wait: 10 });
  const [h1] = await follow.ready;
  assert.ok(h1, 'test window created');
  const out = await runPark(parkScript({ title: TITLE, className: CLS, mode: 'latest' }), 5000);
  assert.match(out, new RegExp(`hwnd:${h1}\\b`), `the watcher follows the window: ${out}`);
  assert.equal((await follow.done)[0]?.iconic, true, 'still minimised');

  const lock = fakeWindows(1, { min: true, wait: 10 });
  const [h2] = await lock.ready;
  await runPark(parkScript({ title: TITLE, className: CLS, mode: 'lock', cur: h2 }), 5000);
  assert.equal((await lock.done)[0]?.iconic, false, 'the selected window is restored');
});

test('Window live: with several popouts already open, the one opened last is followed', win32, async () => {
  const three = fakeWindows(3, { wait: 7 });
  const hwnds = await three.ready;
  assert.equal(hwnds.length, 3);
  const out = await runPark(parkScript({ title: TITLE, className: CLS, mode: 'latest' }), 4000);
  assert.equal(/hwnd:(\d+)/.exec(out)?.[1], hwnds[2], `opened in the order ${hwnds}: ${out}`);
  // A window already followed is kept when the watcher starts again (Release, or after an error).
  const again = await runPark(parkScript({ title: TITLE, className: CLS, mode: 'latest', cur: hwnds[0] }), 2500);
  assert.equal(/hwnd:(\d+)/.exec(again)?.[1], hwnds[0]);
  await three.done;
});

test('Window live: restore without a handle does nothing when two windows share the title', win32, async () => {
  const two = fakeWindows(2, { wait: 6 });
  assert.equal((await two.ready).length, 2);
  assert.equal(runPowerShellSync(restoreScript({ className: CLS, title: TITLE })), 'ambiguous');
  const after = await two.done;
  assert.deepEqual(after.map((w) => [w.x, w.y]), [[-3000, -3000], [-3200, -3000]], 'neither window moved');

  const one = fakeWindows(1, { wait: 6 });
  await one.ready;
  assert.equal(runPowerShellSync(restoreScript({ className: CLS, title: TITLE })), 'restored');
  assert.notDeepEqual((await one.done).map((w) => [w.x, w.y]), [[-3000, -3000]], 'a single window is restored');
});

test('Restore helper: exit codes from the restore result, failures kept apart from "no window"', () => {
  const ok = (out) => () => out;
  assert.equal(restoreWindowCli(ok('restored')), 0);
  assert.equal(restoreWindowCli(ok('none')), 3);
  assert.equal(restoreWindowCli(ok('ambiguous')), 4);
  for (const out of ['failed', 'error: exit 1', 'error: ETIMEDOUT', '', 'restored\nnone', undefined]) assert.equal(restoreWindowCli(ok(out)), 2, String(out));
  assert.equal(restoreWindowCli(() => { throw new Error('spawn failed'); }), 2);
  // runPowerShellSync reports start failures, timeouts and exit codes instead of returning empty output.
  assert.equal(runPowerShellSync('x', () => ({ error: Object.assign(new Error('t'), { code: 'ETIMEDOUT' }) })), 'error: ETIMEDOUT');
  assert.equal(runPowerShellSync('x', () => ({ status: 1, stdout: 'restored' })), 'error: exit 1');
  assert.equal(runPowerShellSync('x', () => ({ status: 0, stdout: 'restored\r\n' })), 'restored');
  assert.match(restoreScript({ title: 'W' }), /elseif \(\[MsfsCduWinR\]::SetWindowPos\([^)]*\)\) \{ 'restored' \} else \{ 'failed' \}/);
  const main = fs.readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.match(main, /process\.exit\(restoreWindowCli\(\)\)/);
  const cmd = fs.readFileSync(new URL('../installer/Restore-MCDU-window.cmd', import.meta.url), 'utf8');
  for (const code of [0, 2, 3, 4]) assert.match(cmd, new RegExp(`if %ERRORLEVEL%==${code} echo `));
});
