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

test('Off screen, live: a popout outside every screen is reported, and only a press brings it back; the hidden one is left out', win32, async () => {
  const w = fakeWindows(2, { wait: 16 });                  // at -3000,-3000 and -3200,-3000
  const hwnds = (await w.ready).map(Number);
  const k = new WindowKeeper({ log, onChange() {} });
  let shown;
  try {
    k.watch(TITLE, { w: 200, h: 180 }, { className: CLS });
    assert.ok(await until(() => k.offscreen.length === 2), 'both are reported');
    k.setHide(true);
    const hidden = k.hwnd, other = hwnds.find((h) => h !== hidden);
    assert.ok(await until(() => k.offscreen.length), 'reported again while the other one is hidden');
    assert.deepEqual(k.offscreen, [other], 'the window hidden with Hide is not reported');
    shown = other; assert.equal(k.showOffscreen(), true);
    assert.deepEqual(k.offscreen, []); assert.equal(k.showOffscreen(), false);
  } finally { k.stop(); }
  for (const r of await w.done) assert.equal(r.x >= 0 && r.y >= 0, Number(r.hwnd) === shown, `${r.hwnd} at ${r.x},${r.y}`);
});

test('Off screen, live: a popout with another title is found and brought back too, but only one of the simulator\'s', win32, async () => {
  const w = fakeWindows(1, { wait: 14, more: [['SD', true], ['not a popout', false]] }), hwnds = (await w.ready).map(Number);
  assert.equal(hwnds.length, 3);
  const mk = () => new WindowKeeper({ log, onChange() {} });
  const k = mk(), foreign = mk();
  try {
    k.watch(TITLE, { w: 200, h: 180 }, { className: CLS, processes: ['powershell'] });
    foreign.watch(TITLE, { w: 200, h: 180 }, { className: CLS, processes: ['FlightSimulator2024'] });
    assert.ok(await until(() => k.offscreen.length === 2), 'the followed one and the one with another title');
    assert.deepEqual([...k.offscreen].sort(), [hwnds[0], hwnds[1]].sort());
    assert.equal(k.hwnd, hwnds[0], 'the other one is never followed');
    assert.deepEqual(foreign.offscreen, [], 'another program\'s windows are not reported');
    assert.equal(k.showOffscreen(), true);
  } finally { k.stop(); foreign.stop(); }
  for (const r of await w.done) assert.equal(r.x >= 0 && r.y >= 0, Number(r.hwnd) !== hwnds[2], `${r.hwnd} at ${r.x},${r.y}`);
});

test('Off screen, live: without a title nothing is followed, but popouts outside every screen are reported and fetched', win32, async () => {
  const w = fakeWindows(0, { wait: 12, more: [['PFD', true], ['not a popout', false]] }), hwnds = (await w.ready).map(Number);
  assert.equal(hwnds.length, 2);
  const k = new WindowKeeper({ log, onChange() {} });
  try {
    k.watch(null, undefined, { className: CLS, owned: true, processes: ['powershell'] });
    assert.ok(await until(() => k.offscreen.length), 'reported');
    assert.deepEqual(k.offscreen, [hwnds[0]]);
    assert.equal(k.hwnd, null, 'not followed');
    assert.equal(k.setHide(true), false); assert.equal(k.setLock(true), false);
    assert.equal(k.showOffscreen(), true);
  } finally { k.stop(); }
  for (const r of await w.done) assert.equal(r.x >= 0 && r.y >= 0, Number(r.hwnd) === hwnds[0], `${r.hwnd} at ${r.x},${r.y}`);
});

test('Restore: a position without a size keeps the window\'s size', () => {
  const s = restoreScript({ title: 'W', hwnd: 7, rect: { x: 500, y: 400 } });
  assert.match(s, /GetWindowRect/); assert.match(s, /@\(500, 400, \$rw, \$rh\)/); assert.doesNotMatch(s, /undefined|NaN/);
});
