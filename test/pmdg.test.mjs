// SPDX-License-Identifier: GPL-3.0-or-later
// PMDG 737 and 777 (src/pmdg.js) against pretend data. The aircraft themselves have not been tried.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ClientDataPeriod } from 'node-simconnect';
import { PMDG, PmdgScreen, decodeScreen, SCREEN_BYTES } from '../src/pmdg.js';
import { Sim } from '../src/sim.js';
import { normalizeScreen } from '../src/cdu.js';
import { LAYOUTS } from '../src/profiles/registry.js';
import { validateLayer } from '../src/profiles/schema.js';
import { profileFor, pressSeq } from './helpers/profiles.mjs';
import { FakeHandle, screenBytes } from './helpers/fake-pmdg.mjs';

const P = (s) => `SimObjects\\Airplanes\\${s}\\aircraft.CFG`;
const log = () => ({ lines: [], info() {}, debug() {}, warn(m) { this.lines.push(m); } });
const ng = () => profileFor('737-800 PAX SSW TC', { aircraftLoaded: P('PMDG 737-800\\presets\\pmdg\\PMDG 737-800 PAX\\config') });
const b777 = () => profileFor('PMDG 777-300ER GE PMDG House', { aircraftLoaded: P('PMDG 777-300ER') });
const text = (row) => row.map((c) => c.t).join('');

test('PMDG: the SimObject folder decides, also when the title says nothing about PMDG; other 737s and 777s are left alone', () => {
  assert.equal(ng()?.id, 'pmdg-737');
  assert.equal(b777()?.id, 'pmdg-777');
  assert.equal(profileFor('777F', { aircraftLoaded: P('PMDG 777F') })?.id, 'pmdg-777');
  assert.equal(profileFor('PMDG 737-700')?.id, 'pmdg-737', 'title only: before the 737 MAX profile');
  assert.equal(profileFor('737 Max 8 Passengers', { aircraftLoaded: P('asobo_b737max\\presets\\asobo\\b737max8_passengers\\config') })?.id, 'b737-wt');
  assert.equal(profileFor('737-800', { aircraftLoaded: P('OTHER 737-800') }), undefined);
  assert.equal(ng().status, 'experimental');
  assert.equal(b777().status, 'experimental');
});

test('Profiles: a simObject may end with *, but not be so short that it matches almost everything', () => {
  const errors = (s) => validateLayer({ match: { simObject: [s] } }, 'profile').length;
  assert.equal(errors('PMDG 737*'), 0);
  for (const s of ['*', 'PM*', 'PMDG*737', 'PMDG 737**']) assert.ok(errors(s), s);
  assert.ok(validateLayer({ match: { titleWords: ['PMDG 737*'] } }, 'profile').length);
});

test('PMDG: every key on the panel has an event, and no two keys share one', () => {
  for (const p of [ng(), b777()]) {
    const keys = [...LAYOUTS[p.profile.layout].keys].sort();
    assert.deepEqual(keys, Object.keys(PMDG[p.id].keys).sort(), p.id);
    assert.equal(new Set(keys.map((k) => p.control(k).pmdg)).size, keys.length, p.id);
    assert.equal(p.control('VOR'), undefined);
  }
  // Numbers published by others: node-simconnect's 737 sample (A, B), AVSIM (L1), the 777 Air Manager panel (L1, A, CLR).
  const k7 = PMDG['pmdg-737'].keys, k77 = PMDG['pmdg-777'].keys;
  assert.deepEqual([k7.L1, k7.A, k7.B], [534, 573, 574]);
  assert.deepEqual([k77.L1, k77.EXEC, k77.A, k77.CLR], [328, 349, 366, 395]);
});

test('PMDG: a key goes to the aircraft as ROTOR_BRAKE, press then release', () => {
  const handle = new FakeHandle(), sim = new Sim(log(), { autoConnect: false });
  Object.assign(sim, { handle, connected: true, title: 'PMDG 777' });
  const seq = pressSeq(b777(), 'L1');
  assert.deepEqual(seq, [{ pmdg: 328, value: 1 }, { wait: 80 }, { pmdg: 328, value: 0 }]);
  for (const c of seq) if (!c.wait) sim.send(c);
  assert.deepEqual(handle.names('mapClientEventToSimEvent'), [['mapClientEventToSimEvent', 900, 'ROTOR_BRAKE']]);
  assert.deepEqual(handle.names('transmitClientEvent').map((c) => c[3]), [32801, 32804]);
  assert.equal(pressSeq(b777(), 'CLR', true)[1].wait, 1200);
  sim.title = '';
  assert.equal(sim.send(seq[0]), false, 'nothing is sent without an aircraft');
});

