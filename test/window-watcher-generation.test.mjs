// SPDX-License-Identifier: GPL-3.0-or-later
// A stopped popout watcher cannot change the window after a newer one took over (second review, point 1). Real profile
// selection and window parser with spawn replaced; no MSFS, PowerShell, FFmpeg or network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import childProcess from 'node:child_process';
import { syncBuiltinESMExports } from 'node:module';
import { fileURLToPath } from 'node:url';
import { WindowKeeper } from '../src/window.js';
import { createProfileSwitch } from '../src/profile-switch.js';
import { createProfileStore } from '../src/profiles/runtime.js';
import { VideoSource } from '../src/video.js';

const a310 = { title: 'A310', aircraftLoaded: 'SimObjects/Airplanes/a310-300/presets/inibuilds/a310 passenger/config/aircraft.CFG', stable: true };
const b747 = { title: 'B747-8', aircraftLoaded: 'SimObjects/Airplanes/asobo_b747_8i/aircraft.CFG', stable: true };

function setup(t) {
  const processes = [];
  const original = childProcess.spawn;
  childProcess.spawn = () => {
    const proc = Object.assign(new EventEmitter(), {
      stdout: new EventEmitter(), stderr: new EventEmitter(),
      kill() { this.killed = true; return true; },
      send(text) { this.stdout.emit('data', Buffer.from(text)); }
    });
    processes.push(proc);
    return proc;
  };
  syncBuiltinESMExports();
  t.after(() => { childProcess.spawn = original; syncBuiltinESMExports(); });
  const log = { info() {}, warn() {} };
  const profiles = createProfileStore({officialDir: fileURLToPath(new URL('../', import.meta.url)), log});
  const video = new VideoSource({log});
  const keeper = new WindowKeeper({log, onHandle: h => video.setWindow(h ? 'hwnd:' + h : null), onChange: w => video.setSize(w)});
  const active = createProfileSwitch({ profiles, keeper, log });
  t.after(() => keeper.stop());
  active.apply(a310);
  assert.equal(active.current.id, 'a310-ini');
  const first = processes[0];
  first.send('hwnd:101\n0,0,450,400\n');
  assert.equal(keeper.hwnd, 101);
  return {active, keeper, first, processes, video};
}

test('A310 reconnects once and A310 to 747 to A310 resets the selection', t => {
  const {active, keeper, processes, video} = setup(t);
  video.setWindow(null);
  active.lost();
  assert.equal(keeper.hwnd, null);
  active.apply({title:'A310', stable:false});
  active.apply(a310);
  assert.equal(processes.length, 2);
  assert.equal(keeper.title, 'WASMINSTRUMENT');
  active.apply(b747);
  assert.equal(active.current.id, 'b747-wt');
  assert.equal(keeper.title, null);
  assert.equal(processes.length, 3, 'the text aircraft only watches for popouts outside the screens');
  active.apply(a310);
  assert.ok(processes[2].killed);
  assert.equal(processes.length, 4);
});

test('queued stdout from a stopped watcher cannot reactivate video for a text aircraft', t => {
  const {active, keeper, first, video} = setup(t);
  active.apply(b747);
  assert.ok(first.killed);
  assert.equal(keeper.hwnd, null);
  first.send('hwnd:101\n0,0,450,400\n');
  assert.equal(keeper.hwnd, null);
  assert.equal(video.windowTitle, null);
});

test('stale hwnd and geometry cannot replace the new watcher after reconnect', t => {
  const {active, keeper, first, processes, video} = setup(t);
  video.setWindow(null);
  active.lost();
  active.apply(a310);
  processes[1].send('hwnd:202\n0,0,480,420\n');
  assert.equal(keeper.hwnd, 202);
  first.send('hwnd:101\n0,0,450,400\n');
  assert.equal(keeper.hwnd, 202);
  assert.equal(video.windowTitle, 'hwnd:202');
  assert.equal(video.size, '480x420');
});

test('a lost line can restart the watcher in the middle of a chunk', t => {
  const {keeper, first, processes} = setup(t);
  // A locked window has closed. lost() starts a new watcher and invalidates the rest of the chunk.
  keeper.mode = 'lock';
  keeper.locked = true;
  const seen = [];
  keeper.onChange = w => seen.push(w);
  first.send('lost:101\nhwnd:0\nnone\n');
  assert.equal(processes.length, 2);
  assert.equal(keeper.hwnd, null);
  assert.deepEqual(seen, []);
});
