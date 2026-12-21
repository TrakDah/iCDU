// SPDX-License-Identifier: GPL-3.0-or-later
// Sprint 01B M5: assignment and approval (selection.json, 8.3/8.5), reload, the template and the profiles page's API.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createProfileStore, ASSIGNED_RANK } from '../src/profiles/runtime.js';
import { readSelection, findAssignment, identityKey } from '../src/profiles/selection.js';
import { repoRoot } from './helpers/profiles.mjs';

const A310 = { title: 'A310 SAS', aircraftLoaded: 'SimObjects\\Airplanes\\a310-300\\presets\\inibuilds\\a310 passenger\\config\\aircraft.CFG', atcModel: 'ATCCOM.AC_MODEL A310.0.text' };
import { stripComments } from '../src/profiles/loader.js';
const template = () => JSON.parse(stripComments(fs.readFileSync(path.join(repoRoot, 'user-template', 'profile.json'), 'utf8')));

function setup(profiles = {}) {
  const user = fs.mkdtempSync(path.join(os.tmpdir(), 'icdu-sel-'));
  fs.mkdirSync(path.join(user, 'profiles'));
  for (const [dir, json] of Object.entries(profiles)) {
    fs.mkdirSync(path.join(user, 'profiles', dir));
    fs.writeFileSync(path.join(user, 'profiles', dir, 'profile.json'), JSON.stringify(json));
  }
  const store = createProfileStore({ officialDir: repoRoot, userDir: user });
  return { user, store, write: (dir, json) => fs.writeFileSync(path.join(user, 'profiles', dir, 'profile.json'), JSON.stringify(json)) };
}

test('Template: the shipped example is a valid community profile when copied, and .template itself is skipped', () => {
  const { user, store } = setup({ 'my-a310': template() });
  fs.cpSync(path.join(repoRoot, 'user-template'), path.join(user, 'profiles', '.template'), { recursive: true });
  store.reload();
  assert.deepEqual(store.errors, []);
  const e = store.entries.find((x) => x.id === 'my-a310');
  assert.equal(e.source, 'community');
  assert.equal(e.experimental, false, 'same known namespace as the official A310');
  assert.equal(store.entries.filter((x) => x.source === 'community').length, 1);
});

test('Community profile is never chosen automatically, only suggested', () => {
  const { store } = setup({ 'my-a310': template() });
  const p = store.select(A310);
  assert.equal(p.id, 'a310-ini');
  assert.deepEqual(store.overview(A310).suggestions, ['my-a310']);
});

test('Approving a community profile assigns it; the fingerprint the page saw must match', () => {
  const { user, store } = setup({ 'my-a310': template() });
  const fp = store.overview(A310).profiles.find((p) => p.id === 'my-a310').fingerprint;
  assert.equal(store.assign(A310, { profile: 'my-a310', fingerprint: 'sha256:' + '0'.repeat(64) }), 'profile changed: review it again');
  assert.equal(store.assign(A310, { profile: 'my-a310', fingerprint: fp }), null);
  const p = store.select(A310);
  assert.equal(p.id, 'my-a310');
  assert.equal(p.rank, ASSIGNED_RANK);
  const saved = readSelection(path.join(user, 'selection.json')).selection;
  assert.deepEqual(saved.assignments[0].identity, { simObject: 'a310-300' });
  assert.equal(saved.assignments[0].fingerprint, fp);
  // Survives a restart.
  const again = createProfileStore({ officialDir: repoRoot, userDir: user });
  assert.equal(again.select(A310).id, 'my-a310');
});

test('Non-functional change keeps the approval; a changed command makes it dormant until approved again', () => {
  const { store, write } = setup({ 'my-a310': template() });
  store.assign(A310, { profile: 'my-a310', fingerprint: store.overview(A310).profiles.find((p) => p.id === 'my-a310').fingerprint });
  const t = template();
  t.screen.lskLines = [0.1, 0.09]; t.name = 'Renamed';
  write('my-a310', t); store.reload();
  assert.equal(store.select(A310).id, 'my-a310', 'lskLines/name are not functional');
  assert.deepEqual(store.select(A310).lskLines, [0.1, 0.09], 'picked up without restart');
  t.controls.keys.CLR = 'L:A310_MCDU1_MENU';
  write('my-a310', t); store.reload();
  const p = store.select(A310);
  assert.equal(p.id, 'a310-ini', 'falls back to the official profile');
  assert.deepEqual(p.assignment, { profile: 'my-a310', state: 'changed' });
  assert.equal(store.overview(A310).assignment.state, 'changed');
});

