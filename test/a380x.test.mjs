// SPDX-License-Identifier: GPL-3.0-or-later
// The FlyByWire A380X: the crop and the taps on the page, the KCCU keys, the server's queue and the script in the MFD.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { store, profileFor } from './helpers/profiles.mjs';
import { mfdPlace, mfdTap, MFD, A380_JS, A380_KEYS } from '../src/a380-page.js';
import { startCduServer } from '../src/cdu-server.js';
import { VideoSource } from '../src/video.js';
import { restoreWindowCli } from '../src/window.js';
import { LAYOUTS } from '../src/profiles/registry.js';

const quiet = { info() {}, warn() {}, debug() {} };
const SCRIPT = fs.readFileSync(new URL('../sim-package/z-msfsdeck-cdu/html_ui/Pages/VCockpit/Instruments/MSFSDeck/msfscdu_a380.js', import.meta.url), 'utf8');
const LOADER = fs.readFileSync(new URL('../sim-package/z-msfsdeck-cdu/html_ui/JS/dataStorage.js', import.meta.url), 'utf8');

test('A380X: recognised by its SimObject in every livery, as video with a touch screen', () => {
  const p = profileFor('Pride A380X', { aircraftLoaded: 'SimObjects\\Airplanes\\FlyByWire_A380_842\\aircraft.CFG' });
  assert.equal(p?.id, 'fbw-a380x');
  assert.deepEqual([p.screen, p.window, p.touch, p.keyboard, p.status], ['video', 'A380X_MFD', true, 'a380', 'experimental']);
  assert.equal(profileFor('FlyByWire A320neo', { aircraftLoaded: 'SimObjects\\Airplanes\\FlyByWire_A320_NEO\\aircraft.CFG' })?.id, 'fbw-a32nx');
  assert.ok(store.entries.filter((e) => e.profile.id !== 'fbw-a380x').every((e) => !LAYOUTS[e.profile.layout].touch));
});

test('A380X: every key on the page is a KCCU key', () => {
  const p = profileFor('Pride A380X', { aircraftLoaded: 'SimObjects\\Airplanes\\FlyByWire_A380_842\\aircraft.CFG' });
  for (const k of LAYOUTS['a380-mfd'].keys) assert.match(p.control(k)?.click?.h ?? '', /^[A-Z0-9]+$/, k);
  assert.deepEqual(['CLR', 'DIV', 'ENTER', 'EXEC', 'Q', 'FPLN'].map((k) => p.control(k).click.h), ['BACKSPACE', 'SLASH', 'ENT', 'ENT', 'Q', 'FPLN']);
  assert.equal(p.control('L1'), undefined);
});

test('A380X: a tap hits the same point in the MFD whatever shape the window has', () => {
  // Measured in the sim 2026-12-23 (window 1456x985, black borders above and below): image pixel -> page pixel.
  const points = [[50, 914, 57, 989, 1], [71, 102, 80, 71, 1], [326, 861, 369, 929, 1], [825, 914, 933, 989, 2]];
  for (const [ix, iy, x, y, side] of points) {
    const pl = mfdPlace(500, 667, 1456, 985, side, MFD), zoom = pl.width / 1456;
    const t = mfdTap(pl.left + ix * zoom, pl.top + iy * zoom, pl, side, MFD);
    assert.ok(Math.abs(t.x * MFD.w - x) < 1.5 && Math.abs(t.y * MFD.h - y) < 1.5, `${ix},${iy} -> ${t.x * MFD.w},${t.y * MFD.h}`);
  }
  for (const [iw, ih] of [[1646, 1024], [1630, 985], [1456, 985], [900, 1000]]) for (const side of [1, 2]) {
    const pl = mfdPlace(600, 700, iw, ih, side, MFD), t = mfdTap(300, 350, pl, side, MFD);   // the middle of the box = the middle of the side
    assert.ok(Math.abs(t.x * MFD.w - ((side === 2 ? MFD.fo : 0) + 384)) < 0.01 && Math.abs(t.y * MFD.h - (MFD.top + MFD.h) / 2) < 0.01, `${iw}x${ih} side ${side}`);
  }
  const pl = mfdPlace(600, 700, 1646, 1024, 1, MFD);
  assert.equal(mfdTap(1, 350, pl, 1, MFD), null, 'beside the MFD');
  const full = mfdPlace(768, MFD.h - MFD.top, 1646, 1024, 1, MFD);   // a box of exactly the visible part: from the menu row to the bottom
  assert.deepEqual([full.top, full.left, full.k], [-MFD.top, 0, 1]);
  assert.equal(mfdTap(10, -1, full, 1, MFD), null, 'the cut-off row takes no taps');
  assert.equal(mfdPlace(600, 700, 0, 0, 1, MFD), null, 'no image yet');
});

