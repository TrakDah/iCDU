// SPDX-License-Identifier: GPL-3.0-or-later
// Sprint 01B M1: profile schema, merging (section 7.1), loader, overrides and verification (9.2).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { mergeLayers, originOf } from '../src/profiles/merge.js';
import { validateLayer, validateFull } from '../src/profiles/schema.js';
import { loadProfiles, applyOverride, sha256 } from '../src/profiles/loader.js';

const BASE = {
  schema: 'icdu-profile/1', id: 'ini-airbus', name: 'iniBuilds Airbus (base)', version: '1.0.0', layout: 'airbus-mcdu',
  screen: { source: 'video', popout: 'msfs-wasm-instrument', popoutSize: { w: 450, h: 400 }, lskLines: [0.060, 0.055] },
  controls: { transport: 'lvar', namespace: 'INI_MCDU1_', pressMs: 200, letters: 'L:INI_MCDU1_{key}', lsk: 'L:INI_MCDU1_LSK{n}{side}',
    keys: { DIR: 'L:INI_MCDU1_DIR', FPLN: 'L:INI_MCDU1_FPLAN', CLR: 'L:INI_MCDU1_CLR' } },
};
const A330 = { schema: 'icdu-profile/1', id: 'a330-ini', name: 'iniBuilds A330', version: '1.0.0', extends: '.base/ini-airbus', match: { titleWords: ['A330'] } };
const A310 = {
  schema: 'icdu-profile/1', id: 'a310-ini', name: 'iniBuilds A310', version: '1.0.0', match: { simObject: ['a310-300'], titleWords: ['A310'] },
  layout: 'a310-mcdu', screen: { source: 'video', popout: 'msfs-wasm-instrument', popoutSize: { w: 450, h: 400 }, lskLines: [0.094, 0.080] },
  controls: { transport: 'lvar', namespace: 'A310_MCDU1_', pressMs: 200, letters: 'L:A310_MCDU1_{key}', lsk: 'L:A310_MCDU1_LSK{n}{side}',
    keys: { DIR: 'L:A310_MCDU1_DIR_TO', CLR: 'L:A310_MCDU1_CLR' } },
};

// ---------- Merging (7.1) ----------

test('Merge: partial screen keeps the other fields (7.1 example)', () => {
  const { value } = mergeLayers([{ name: 'base', value: BASE }, { name: 'override', value: { screen: { lskLines: [0.062, 0.057] } } }]);
  assert.deepEqual(value.screen, { source: 'video', popout: 'msfs-wasm-instrument', popoutSize: { w: 450, h: 400 }, lskLines: [0.062, 0.057] });
  assert.equal(value.controls.keys.DIR, 'L:INI_MCDU1_DIR');
});

test('Merge: partial popoutSize merges per key; lists are replaced whole', () => {
  const { value } = mergeLayers([{ name: 'b', value: BASE }, { name: 'o', value: { screen: { popoutSize: { h: 420 } } } }]);
  assert.deepEqual(value.screen.popoutSize, { w: 450, h: 420 });
  const m = mergeLayers([{ name: 'b', value: { match: { titleWords: ['A320', 'A321'] } } }, { name: 'p', value: { match: { titleWords: ['A330'] } } }]);
  assert.deepEqual(m.value.match.titleWords, ['A330']);
});

test('Merge: keys merge per key; a different discriminator replaces the whole object', () => {
  const { value } = mergeLayers([{ name: 'b', value: BASE }, { name: 'p', value: { controls: { keys: { DIR: 'L:INI_MCDU1_DIR2' } } } }]);
  assert.equal(value.controls.keys.DIR, 'L:INI_MCDU1_DIR2');
  assert.equal(value.controls.keys.CLR, 'L:INI_MCDU1_CLR');
  const r = mergeLayers([{ name: 'b', value: BASE }, { name: 'p', value: { screen: { source: 'integration', integration: 'wt-fmc' } } }]);
  assert.deepEqual(r.value.screen, { source: 'integration', integration: 'wt-fmc' });
  const same = mergeLayers([{ name: 'b', value: BASE }, { name: 'p', value: { screen: { source: 'video', lskLines: [0.1, 0.1] } } }]);
  assert.equal(same.value.screen.popout, 'msfs-wasm-instrument');
  assert.equal(BASE.screen.lskLines[0], 0.060, 'the lower layer is not modified');
});

