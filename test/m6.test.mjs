// SPDX-License-Identifier: GPL-3.0-or-later
// Sprint 01B M6: security and regression tests (docs/architecture.md section 12) that are not already
// covered by the profiles/commands/identity/selection/popout tests.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { Sim } from '../src/sim.js';
import { startCduServer } from '../src/cdu-server.js';
import { createProfileStore } from '../src/profiles/runtime.js';
import { loadProfiles, stripComments } from '../src/profiles/loader.js';
import { buildManifest } from '../src/profiles/manifest.js';
import { parkScript } from '../src/window.js';
import { POPOUTS } from '../src/profiles/registry.js';
import { repoRoot, profileFor } from './helpers/profiles.mjs';

const quiet = { info() {}, warn() {}, debug() {} };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const A310 = { title: 'A310', aircraftLoaded: 'SimObjects\\Airplanes\\a310-300\\presets\\inibuilds\\a310 passenger\\config\\aircraft.CFG' };

/** A Sim without SimConnect: setLvar/input are logged. */
function fakeSim() {
  const sim = new Sim(quiet, { autoConnect: false });
  sim.connected = true; sim.handle = {}; sim.title = 'A310';
  sim.writes = [];
  sim.setLvar = (n, v) => { sim.writes.push([n, v]); return true; };
  sim.input = (n, v) => { sim.writes.push([n, v]); return true; };
  return sim;
}

test('L-vars: every press is released to 0, also when presses overlap in the queue', async () => {
  const sim = fakeSim();
  const p = profileFor('A310');
  const cdu = startCduServer({ sim, log: quiet, profile: () => p, port: 0 });
  await new Promise((r) => cdu.server.once('listening', r));
  for (const [k, hold] of [['A', false], ['CLR', true], ['B', false], ['L1', false]]) assert.equal(cdu.enqueueKey(k, hold), null);
  await sleep(200 + 1200 + 200 + 200 + 4 * 80 + 400);
  cdu.close();
  const state = new Map();
  let maxDown = 0;
  for (const [n, v] of sim.writes) { state.set(n, v); maxDown = Math.max(maxDown, [...state.values()].filter((x) => x === 1).length); }
  assert.equal(sim.writes.length, 8, 'four presses, each down and up');
  assert.ok([...state.values()].every((v) => v === 0), 'everything released');
  assert.equal(maxDown, 1, 'the queue never holds two keys down at once');
});

test('Aircraft change: presses still waiting for the old aircraft are dropped (the queue is emptied)', async () => {
  const sim = fakeSim();
  sim.send([{ lvar: 'L:A310_MCDU1_A', value: 1 }, { wait: 50 }, { lvar: 'L:A310_MCDU1_A', value: 0 }]);
  sim.schedule(() => sim.send({ lvar: 'L:A310_MCDU1_B', value: 1 }), 30);
  sim.resetAircraft();
  await sleep(120);
  assert.deepEqual(sim.writes, [['L:A310_MCDU1_A', 1]], 'nothing more is written into the new aircraft');
});

test('Profile switch while the iPad is connected: status follows the new profile, keys go to the new one', async () => {
  const sim = fakeSim();
  let p = profileFor('A310');
  const cdu = startCduServer({ sim, log: quiet, profile: () => p, port: 0 });
  await new Promise((r) => cdu.server.once('listening', r));
  const base = `http://127.0.0.1:${cdu.server.address().port}`;
  assert.equal((await (await fetch(base + '/api/status')).json()).keyboard, 'a310');
  p = profileFor('A330-300 (GE)'); sim.title = 'A330-300 (GE)';
  const st = await (await fetch(base + '/api/status')).json();
  assert.equal(st.keyboard, 'airbus');
  assert.deepEqual(st.lskLines, [0.060, 0.055]);
  assert.equal(cdu.enqueueKey('A', false), null);
  await sleep(300);
  cdu.close();
  assert.deepEqual(sim.writes[0], ['L:INI_MCDU1_A', 1]);
});

test('Alignment: lskLines from the profile equal the old page values; an override changes only them', () => {
  for (const t of ['A320neo V2', 'A321', 'A330-300 (GE)']) assert.deepEqual(profileFor(t).lskLines, [0.060, 0.055], t);
  assert.deepEqual(profileFor('A310').lskLines, [0.094, 0.080]);
  const user = fs.mkdtempSync(path.join(os.tmpdir(), 'icdu-m6-'));
  fs.mkdirSync(path.join(user, 'overrides'));
  fs.writeFileSync(path.join(user, 'overrides', 'a310-ini.json'), '// mine\n{ "schema": "icdu-profile/1", "screen": { "lskLines": [0.1, 0.09] } }');
  const store = createProfileStore({ officialDir: repoRoot, userDir: user });
  const p = store.select(A310), ref = profileFor('A310');
  assert.deepEqual(p.lskLines, [0.1, 0.09]);
  assert.equal(p.override, true);
  assert.equal(p.fingerprint, ref.fingerprint, 'an override is cosmetic');
  assert.deepEqual(p.pressSeq('A'), ref.pressSeq('A'));
});

