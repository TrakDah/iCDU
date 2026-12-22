// SPDX-License-Identifier: GPL-3.0-or-later
// A late answer about the aircraft (AircraftLoaded) is not a reading: it must never change a stable identity, which could switch
// the profile and release the selected window (review of 9f7de02, point 7).
import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../src/sim.js';

const quiet = { info() {}, warn() {}, debug() {} };
const PATH = 'SimObjects\\Airplanes\\a330\\presets\\inibuilds\\a330\\config\\aircraft.CFG';

/** A Sim where each read of the identity gets the next answer: a path, '' (an empty answer) or undefined (no answer in time). */
function reader(answers) {
  const sim = new Sim(quiet, { autoConnect: false }), ids = [], due = [];
  sim.connected = true; sim.title = 'A330'; sim.schedule = (fn) => { due.push(fn); };
  sim.handle = { requestSystemState() {}, requestDataOnSimObject() {
    sim.reading.atcModel = 'A330';
    const a = answers.length > 1 ? answers.shift() : answers[0];
    if (a !== undefined) sim.reading.aircraftLoaded = a;
    due.push(() => sim.evaluateIdentity());
  } };
  sim.idState = { key: '', same: 0, polls: 0, emitted: '', stableKey: null, missed: 0, last: null };
  sim.on('identity', (i) => ids.push(i));
  const run = (max = 200) => { while (due.length && max-- > 0) due.shift()(); assert.ok(max > 0, 'does not go on forever'); };
  return { sim, ids, run };
}

test('Identity: an unanswered check after it was stable changes nothing and is asked again', () => {
  const r = reader([PATH]); r.sim.requestIdentity(); r.run();
  assert.equal(r.ids.at(-1).stable, true); const n = r.ids.length;
  const late = reader([PATH, PATH, PATH, undefined, undefined, PATH]); late.sim.requestIdentity(); late.run();
  late.sim.requestIdentity(true); late.run();
  assert.equal(late.ids.length, n, JSON.stringify(late.ids)); assert.equal(late.ids.at(-1).aircraftLoaded, PATH);
});

test('Identity: unanswered reads while the aircraft loads do not count, and never give an empty identity', () => {
  const r = reader([PATH, undefined, undefined, undefined, PATH, PATH]); r.sim.requestIdentity(); r.run();
  assert.ok(r.ids.every((i) => i.aircraftLoaded === PATH), JSON.stringify(r.ids)); assert.equal(r.ids.at(-1).stable, true);
});

test('Identity: a real change is still seen, and reads that are never answered still end', () => {
  const other = PATH.replace('a330', 'a310'), r = reader([PATH, PATH, PATH, other]);
  r.sim.requestIdentity(); r.run(); r.sim.requestIdentity(true); r.run();
  assert.equal(r.ids.at(-1).aircraftLoaded, other);
  const never = reader([undefined]); never.sim.requestIdentity(); never.run();
  assert.equal(never.ids.filter((i) => i.stable).length, 1); assert.equal(never.ids.at(-1).stable, true); assert.equal(never.ids.at(-1).aircraftLoaded, '');
  const empty = reader(['']); empty.sim.requestIdentity(); empty.run();
  assert.equal(empty.ids.at(-1).stable, true, 'an aircraft that answers with nothing is stable after three reads, as before');
});