test('PMDG: the screen is read column by column with colours, small text, reverse and special characters', () => {
  const bytes = screenBytes(['  ACT RTE           1/2 ', [['origin', 1], [' ', 0], ['KSEA', 3, 1], ['X', 4, 2], ['u', 5, 4]],
    '\xa1\xa2\xa3\xa4\xea\xb0', undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, '<INDEX            ROUTE>']);
  const s = normalizeScreen(decodeScreen(bytes, true));
  assert.equal(s.rows.length, 14);
  assert.ok(s.rows.every((r) => r.length === 24));
  assert.equal(text(s.rows[0]), '  ACT RTE           1/2 ');
  assert.equal(text(s.rows[13]), '<INDEX            ROUTE>');
  assert.equal(text(s.rows[2]).trimEnd(), '←→↑↓☐°');
  assert.deepEqual(s.rows[1][0], { t: 'O', color: 'cyan', small: true, inv: false });
  assert.deepEqual(s.rows[1][7], { t: 'K', color: 'magenta', small: true, inv: false });
  assert.deepEqual(s.rows[1][11], { t: 'X', color: 'amber', small: false, inv: true });
  assert.equal(s.rows[1][12].color, 'grey');
  assert.equal(s.exec, true);
  assert.equal(s.power, true);
  assert.equal(decodeScreen(screenBytes([], { power: false })).power, false);
  assert.equal(decodeScreen(Buffer.alloc(SCREEN_BYTES - 1)), null);
  assert.equal(text(normalizeScreen(decodeScreen(Buffer.alloc(SCREEN_BYTES))).rows[0]), ' '.repeat(24), 'an area that was never filled is blank');
});

test('PMDG: subscribes for the chosen aircraft, follows a switch and a new connection, and stops', () => {
  const sim = { handle: new FakeHandle() }, got = [];
  const s = new PmdgScreen({ sim, log: log(), onScreen: (x) => got.push(x) });
  s.use('wt-fmc');
  assert.equal(sim.handle.calls.length, 0);
  s.use('pmdg-737'); s.use('pmdg-737');
  const h = sim.handle;
  assert.deepEqual(h.names('mapClientDataNameToID').map((c) => c[1]), ['PMDG_NG3_CDU_0', 'PMDG_NG3_Data']);
  assert.deepEqual(h.names('addToClientDataDefinition').map((c) => c.slice(2)), [[0, 1009], [543, 1]]);
  assert.equal(h.names('requestClientData').length, 3);
  h.sendClientData(902, [1]);
  assert.equal(got.length, 0, 'the lamp alone is not a screen');
  h.sendClientData(900, screenBytes(['HELLO']));
  assert.equal(got.at(-1).exec, true);
  h.sendClientData(902, [0]);
  assert.equal(got.at(-1).exec, false);
  h.sendClientData(901, screenBytes(['HELLO']));
  assert.equal(got.length, 3);
  s.use('pmdg-777');
  assert.equal(h.names('requestClientData').filter((c) => c[4] === ClientDataPeriod.NEVER).length, 3);
  h.sendClientData(900, screenBytes(['OLD']));
  assert.equal(got.length, 3, 'late data from the previous aircraft is dropped');
  h.sendClientData(910, screenBytes(['777']));
  assert.equal(got.length, 4);
  assert.equal(got.at(-1).exec, false, 'the lamp does not follow along to the next aircraft');
  sim.handle = null; s.use(null);
  sim.handle = new FakeHandle(); s.use('pmdg-777');
  assert.equal(sim.handle.names('mapClientDataNameToID').length, 2);
  s.use(null);
  assert.equal(s.timer, null);
});

test('PMDG: asks again while no screen comes, and the log says which setting to check', (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'] });
  const sim = { handle: new FakeHandle() }, l = log();
  const s = new PmdgScreen({ sim, log: l, onScreen() {} });
  s.use('pmdg-777');
  t.mock.timers.tick(20000);
  assert.equal(sim.handle.names('requestClientData').length, 15);
  assert.equal(l.lines.length, 1);
  assert.match(l.lines[0], /EnableCDUBroadcast/);
  sim.handle.sendClientData(911, screenBytes(['X']));
  t.mock.timers.tick(4000);
  assert.equal(sim.handle.names('requestClientData').length, 15);
  s.use(null);
});