test('Official profile can be assigned without approval; livery scope beats aircraft scope; unassign', () => {
  const { store } = setup({ 'my-a310': template() });
  const fp = store.overview(A310).profiles.find((p) => p.id === 'my-a310').fingerprint;
  assert.equal(store.assign(A310, { profile: 'my-a310', fingerprint: fp }), null);
  assert.equal(store.assign(A310, { profile: 'a310-ini', scope: 'livery' }), null);
  assert.equal(store.select(A310).id, 'a310-ini', 'this livery');
  assert.equal(store.select({ ...A310, title: 'A310 Lufthansa' }).id, 'my-a310', 'other liveries');
  assert.equal(store.unassign(A310, { scope: 'livery' }), null);
  assert.equal(store.select(A310).id, 'my-a310');
  assert.equal(store.unassign(A310, { scope: 'aircraft' }), null);
  assert.equal(store.select(A310).id, 'a310-ini');
  assert.equal(store.overview(A310).assignment, null);
});

test('Experimental profile: off by default, cannot be assigned until allowed, and goes dormant if turned off', () => {
  const t = template();
  t.id = 'odd-a310'; t.controls.namespace = 'XYZ_CDU_';
  t.controls.letters = 'L:XYZ_CDU_{key}'; t.controls.lsk = 'L:XYZ_CDU_LSK{n}{side}';
  t.controls.keys = Object.fromEntries(Object.keys(t.controls.keys).map((k) => [k, `L:XYZ_CDU_${k}`]));
  const { store } = setup({ odd: t });
  const e = store.overview(A310).profiles.find((p) => p.id === 'odd-a310');
  assert.equal(e.experimental, true);
  assert.equal(store.assign(A310, { profile: 'odd-a310', fingerprint: e.fingerprint }), 'experimental profiles are off');
  assert.equal(store.setExperimental(true), null);
  assert.equal(store.assign(A310, { profile: 'odd-a310', fingerprint: e.fingerprint }), null);
  assert.equal(store.select(A310).id, 'odd-a310');
  store.setExperimental(false);
  assert.equal(store.select(A310).id, 'a310-ini');
  assert.equal(store.select(A310).assignment.state, 'experimental-off');
});

test('A broken profile does not stop the others, and is reported', () => {
  const { user, store } = setup({ 'my-a310': template() });
  fs.mkdirSync(path.join(user, 'profiles', 'broken'));
  fs.writeFileSync(path.join(user, 'profiles', 'broken', 'profile.json'), '{ "schema": "icdu-profile/1", ');
  store.reload();
  assert.ok(store.entries.find((e) => e.id === 'my-a310'));
  assert.equal(store.entries.filter((e) => e.source === 'official').length, 10);
  assert.ok(store.overview(A310).errors.some((e) => /broken/.test(e.file)));
});

test('selection.json: bad entries are skipped, wrong schema gives an empty selection', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'icdu-sel-'));
  const f = path.join(dir, 'selection.json');
  fs.writeFileSync(f, JSON.stringify({ schema: 'icdu-selection/1', allowExperimental: 'yes', assignments: [
    { identity: { simObject: 'a310-300' }, profile: 'a310-ini' },
    { identity: { simObject: 'x' }, profile: '../evil' },
    { identity: { foo: 'x' }, profile: 'a310-ini' },
    { identity: { simObject: 'y' }, profile: 'a310-ini', run: 'calc.exe' },
  ] }));
  const r = readSelection(f);
  assert.equal(r.selection.assignments.length, 1);
  assert.equal(r.selection.allowExperimental, false, 'only true counts');
  assert.equal(r.errors.length, 3);
  fs.writeFileSync(f, JSON.stringify({ schema: 'other', assignments: [] }));
  assert.equal(readSelection(f).selection.assignments.length, 0);
  // The most specific assignment wins; case-insensitive.
  const sel = { assignments: [{ identity: { simObject: 'A310-300' }, profile: 'a' }, { identity: { simObject: 'a310-300', title: 'A310 SAS' }, profile: 'b' }] };
  assert.equal(findAssignment(sel, { simObject: 'a310-300', title: 'A310 SAS' }).profile, 'b');
  assert.equal(findAssignment(sel, { simObject: 'a310-300', title: 'Other' }).profile, 'a');
  assert.deepEqual(identityKey({ simObject: '', atcModel: 'B738', title: 'T' }), { atcModel: 'B738' });
});