test('A380X: every arrangement has all keys once, in rows of equal width', () => {
  const want = [...LAYOUTS['a380-mfd'].keys, 'FMS'].sort();
  for (const [name, rows] of Object.entries(A380_KEYS)) {
    const at = {};   // key -> its places; a tall key must be a rectangle, otherwise the browser drops the whole grid
    rows.forEach((r, y) => { let x = 0; for (const [k, w] of r) { if (k) (at[k] ??= []).push([y, x, w]); x += w; } assert.equal(x, rows[0].reduce((n, [, w]) => n + w, 0), `${name} row ${y + 1}`); });
    assert.deepEqual(Object.keys(at).sort(), want, name);
    for (const [k, p] of Object.entries(at)) p.forEach(([y, x, w], i) => assert.deepEqual([y, x, w], [p[0][0] + i, p[0][1], p[0][2]], `${name} ${k}`));
  }
});

test('A380X: the page script is valid', () => { new vm.Script(A380_JS); });

async function serve(profile) {
  const cdu = startCduServer({ sim: { connected: true, send: () => assert.fail('nothing goes through SimConnect'), schedule() {} }, log: quiet, profile: () => profile, port: 0 });
  await new Promise((r) => (cdu.server.listening ? r() : cdu.server.once('listening', r)));
  const base = `http://127.0.0.1:${cdu.server.address().port}`;
  const post = async (path, body, headers = {}) => { const r = await fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: base, ...headers }, body: JSON.stringify(body) }); return { status: r.status, body: await r.json() }; };
  const sync = () => post('/api/sync', { v: 1, touch: true, side: 1, screen: null }, { Origin: 'coui://html_ui' });
  return { cdu, base, post, sync };
}

test('A380X: taps and keys wait for the script, in order, and never for one that is gone', async (t) => {
  const s = await serve(profileFor('Pride A380X', { aircraftLoaded: 'SimObjects\\Airplanes\\FlyByWire_A380_842\\aircraft.CFG' }));
  try {
    assert.equal((await s.post('/api/tap', { x: 0.1, y: 0.1 })).status, 409, 'no script yet');
    assert.deepEqual((await s.sync()).body, []);
    assert.equal((await s.post('/api/tap', { x: 0.05, y: 0.07 })).status, 200);
    assert.equal((await s.post('/api/key', { key: 'DIR', side: 1 })).status, 200);
    assert.equal((await s.post('/api/key', { key: 'CLR', side: 2, hold: true })).status, 200);
    assert.deepEqual((await s.sync()).body, [{ x: 0.05, y: 0.07 }, { h: 'DIR', side: 1 }, { h: 'BACKSPACE', side: 2 }]);
    assert.deepEqual((await s.sync()).body, [], 'only once');
    for (const b of [{ x: 1, y: 0 }, { x: -0.1, y: 0 }, { x: '0.1', y: 0.1 }, {}, null]) assert.equal((await s.post('/api/tap', b)).status, 409, JSON.stringify(b));
    assert.equal((await s.post('/api/tap', { x: 0.1, y: 0.1 }, { Origin: 'http://evil.example' })).status, 403);
    assert.equal((await (await fetch(`${s.base}/api/status`)).json()).touch, true);
    await s.post('/api/tap', { x: 0.2, y: 0.2 });
    const now = Date.now(); t.mock.method(Date, 'now', () => now + 6000);
    assert.equal((await s.post('/api/tap', { x: 0.1, y: 0.1 })).status, 409, 'the script is gone');
    assert.deepEqual((await s.sync()).body, [], 'an old tap is not carried out late');
  } finally { s.cdu.close(); }
});