test('Merge: origin tells which layer a field came from', () => {
  const { origin } = mergeLayers([{ name: '.base/ini-airbus', value: BASE }, { name: 'a330', value: A330 }]);
  assert.equal(originOf(origin, 'controls.keys.DIR'), '.base/ini-airbus');
  assert.equal(originOf(origin, 'match.titleWords'), 'a330');
  assert.equal(originOf(origin, 'screen.popoutSize.w'), '.base/ini-airbus');
});

// ---------- Schema ----------

test('Schema: a full profile is valid; base and A310 examples from the design are valid', () => {
  assert.deepEqual(validateFull(A310), []);
  assert.deepEqual(validateFull(BASE, 'base'), []);
});

test('Schema: unknown fields, null, wrong schema version and typos give precise errors', () => {
  const msgs = (o, k = 'profile') => validateLayer(o, k).map((e) => `${e.path}: ${e.message}`);
  assert.match(msgs({ foo: 1 })[0], /^foo: unknown field/);
  assert.match(msgs({ screen: { lskLines: null } })[0], /^screen\.lskLines: null is not allowed/);
  assert.match(msgs({ schema: 'icdu-profile/2' })[0], /is not supported by this version \(supports 1\)/);
  const typo = validateFull({ ...A310, layout: 'airbus-mcdu', controls: { ...A310.controls, keys: { FPLAN: 'L:A310_MCDU1_FPLAN' } } });
  assert.ok(typo.some((e) => e.path === 'controls.keys.FPLAN' && /did you mean FPLN\?/.test(e.message)), JSON.stringify(typo));
  assert.match(msgs({ controls: { letters: 'L:X_{key}_{n}' } })[0], /the placeholder \{n\} does not exist/);
  assert.match(msgs({ controls: { lsk: 'L:X_LSK{n}' } })[0], /must contain \{n\} and \{side\}/);
  assert.match(msgs({ name: '<script>' })[0], /^name: must be/);
  assert.match(msgs({ match: { titleWords: ['A3.*'] } })[0], /^match\.titleWords/);
  assert.match(msgs({ match: { simObject: ['x'] } }, 'base')[0], /base profile has no match/);
});

test('Schema: video and integration fields cannot be mixed; lvar names are checked', () => {
  const p = { ...A310, screen: { source: 'integration', integration: 'wt-787-mfd', lskLines: [0.1, 0.1] } };
  assert.ok(validateFull(p).some((e) => e.path === 'screen.lskLines' && /only applies to source "video"/.test(e.message)));
  const bad = { ...A310, controls: { ...A310.controls, keys: { CLR: 'K:PAUSE_ON' } } };
  assert.ok(validateFull(bad).some((e) => e.path === 'controls.keys.CLR' && /is not an L-var/.test(e.message)));
  assert.ok(validateFull({ ...A310, screen: { ...A310.screen, popout: 'notepad' } }).some((e) => e.path === 'screen.popout'));
});

test('Schema: overrides may only change appearance and timing (no match, no mappings)', () => {
  assert.deepEqual(validateLayer({ screen: { lskLines: [0.094, 0.080] } }, 'override'), []);
  assert.deepEqual(validateLayer({ name: 'Min A310', controls: { pressMs: 250 }, layoutTweaks: { labels: { CLR: 'CLR' } } }, 'override'), []);
  for (const o of [{ match: { titleWords: ['A339'] } }, { controls: { letters: 'L:X_{key}' } }, { screen: { source: 'integration' } }, { extends: '.base/x' }]) {
    const e = validateLayer(o, 'override');
    assert.ok(e.length && /cannot be changed in an override/.test(e[0].message), JSON.stringify(o));
  }
});

