// SPDX-License-Identifier: GPL-3.0-or-later
// Sprint 01B M2/M3: the key engine, the hybrid model and the fingerprint, and equivalence between profiles/ and
// the profiles before the migration (test/reference/aircraft-m0.js, tag ref-01b-m0).
import test from 'node:test';
import assert from 'node:assert/strict';
import { PROFILES, pressSeq as oldPressSeq } from './reference/aircraft-m0.js';
import { store } from './helpers/profiles.mjs';
import { LAYOUTS } from '../src/profiles/registry.js';
import { validateFull } from '../src/profiles/schema.js';
import { mergeLayers } from '../src/profiles/merge.js';
import { pressSeq, evaluateCommands, fingerprint, commandsOf } from '../src/profiles/commands.js';

// The profiles from the repo's profiles/ (after inheritance), as the app loads them.
const NEW = Object.fromEntries(store.entries.map((e) => [e.id, e.profile]));

const OLD = Object.fromEntries(PROFILES.map((p) => [p.id, p]));
const EXTRA = ['', 'XYZ', 'NAVRAD', 'ATC', 'MENU', 'ALTN', 'ENTER', 'DEL', 'N1LIMIT', 'OVFY', 'L7', 'R0', 'INS_1_DISPLAY_3', 'INS_1_DISPLAY_9',
  'INS_1_AUTO_2', 'INS_1_AUTO_3', 'INS_1_WPT_0', 'PAD_INS_1_KEY_1', 'INS_1_KEY_HOLD', 'PAD_PMS_CPT_CLR', 'L1', 'R1', 'clr', 'a'];

// Aircraft added after the reference (M0); each has a test file of its own.
const ADDED_SINCE_M0 = ['fbw-a380x', 'pmdg-737', 'pmdg-777'];

test('Every current aircraft is a valid, verified official profile', () => {
  assert.deepEqual(store.errors, []);
  assert.deepEqual(Object.keys(NEW).sort(), [...Object.keys(OLD), ...ADDED_SINCE_M0].sort());
  for (const e of store.entries) assert.equal(e.source, 'official', e.id);
  for (const [id, p] of Object.entries(NEW)) assert.deepEqual(validateFull(p), [], id);
});

// Deliberate changes after the reference (M0): the 787's CLR has gained a long press (CLR_Long), 2026-12-21.
const CHANGED_SINCE_M0 = { 'b787-wt': ['CLR'] };

test('Equivalence: the new engine sends exactly what aircraft.js sends, for every key (short and long press)', () => {
  for (const [id, p] of Object.entries(NEW)) {
    if (ADDED_SINCE_M0.includes(id)) continue;
    const keys = [...LAYOUTS[p.layout].keys, ...EXTRA];
    // Keys outside the layout cannot be sent by the page (except the TriStar panel's own); there only the layout's are compared.
    const compare = id === 'l1011-ini' ? keys : [...LAYOUTS[p.layout].keys];
    for (const k of compare) for (const hold of [false, true]) {
      if (CHANGED_SINCE_M0[id]?.includes(k)) continue;
      assert.deepEqual(pressSeq(p, k, hold), oldPressSeq(OLD[id], k, hold), `${id} ${k}${hold ? ' (hold)' : ''}`);
    }
  }
});

test('Hybrid model: all current profiles are known, not experimental, without violations', () => {
  for (const [id, p] of Object.entries(NEW)) {
    const e = evaluateCommands(p);
    assert.deepEqual(e.violations, [], id);
    assert.deepEqual(e.outsideAllow, [], id);
    assert.equal(e.experimental, false, id);
    if (p.controls.namespace) assert.equal(e.known, true, id);
  }
});

test('Hybrid model: unknown namespace or a command outside the allow-list makes a profile experimental', () => {
  const unknown = { ...NEW['a310-ini'], id: 'x', controls: { ...NEW['a310-ini'].controls, namespace: 'A339_MCDU1_',
    letters: 'L:A339_MCDU1_{key}', lsk: 'L:A339_MCDU1_LSK{n}{side}', keys: { CLR: 'L:A339_MCDU1_CLR', DIR: 'L:A339_MCDU1_FUEL_PUMP' } } };
  const e = evaluateCommands(unknown);
  assert.equal(e.known, false);
  assert.equal(e.experimental, true);
  assert.deepEqual(e.violations, []);
  assert.ok(e.warnings.some((w) => /DIR: .*FUEL/.test(w)), JSON.stringify(e.warnings));
  const extra = { ...NEW['a310-ini'], controls: { ...NEW['a310-ini'].controls, keys: { ...NEW['a310-ini'].controls.keys, MODE: 'L:A310_MCDU1_SOMETHING' } } };
  const x = evaluateCommands(extra);
  assert.equal(x.known, true);
  assert.equal(x.experimental, true);
  assert.deepEqual(x.outsideAllow, ['MODE: L:A310_MCDU1_SOMETHING']);
  // A CDU token gives no rights: an unknown namespace with MCDU in the name is still experimental.
  assert.equal(evaluateCommands({ ...unknown, controls: { ...unknown.controls, keys: {} } }).experimental, true);
});

test('Hybrid model: absolute blocks cannot be approved away', () => {
  const p = (ns, keys) => ({ ...NEW['a310-ini'], controls: { transport: 'lvar', namespace: ns, letters: `L:${ns}{key}`, lsk: `L:${ns}LSK{n}{side}`, keys } });
  assert.ok(evaluateCommands(p('FUEL_PUMP_', {})).violations.some((v) => /is blocked/.test(v)));
  assert.ok(evaluateCommands(p('XMLVAR_', {})).violations.length > 0);
  const outside = evaluateCommands(p('A339_MCDU1_', { CLR: 'L:PARKING_BRAKE_SET' }));
  assert.ok(outside.violations.some((v) => /CLR: .*does not start with the namespace/.test(v)));
  assert.ok(outside.violations.some((v) => /CLR: .*is blocked/.test(v)));
});

test('Fingerprint: functional changes (also in the inherited base) change it; cosmetic ones do not', () => {
  const p = NEW['a330-ini'];
  const f = fingerprint(p);
  assert.match(f, /^sha256:[0-9a-f]{64}$/);
  assert.equal(fingerprint({ ...p, name: 'Annat namn', version: '2.0.0', match: { titleWords: ['A339'] },
    screen: { ...p.screen, lskLines: [0.1, 0.1], popoutSize: { w: 500, h: 500 } },
    controls: { ...p.controls, pressMs: 300, holdMs: 1500 }, layoutTweaks: { labels: { CLR: 'C' }, hide: ['OVFY'] } }), f);
  assert.notEqual(fingerprint({ ...p, controls: { ...p.controls, keys: { ...p.controls.keys, CLR: 'L:INI_MCDU1_DEL' } } }), f);
  assert.notEqual(fingerprint({ ...p, screen: { source: 'integration', integration: 'fbw-mcdu' } }), f);
  // Inheritance: the same child profile but a changed base profile gives a new fingerprint.
  const child = { match: { titleWords: ['A339'] } };
  const base = { ...p };
  const a = mergeLayers([{ name: 'b', value: base }, { name: 'c', value: child }]).value;
  const changedBase = { ...base, controls: { ...base.controls, letters: 'L:INI_MCDU2_{key}' } };
  const b = mergeLayers([{ name: 'b', value: changedBase }, { name: 'c', value: child }]).value;
  assert.notEqual(fingerprint(a), fingerprint(b));
  assert.equal(Object.keys(commandsOf(a)).length, 22 + 36 + 12);
});
