// SPDX-License-Identifier: GPL-3.0-or-later
// A profile file that cannot be read (locked by an editor, virus scanner or sync) never stops the other profiles or iCDU
// (review of 9f7de02, point 3).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadProfiles } from '../src/profiles/loader.js';
import { createProfileStore } from '../src/profiles/runtime.js';
import { buildManifest } from '../src/profiles/manifest.js';
import { repoRoot } from './helpers/profiles.mjs';

const manifest = buildManifest(path.join(repoRoot, 'profiles'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const busy = () => Object.assign(new Error('EBUSY: resource busy or locked'), { code: 'EBUSY' });

function userDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'icdu-read-'));
  const src = JSON.parse(fs.readFileSync(path.join(repoRoot, 'profiles', 'b747-wt', 'profile.json'), 'utf8'));
  for (const id of ['mine-a', 'mine-b']) {
    fs.mkdirSync(path.join(dir, 'profiles', id), { recursive: true });
    fs.writeFileSync(path.join(dir, 'profiles', id, 'profile.json'), JSON.stringify({ ...src, id, name: id }));
  }
  fs.mkdirSync(path.join(dir, 'overrides'));
  fs.writeFileSync(path.join(dir, 'overrides', 'b747-wt.json'), '{ "controls": { "pressMs": 90 } }');
  return dir;
}
/** The real fs, where fn fails for paths containing part while lock.on. */
const locked = (fn, part, lock = { on: true }) => ({ ...fs, [fn]: (p, ...a) => { if (lock.on && String(p).includes(part)) throw busy(); return fs[fn](p, ...a); } });

test('Profiles: a locked file is reported and the others load', () => {
  const user = userDir();
  try {
    for (const fn of ['readFileSync', 'lstatSync', 'realpathSync']) {
      const r = loadProfiles({ officialDir: repoRoot, userDir: user, manifest, fs: locked(fn, path.join('mine-a', 'profile.json')) });
      const ids = r.profiles.map((p) => p.id);
      assert.ok(ids.includes('mine-b') && ids.includes('b747-wt') && !ids.includes('mine-a'), fn);
      assert.ok(r.errors.some((e) => /mine-a/.test(e.file) && /could not be read.*EBUSY/.test(e.message) && e.unreadable), `${fn}: ${JSON.stringify(r.errors)}`);
    }
    const o = loadProfiles({ officialDir: repoRoot, userDir: user, manifest, fs: locked('readFileSync', 'overrides') });
    assert.ok(o.profiles.some((p) => p.id === 'mine-a') && o.errors.some((e) => e.unreadable));
    const d = loadProfiles({ officialDir: repoRoot, userDir: user, manifest, fs: locked('readdirSync', path.join(user, 'profiles')) });
    assert.ok(d.profiles.some((p) => p.id === 'b747-wt') && d.errors.some((e) => e.unreadable), 'the whole user folder locked');
  } finally { fs.rmSync(user, { recursive: true, force: true }); }
});

test('Profiles: if a reload fails altogether, the previous profiles stay in use', () => {
  const user = userDir(), lock = { on: false }, warnings = [];
  try {
    let calls = 0;
    const m = { get profiles() { if (lock.on) throw busy(); calls++; return manifest.profiles; }, bases: manifest.bases };
    const store = createProfileStore({ officialDir: repoRoot, userDir: user, manifest: m, log: { info() {}, warn: (x) => warnings.push(x) } });
    const n = store.entries.length; assert.ok(n > 10 && calls);
    lock.on = true; assert.doesNotThrow(() => store.reload());
    assert.equal(store.entries.length, n); assert.ok(warnings.some((w) => /EBUSY/.test(w)));
    assert.ok(store.overview(null).errors.some((e) => /EBUSY/.test(e.message)), 'shown on the Profiles page');
  } finally { fs.rmSync(user, { recursive: true, force: true }); }
});

test('Profiles: a file locked during an automatic reload keeps the profile in use and is read again', { timeout: 20000 }, async () => {
  const user = userDir(), lock = { on: false };
  const store = createProfileStore({ officialDir: repoRoot, userDir: user, manifest, fs: locked('readFileSync', path.join('mine-a', 'profile.json'), lock) });
  let changes = 0; const stop = store.watch(() => { changes++; }, { retryMs: 300 });
  try {
    lock.on = true;
    const f = path.join(user, 'profiles', 'mine-a', 'profile.json');
    fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('"name":"mine-a"', '"name":"renamed"'));
    await sleep(900);
    assert.equal(store.entries.find((e) => e.id === 'mine-a')?.profile.name, 'mine-a', 'kept while the file is locked'); assert.equal(changes, 0);
    lock.on = false; await sleep(900);
    assert.equal(store.entries.find((e) => e.id === 'mine-a')?.profile.name, 'renamed'); assert.equal(changes, 1);
  } finally { stop(); fs.rmSync(user, { recursive: true, force: true }); }
});