test('A380X: other aircraft take no taps', async () => {
  const s = await serve(profileFor('FlyByWire A320neo', { aircraftLoaded: 'SimObjects\\Airplanes\\FlyByWire_A320_NEO\\aircraft.CFG' }));
  try { assert.equal((await s.post('/api/tap', { x: 0.1, y: 0.1 })).status, 409); } finally { s.cdu.close(); }
});

test('A380X: the script clicks at the tapped point and sends KCCU events, and one failure does not stop the rest', () => {
  const events = [], h = [], sent = []; let tick, reply = [];
  const el = { dispatchEvent: (e) => events.push([e.type, e.clientX, e.clientY]) };
  const mfd = { onInteractionEvent: (a) => h.push(a[0]) };
  const ctx = vm.createContext({ Date, JSON, setInterval: (f) => { tick = f; }, setTimeout() {},
    document: { elementFromPoint: (x) => { if (x > 1600) throw new Error('x'); return el; }, querySelector: (q) => (q === 'a380x-mfd' ? mfd : null) },
    MouseEvent: class { constructor(type, o) { Object.assign(this, o, { type }); } },
    XMLHttpRequest: class { open(m, u) { this.u = u; } setRequestHeader() {} send(b) { sent.push([this.u, JSON.parse(b)]); this.responseText = JSON.stringify(reply); this.onload(); } } });
  vm.runInContext('var window = this; innerWidth = 1646; innerHeight = 1024;' + SCRIPT, ctx);
  reply = [{ x: 0.99, y: 0.5 }, { x: 0.5, y: 0.25 }, { h: 'DIR', side: 1 }, { h: 'ENT', side: 2 }, { h: 'X;Y' }, { x: 2, y: 0 }];
  tick();
  assert.deepEqual(sent[0], ['http://127.0.0.1:8095/api/sync', { v: 1, touch: true, side: 1, screen: null }]);
  assert.deepEqual(events, ['mousemove', 'mousedown', 'mouseup', 'click'].map((n) => [n, 823, 256]));
  assert.deepEqual(h, ['A32NX_KCCU_L_DIR', 'A32NX_KCCU_R_ENT']);
});

test('A380X: the loader in dataStorage.js starts the script in the MFD only', () => {
  const run = (tag) => {
    const loaded = []; let tick;
    const ctx = vm.createContext({ Coherent: {}, RegisterViewListener() {}, setInterval: (f) => { tick = f; return 1; }, clearInterval() {},
      document: { getElementById: () => null, querySelector: (q) => (q.split(', ').includes(tag) ? {} : null), createElement: () => ({}), head: { appendChild: (s) => loaded.push(s.src.split('/').pop()) } } });
    vm.runInContext('var window = this;' + LOADER, ctx); tick(); return loaded;
  };
  assert.deepEqual(run('a380x-mfd'), ['msfscdu_a380.js']);
  assert.deepEqual(run('a32nx-mcdu'), ['msfscdu_fbw.js']);
  assert.deepEqual(run('a380x-pfd'), []);
});

test('A380X: the video follows the window\'s size (a tap must match the image); other aircraft as before', () => {
  for (const [conf, starts] of [[{ width: 1646, followSize: true }, 3], [{}, 1]]) {
    const v = new VideoSource({ log: quiet }); let n = 0; v.restart = () => { n++; };
    v.configure(conf); v.setWindow('hwnd:1');
    for (const w of [1630, 1456, 1456, 1646]) v.setSize({ w, h: 985 });
    assert.deepEqual([n, v.width], [starts, conf.width ?? 512]);
  }
});

test('Restore tool: also finds the A380X\'s MFD, but only when there is no MCDU window', () => {
  const cli = (...out) => { const asked = []; return [restoreWindowCli((s) => { asked.push(/A380X_MFD/.test(s)); return out[asked.length - 1]; }), asked]; };
  assert.deepEqual(cli('restored'), [0, [false]]);
  assert.deepEqual(cli('none', 'restored'), [0, [false, true]]);
  assert.deepEqual(cli('none', 'none'), [3, [false, true]]);
  assert.deepEqual(cli('ambiguous'), [4, [false]]);
  assert.deepEqual(cli('none', 'failed'), [2, [false, true]]);
});
