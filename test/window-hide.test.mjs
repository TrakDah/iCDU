// SPDX-License-Identifier: GPL-3.0-or-later
// Hide on computer / Show on computer: the window always comes back to where the user had it (IC-03; review of 9f7de02,
// point 4), also when Show follows before the watcher has reported the position, or after the watcher was restarted.
import test from 'node:test';
import assert from 'node:assert/strict';
import { WindowKeeper, restoreScript } from '../src/window.js';
import { sleep, CLS, TITLE, fakeWindows } from './helpers/windows.mjs';

const log = { info() {}, warn() {} };
const win32 = { skip: process.platform !== 'win32', timeout: 60000 };
const until = async (f, ms = 20000) => { const end = Date.now() + ms; while (Date.now() < end) { if (f()) return true; await sleep(50); } return false; };

test('Hide, live: Show pressed at once puts the window back where it was', win32, async () => {
  const w = fakeWindows(1, { wait: 14, x: 320, y: 310 });
  await w.ready;
  const k = new WindowKeeper({ log, onChange() {} });
  try {
    k.watch(TITLE, { w: 200, h: 180 }, { className: CLS });
    assert.ok(await until(() => k.hwnd), 'the watcher follows the window');
    await sleep(200);
    k.setHide(true); k.setHide(false);
  } finally { k.stop(); }
  const [r] = await w.done;
  assert.deepEqual([r.x, r.y], [320, 310]);
});

/** A keeper without PowerShell: the lines the watcher would write are fed by hand. */
function dryKeeper() {
  const k = new WindowKeeper({ log, onChange() {} });
  k.start = () => { k.proc = {}; }; k.stop = () => { k.proc = null; }; k.selectSize = () => {}; k.restoreSize = () => {};
  k.title = 'W'; k.line('hwnd:7'); k.line('500,400,450,400');
  return k;
}

test('Hide: the position is remembered from before the window was parked', () => {
  const k = dryKeeper();
  assert.deepEqual(k.home, { x: 500, y: 400 });
  k.setHide(true);
  assert.deepEqual(k.home, { x: 500, y: 400 }, 'known before the watcher has said anything');
  k.line('orig:510,405,466,439'); k.line('-666,100,450,400');
  assert.deepEqual(k.home, { x: 510, y: 405, w: 466, h: 439 }, 'the exact rectangle once it is reported; the parked position never');
});

test('Hide: a restarted watcher cannot replace the position with the parked one', () => {
  const k = dryKeeper(); k.setHide(true); k.line('orig:510,405,466,439');
  k.watcherRestarted(); k.line('orig:-666,100,466,439');
  assert.deepEqual(k.home, { x: 510, y: 405, w: 466, h: 439 });
  const q = dryKeeper(); q.setHide(true); q.watcherRestarted(); q.line('orig:-666,100,466,439');
  assert.deepEqual(q.home, { x: 500, y: 400 }, 'also when the first watcher never reported it');
});

test('Hide: a second Hide uses the new position, and another window never inherits it', () => {
  const k = dryKeeper(); k.setHide(true); k.line('orig:510,405,466,439');
  k.restoreHidden = () => {}; k.setHide(false); k.line('900,50,450,400');
  k.setHide(true); assert.deepEqual(k.home, { x: 900, y: 50 });
  k.line('hwnd:8'); assert.equal(k.home, null);
});

test('Restore: a position without a size keeps the window\'s size', () => {
  const s = restoreScript({ title: 'W', hwnd: 7, rect: { x: 500, y: 400 } });
  assert.match(s, /GetWindowRect/); assert.match(s, /@\(500, 400, \$rw, \$rh\)/); assert.doesNotMatch(s, /undefined|NaN/);
});