test('Security: fuzzed profile files never crash the loader and never load blocked commands', () => {
  const user = fs.mkdtempSync(path.join(os.tmpdir(), 'icdu-fuzz-'));
  fs.mkdirSync(path.join(user, 'profiles'));
  const good = fs.readFileSync(path.join(repoRoot, 'user-template', 'profile.json'), 'utf8');
  const manifest = buildManifest(path.join(repoRoot, 'profiles'));
  let seed = 12345;
  const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  const junk = ['{', '}', '"', ':', ',', '[', ']', 'null', '1e999', '\u0000', '\\u0000', '/*', '//', '"L:FUEL_X"', '"../../x"', '\uFEFF'];
  for (let i = 0; i < 300; i++) {
    let s = good;
    for (let j = 0, n = 1 + rnd(4); j < n; j++) {
      const at = rnd(s.length);
      s = rnd(2) ? s.slice(0, at) + junk[rnd(junk.length)] + s.slice(at) : s.slice(0, at) + s.slice(at + 1 + rnd(20));
    }
    const dir = path.join(user, 'profiles', `f${i}`);
    fs.mkdirSync(dir); fs.writeFileSync(path.join(dir, 'profile.json'), s);
  }
  // Attempts with blocked commands and hijacking via namespace, id and priority.
  const t = JSON.parse(stripComments(good));
  const evil = (dir, mod) => { const x = structuredClone(t); mod(x); fs.mkdirSync(path.join(user, 'profiles', dir)); fs.writeFileSync(path.join(user, 'profiles', dir, 'profile.json'), JSON.stringify(x)); };
  evil('zz-ns', (x) => { x.id = 'zz-ns'; x.controls.namespace = 'FUEL_'; x.controls.letters = 'L:FUEL_{key}'; x.controls.lsk = 'L:FUEL_LSK{n}{side}'; x.controls.keys = { CLR: 'L:FUEL_CLR' }; });
  evil('zz-mix', (x) => { x.id = 'zz-mix'; x.controls.keys.CLR = 'L:XMLVAR_BATTERY'; });
  evil('zz-id', (x) => { x.id = 'a310-ini'; });
  evil('zz-prio', (x) => { x.id = 'zz-prio'; x.match = { simObject: ['a310-300'], preset: ['inibuilds/*'], titleWords: ['A310'], priority: 1000 }; });
  let r;
  assert.doesNotThrow(() => { r = loadProfiles({ officialDir: repoRoot, userDir: user, manifest }); });
  const store = createProfileStore({ officialDir: repoRoot, userDir: user, manifest });
  for (const e of store.entries) {
    const names = Object.values(e.profile.controls?.keys ?? {}).join(' ') + ' ' + (e.profile.controls?.letters ?? '');
    assert.doesNotMatch(names, /L:FUEL_|XMLVAR_BATTERY/, `${e.id} loaded with a blocked command`);
  }
  assert.ok(!store.entries.some((e) => e.id === 'zz-ns' || e.id === 'zz-mix'));
  assert.equal(store.entries.filter((e) => e.id === 'a310-ini').length, 1);
  assert.equal(store.entries.find((e) => e.id === 'a310-ini').source, 'official');
  assert.equal(store.select(A310).id, 'a310-ini', 'priority cannot take over an official profile');
  assert.equal(store.entries.filter((e) => e.source === 'official').length, 11);
  assert.ok(r.errors.length > 0);
  fs.rmSync(user, { recursive: true, force: true });
});