// ---------- Loader ----------

function tree(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'icdu-prof-'));
  for (const [rel, content] of Object.entries(files)) {
    const f = path.join(root, rel);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, typeof content === 'string' ? content : JSON.stringify(content, null, 2));
  }
  return root;
}
const hashOf = (root, rel) => sha256(fs.readFileSync(path.join(root, rel)));
function officialManifest(root) {
  return {
    bases: { 'ini-airbus': { sha256: hashOf(root, 'off/profiles/.base/ini-airbus/profile.json') } },
    profiles: {
      'a330-ini': { sha256: hashOf(root, 'off/profiles/a330-ini/profile.json'), status: 'verified' },
      'a310-ini': { sha256: hashOf(root, 'off/profiles/a310-ini/profile.json'), status: 'experimental' },
    },
  };
}
const OFFICIAL = {
  'off/profiles/.base/ini-airbus/profile.json': BASE,
  'off/profiles/a330-ini/profile.json': A330,
  'off/profiles/a310-ini/profile.json': A310,
};

test('Loader: official profiles with a verified base load; status comes from the manifest, not the profile', () => {
  const root = tree(OFFICIAL);
  const r = loadProfiles({ officialDir: path.join(root, 'off'), userDir: path.join(root, 'user'), manifest: officialManifest(root) });
  assert.deepEqual(r.errors, []);
  const a330 = r.profiles.find((p) => p.id === 'a330-ini');
  assert.equal(a330.source, 'official');
  assert.equal(a330.status, 'verified');
  assert.equal(a330.base, 'ini-airbus');
  assert.equal(a330.profile.controls.keys.FPLN, 'L:INI_MCDU1_FPLAN');
  assert.equal(a330.profile.extends, undefined);
  assert.equal(r.profiles.find((p) => p.id === 'a310-ini').status, 'experimental');
});

test('Loader: a modified base stops every profile that extends it; a modified official profile becomes community', () => {
  const root = tree(OFFICIAL);
  const manifest = officialManifest(root);
  fs.appendFileSync(path.join(root, 'off/profiles/.base/ini-airbus/profile.json'), ' ');
  fs.appendFileSync(path.join(root, 'off/profiles/a310-ini/profile.json'), ' ');
  const r = loadProfiles({ officialDir: path.join(root, 'off'), manifest });
  assert.ok(r.errors.some((e) => /base profile changed: \.base\/ini-airbus/.test(e.message)));
  assert.ok(r.errors.some((e) => /a330-ini/.test(e.file) && /does not exist or is not verified/.test(e.message)));
  assert.equal(r.profiles.find((p) => p.id === 'a330-ini'), undefined);
  const a310 = r.profiles.find((p) => p.id === 'a310-ini');
  assert.equal(a310.source, 'community');
  assert.equal(a310.modifiedOfficial, true);
});

test('Loader: community profiles may extend official bases; official ids are reserved; duplicates are deterministic', () => {
  const root = tree({
    ...OFFICIAL,
    'user/profiles/.template/profile.json': { schema: 'icdu-profile/1' },
    'user/profiles/b-a339/profile.json': { ...A330, id: 'community-a339', name: 'A339', match: { titleWords: ['A339'] } },
    'user/profiles/A-first/profile.json': { ...A330, id: 'community-a339', name: 'A339 first', match: { titleWords: ['A339'] } },
    'user/profiles/steal/profile.json': { ...A330, name: 'Fake A330' },
  });
  const r = loadProfiles({ officialDir: path.join(root, 'off'), userDir: path.join(root, 'user'), manifest: officialManifest(root) });
  const c = r.profiles.filter((p) => p.id === 'community-a339');
  assert.equal(c.length, 1);
  assert.equal(c[0].dir, 'A-first');
  assert.equal(c[0].status, 'community');
  assert.equal(c[0].profile.controls.namespace, 'INI_MCDU1_');
  assert.ok(r.errors.some((e) => /b-a339/.test(e.file) && /duplicate id community-a339, ignored \(already loaded from A-first\)/.test(e.message)));
  assert.ok(r.errors.some((e) => /steal/.test(e.file) && /reserved for the official profile/.test(e.message)));
  assert.equal(r.profiles.find((p) => p.id === 'a330-ini').source, 'official');
  assert.ok(!r.errors.some((e) => /\.template/.test(e.file)), '.template is ignored');
});

