// SPDX-License-Identifier: GPL-3.0-or-later
// The popout watch after a temporary SimConnect interruption (GH3 review, point 2): the same aircraft coming back must
// start the watch again exactly once, with no old window handle. A real WindowKeeper with the PowerShell start replaced.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createProfileSwitch } from '../src/profile-switch.js';
import { WindowKeeper } from '../src/window.js';

const log = { info() {}, warn() {}, debug() {} };
const a310 = { id: 'a310-ini', fingerprint: 'sha256:a', source: 'official', rank: 'title', screen: 'video', window: 'WASMINSTRUMENT', popoutSize: { w: 450, h: 400 } };
const b747 = { id: 'b747-wt', fingerprint: 'sha256:b', source: 'official', rank: 'title', screen: 'text' };
const titleOnly = { title: 'iniBuilds A310', stable: false };
const stable = { title: 'iniBuilds A310', simObject: 'a310-300', stable: true };

function setup() {
  const starts = [], handles = [];
  class TestKeeper extends WindowKeeper {
    start() { starts.push(this.title ?? 'offscreen only'); this.proc = { kill() {} }; }
    restoreHidden() {} restoreSize() {}
  }
  const keeper = new TestKeeper({ log, onChange() {}, onHandle: (h) => handles.push(h) });
  const byTitle = (id) => (!id ? undefined : /747/.test(id.title) ? b747 : a310);
  const active = createProfileSwitch({ profiles: { select: byTitle }, keeper, log });
  return { keeper, active, starts, handles };
}

for (const reason of ['close', 'error']) {
  test(`profile switch: the same A310 after SimConnect ${reason} starts the watch again exactly once`, () => {
    const { keeper, active, starts } = setup();
    active.apply(titleOnly); active.apply(stable);
    assert.deepEqual(starts, ['WASMINSTRUMENT']);
    keeper.setHandle(1234);   // the watcher had found the popout
    active.lost();            // main.js on sim 'lost' (reason ${reason})
    assert.equal(keeper.title, null);
    assert.equal(keeper.hwnd, null, 'no window handle survives the interruption');
    assert.equal(active.current, undefined);
    active.apply(titleOnly); active.apply(stable);
    assert.deepEqual(starts, ['WASMINSTRUMENT', 'WASMINSTRUMENT']);
    assert.equal(keeper.title, 'WASMINSTRUMENT');
    assert.equal(active.current.id, 'a310-ini');
  });
}

test('profile switch: a text aircraft, or one without a profile, only reports popouts outside the screens', () => {
  const { keeper, active, starts } = setup();
  active.apply(stable); active.lost();
  active.apply({ title: 'B747-8i', stable: true });
  assert.equal(keeper.title, null);
  assert.deepEqual(starts, ['WASMINSTRUMENT', 'offscreen only']);
  assert.equal(active.current.id, 'b747-wt');
  active.apply({ title: 'B747-8i', stable: true });
  assert.equal(starts.length, 2, 'not started again for the same aircraft');
  active.apply(stable);
  assert.deepEqual(starts.slice(2), ['WASMINSTRUMENT']);
  active.apply(null);
  assert.equal(active.current, undefined);
  assert.deepEqual(starts.slice(3), ['offscreen only']);
  active.lost();
  assert.equal(keeper.proc, null, 'nothing is watched without the simulator');
});

test('profile switch: quit stops the watch; reloading the same profile does not restart it', () => {
  const { keeper, active, starts } = setup();
  active.apply(stable);
  active.apply(active.identity); active.apply(active.identity);   // profile reload / assignment with no change
  assert.deepEqual(starts, ['WASMINSTRUMENT']);
  active.lost();   // quit
  assert.equal(keeper.title, null);
  assert.equal(keeper.proc, null);
});