test('Approval: an upgraded official base that changes a command makes the community assignment dormant', () => {
  const off = fs.mkdtempSync(path.join(os.tmpdir(), 'icdu-off-'));
  fs.cpSync(path.join(repoRoot, 'profiles'), path.join(off, 'profiles'), { recursive: true });
  const user = fs.mkdtempSync(path.join(os.tmpdir(), 'icdu-usr-'));
  fs.mkdirSync(path.join(user, 'profiles', 'mine'), { recursive: true });
  fs.writeFileSync(path.join(user, 'profiles', 'mine', 'profile.json'), JSON.stringify({
    schema: 'icdu-profile/1', id: 'my-a339', name: 'My A339', extends: '.base/ini-airbus', match: { simObject: ['microsoft-a330'] } }));
  const A330 = { title: 'A330-900', aircraftLoaded: 'SimObjects\\Airplanes\\microsoft-a330\\presets\\inibuilds\\a330-900\\config\\aircraft.CFG' };
  const store = createProfileStore({ officialDir: off, userDir: user, manifest: buildManifest(path.join(off, 'profiles')) });
  const e = store.overview(A330).profiles.find((p) => p.id === 'my-a339');
  assert.ok(e, 'community profile extending an official base loads');
  assert.equal(store.assign(A330, { profile: 'my-a339', fingerprint: e.fingerprint }), null);
  assert.equal(store.select(A330).id, 'my-a339');
  // "Upgrade": the base profile changes, and the manifest for the new version comes with it.
  const bf = path.join(off, 'profiles', '.base', 'ini-airbus', 'profile.json');
  const b = JSON.parse(fs.readFileSync(bf, 'utf8'));
  b.controls.keys = { ...b.controls.keys, CLR: 'L:INI_MCDU1_DEL' };
  fs.writeFileSync(bf, JSON.stringify(b));
  const upgraded = createProfileStore({ officialDir: off, userDir: user, manifest: buildManifest(path.join(off, 'profiles')) });
  const p = upgraded.select(A330);
  assert.equal(p.id, 'a330-ini');
  assert.deepEqual(p.assignment, { profile: 'my-a339', state: 'changed' });
});

// A fake WASMINSTRUMENT window (class AceApp) in another process, without an owner.
const FAKE_WINDOW = `
Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices;
public static class FakeWin {
  public delegate IntPtr WndProc(IntPtr h, uint m, IntPtr w, IntPtr l);
  [StructLayout(LayoutKind.Sequential, CharSet=CharSet.Unicode)] public struct WNDCLASS { public uint style; public WndProc proc; public int c1, c2; public IntPtr inst, icon, cursor, bg; public string menu, cls; }
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern ushort RegisterClassW(ref WNDCLASS c);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern IntPtr CreateWindowExW(uint ex, string cls, string title, uint style, int x, int y, int w, int h, IntPtr p, IntPtr m, IntPtr i, IntPtr a);
  [DllImport("user32.dll")] public static extern IntPtr DefWindowProcW(IntPtr h, uint m, IntPtr w, IntPtr l);
  public static WndProc Keep = DefWindowProcW;
  public static IntPtr Make() { var c = new WNDCLASS(); c.proc = Keep; c.cls = "AceApp"; RegisterClassW(ref c); return CreateWindowExW(0, "AceApp", "WASMINSTRUMENT", 0, -3000, -3000, 100, 100, IntPtr.Zero, IntPtr.Zero, IntPtr.Zero, IntPtr.Zero); }
}
'@
$h = [FakeWin]::Make(); [Console]::Out.WriteLine("fake:" + [int64]$h); [Console]::Out.Flush()
Start-Sleep -Seconds 60
`;

/** Starts the search script, waits for the first answer, then creates the fake window (new = chosen in mode latest). */
async function captureWithFake(script) {
  const f = path.join(os.tmpdir(), `icdu-park-${process.pid}-${Date.now()}.ps1`);
  fs.writeFileSync(f, script);
  const park = spawn('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', f], { windowsHide: true });
  let out = '', err = '';
  park.stdout.on('data', (d) => { out += d; }); park.stderr.on('data', (d) => { err += d; });
  const until = async (re, ms) => { for (let i = 0; i < ms / 100 && !re.test(out); i++) await sleep(100); };
  await until(/hwnd:/, 20000);
  const before = out;
  const fake = spawn('powershell', ['-NoProfile', '-Command', FAKE_WINDOW], { windowsHide: true });
  let hwnd = '';
  await new Promise((resolve) => { fake.stdout.on('data', (d) => { const m = /fake:(\d+)/.exec(String(d)); if (m) { hwnd = m[1]; resolve(); } }); setTimeout(resolve, 20000); });
  await sleep(3000);
  park.kill(); fake.kill(); fs.rmSync(f, { force: true });
  return { hwnd, before, after: out.slice(before.length), err };
}

test('Window lock: a fake WASMINSTRUMENT window from another process is not captured', { skip: process.platform !== 'win32', timeout: 120000 }, async () => {
  const t = POPOUTS['msfs-wasm-instrument'];
  // Without the block the new fake window is chosen (so that the test shows something) ...
  const open = await captureWithFake(parkScript({ title: t.title, className: t.className }));
  assert.ok(open.hwnd && open.hwnd !== '0', `fake window created ${open.err}`);
  assert.match(open.after, new RegExp(`hwnd:${open.hwnd}\\b`), `the unprotected search picks the fake window: ${open.before} | ${open.after} | ${open.err}`);
  // ... with the popout type (owner + simulator process) it is not.
  const locked = await captureWithFake(parkScript({ title: t.title, className: t.className, owned: t.owned, processes: t.processes }));
  assert.ok(locked.hwnd && locked.hwnd !== '0');
  assert.doesNotMatch(locked.before + locked.after, new RegExp(`hwnd:${locked.hwnd}\\b`));
});
