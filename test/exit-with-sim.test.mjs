// SPDX-License-Identifier: GPL-3.0-or-later
// --exit-with-sim (review of 9f7de02): one 10-minute limit, counted from the latest interruption and cancelled on reconnection.
// Before, every interruption left its own timer behind, which could end iCDU during a later, brief interruption.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { EventEmitter } from 'node:events';
import { exitWithSim } from '../src/exit-with-sim.js';

const MIN = 60_000;
/** A clock moved by hand. */
function clock() {
  let now = 0, id = 0; const due = new Map();
  return {
    setTimeout: (fn, ms) => { due.set(++id, { at: now + ms, fn }); return id; },
    clearTimeout: (t) => due.delete(t),
    advance(ms) { const end = now + ms; for (;;) { const n = [...due].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0]; if (!n) break; due.delete(n[0]); now = n[1].at; n[1].fn(); } now = end; },
    get pending() { return due.size; },
  };
}
function setup() {
  const sim = Object.assign(new EventEmitter(), { connected: false }), c = clock(), quits = [];
  exitWithSim({ sim, log: { info() {} }, quit: (code) => quits.push(code), timers: c });
  return { c, quits, sim, up() { sim.connected = true; sim.emit('connected'); }, down(reason = 'close') { sim.connected = false; sim.emit('lost', reason); } };
}

test('Exit with sim: a later brief interruption gets its own full 10 minutes', () => {
  const s = setup();
  s.up(); s.c.advance(60 * MIN);
  s.down(); s.c.advance(1 * MIN); s.up();
  s.c.advance(8.9 * MIN); s.down();
  s.c.advance(1 * MIN); assert.deepEqual(s.quits, [], 'the first interruption\'s limit no longer applies');
  s.up(); s.c.advance(60 * MIN); assert.deepEqual(s.quits, []); assert.equal(s.c.pending, 0, 'no timer left while connected');
});

test('Exit with sim: the start limit is cancelled once the sim has connected', () => {
  const s = setup();
  s.c.advance(1 * MIN); s.up(); s.c.advance(8.5 * MIN); s.down(); s.c.advance(1 * MIN);
  assert.deepEqual(s.quits, []);
});

test('Exit with sim: still exits when the sim closes, never comes, or stays away for 10 minutes', () => {
  const a = setup(); a.up(); a.down('quit'); assert.deepEqual(a.quits, [0]);
  const b = setup(); b.c.advance(10 * MIN); assert.deepEqual(b.quits, [0]);
  const d = setup(); d.up(); d.down(); d.c.advance(9.9 * MIN); assert.deepEqual(d.quits, []); d.c.advance(0.2 * MIN); assert.deepEqual(d.quits, [0]);
});

test('Exit with sim: SimConnect reports the connection, and main uses the module', () => {
  assert.match(fs.readFileSync(new URL('../src/sim.js', import.meta.url), 'utf8'), /this\.connected = true;\s+this\.log\.info\('Connected to MSFS'\);\s+this\.emit\('connected'\);/);
  assert.match(fs.readFileSync(new URL('../src/main.js', import.meta.url), 'utf8'), /exitWithSim\(\{ sim, log, quit \}\)/);
});