test('Reload: a change in the user profiles folder is picked up by the watcher', async () => {
  const { user, store, write } = setup({ 'my-a310': template() });
  let fired = 0;
  const stop = store.watch(() => { fired++; });
  const t = template(); t.name = 'Watched';
  write('my-a310', t);
  for (let i = 0; i < 40 && !fired; i++) await new Promise((r) => setTimeout(r, 100));
  stop();
  assert.ok(fired >= 1, 'watcher fired');
  assert.equal(store.entries.find((e) => e.id === 'my-a310').profile.name, 'Watched');
  fs.rmSync(user, { recursive: true, force: true });
});

test('Profile page: script is valid JavaScript and profile text is only set as text', async () => {
  const { PROFILES_PAGE } = await import('../src/profiles-page.js');
  const js = PROFILES_PAGE.split('<script>')[1].split('</script>')[0];
  assert.doesNotThrow(() => new Function(js));
  assert.doesNotMatch(js, /innerHTML/);
});

test('Profile API: changes only from the page itself (JSON, same origin); no CORS preflight', async () => {
  const { startCduServer } = await import('../src/cdu-server.js');
  const calls = [];
  const profiles = { overview: () => ({ ok: 1 }), assign: (b) => { calls.push(b); return null; }, unassign: () => null, experimental: () => null, reload: () => null };
  const cdu = startCduServer({ sim: { connected: false }, log: { info() {}, warn() {} }, profile: () => undefined, profiles, port: 0 });
  await new Promise((r) => cdu.server.once('listening', r));
  const base = `http://127.0.0.1:${cdu.server.address().port}`;
  const body = JSON.stringify({ profile: 'my-a310', fingerprint: 'sha256:x' });
  assert.equal((await fetch(base + '/api/profiles', {})).status, 200);
  assert.equal((await fetch(base + '/api/profiles/assign', { method: 'POST', body, headers: { 'Content-Type': 'text/plain' } })).status, 403);
  assert.equal((await fetch(base + '/api/profiles/assign', { method: 'POST', body, headers: { 'Content-Type': 'application/json', Origin: 'http://evil.example' } })).status, 403);
  assert.equal((await fetch(base + '/api/profiles/assign', { method: 'OPTIONS' })).status, 403);
  assert.equal(calls.length, 0);
  const ok = await fetch(base + '/api/profiles/assign', { method: 'POST', body, headers: { 'Content-Type': 'application/json', Origin: base } });
  assert.equal(ok.status, 200);
  assert.deepEqual(calls, [{ profile: 'my-a310', scope: 'aircraft', fingerprint: 'sha256:x' }]);
  cdu.close();
});

test('Comments: profile files may have // and /* */ comments; errors keep the file line numbers', async () => {
  const { stripComments, parse } = await import('../src/profiles/loader.js');
  const raw = fs.readFileSync(path.join(repoRoot, 'user-template', 'profile.json'), 'utf8');
  assert.match(raw, /^\/\/ iCDU aircraft profile/);
  assert.equal(JSON.parse(stripComments(raw)).id, 'my-a310');
  assert.equal(JSON.parse(stripComments('{"u": "http://x/*y*/", "q": "a\\"//b"}')).u, 'http://x/*y*/');
  const errs = [];
  parse(Buffer.from('// one\n// two\n{ "a": 1,, }'), 'f', (f, e) => errs.push(e.message));
  assert.match(errs[0], /line 3/);
});