test('Loader: a broken file is isolated, with line and column; others still load', () => {
  const root = tree({ ...OFFICIAL, 'user/profiles/broken/profile.json': '{\n  "schema": "icdu-profile/1",\n  "id" "x"\n}', 'user/profiles/empty/readme.txt': 'hej' });
  const r = loadProfiles({ officialDir: path.join(root, 'off'), userDir: path.join(root, 'user'), manifest: officialManifest(root) });
  const e = r.errors.find((x) => /broken/.test(x.file));
  assert.match(e.message, /^line 3, column \d+: invalid JSON/);
  assert.ok(r.errors.some((x) => /empty/.test(x.file) && /profile\.json is missing/.test(x.message)));
  assert.equal(r.profiles.length, 2);
});

test('Loader: size limit and junctions', (t) => {
  const root = tree({ ...OFFICIAL, 'user/profiles/huge/profile.json': JSON.stringify({ ...A310, id: 'huge', author: 'x'.repeat(70 * 1024) }) });
  const outside = tree({ 'evil/profile.json': { ...A310, id: 'evil' } });
  let junction = true;
  try { fs.symlinkSync(path.join(outside, 'evil'), path.join(root, 'user/profiles/link'), 'junction'); } catch { junction = false; }
  const r = loadProfiles({ officialDir: path.join(root, 'off'), userDir: path.join(root, 'user'), manifest: officialManifest(root) });
  assert.ok(r.errors.some((e) => /huge/.test(e.file) && /larger than 64 KiB/.test(e.message)));
  if (junction) assert.ok(r.errors.some((e) => /link/.test(e.file) && /links and junctions/.test(e.message)));
  else t.diagnostic('junction could not be created; skipped');
  assert.equal(r.profiles.find((p) => p.id === 'evil'), undefined);
});

test('Overrides: only appearance/timing, applied on top, invalid ones are ignored with an error', () => {
  const root = tree({
    ...OFFICIAL,
    'user/overrides/a310-ini.json': { screen: { lskLines: [0.095, 0.081] } },
    'user/overrides/a330-ini.json': { controls: { keys: { DIR: 'L:FUEL_PUMP' } } },
    'user/overrides/Bad Name.json': {},
  });
  const r = loadProfiles({ officialDir: path.join(root, 'off'), userDir: path.join(root, 'user'), manifest: officialManifest(root) });
  assert.deepEqual(r.overrides.get('a310-ini'), { screen: { lskLines: [0.095, 0.081] } });
  assert.ok(!r.overrides.has('a330-ini'));
  assert.ok(r.errors.some((e) => /a330-ini\.json/.test(e.file) && /cannot be changed in an override/.test(e.message)));
  assert.ok(r.errors.some((e) => /Bad Name/.test(e.file) && /file name must be/.test(e.message)));
  const a310 = r.profiles.find((p) => p.id === 'a310-ini').profile;
  const eff = applyOverride(a310, r.overrides.get('a310-ini'));
  assert.deepEqual(eff.errors, []);
  assert.deepEqual(eff.profile.screen.lskLines, [0.095, 0.081]);
  assert.equal(eff.profile.screen.popout, 'msfs-wasm-instrument');
  const bad = applyOverride(a310, { screen: { popoutSize: { w: 5000 } } });
  assert.ok(bad.errors.length && bad.profile === a310, 'an invalid override leaves the profile unchanged');
});
