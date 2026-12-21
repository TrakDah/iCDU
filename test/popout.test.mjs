// SPDX-License-Identifier: GPL-3.0-or-later
// Sprint 01B M4: the popout type (class, owner, simulator process) and values the page reads from the profile.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parkScript } from '../src/window.js';
import { POPOUTS } from '../src/profiles/registry.js';
import { profileFor } from './helpers/profiles.mjs';

test('Popout type: only owned windows in the simulator process are captured', () => {
  const t = POPOUTS['msfs-wasm-instrument'];
  const s = parkScript({ title: t.title, className: t.className, owned: t.owned, processes: t.processes });
  assert.match(s, /\$owned = \$true/);
  assert.match(s, /\$allowed = @\('FlightSimulator2024', 'FlightSimulator'\)/);
  assert.match(s, /GetWindow\(\$cand, 4\)/, 'GW_OWNER');
  assert.match(s, /FindWindowEx\(\[IntPtr\]::Zero, \$p, 'AceApp', 'WASMINSTRUMENT'\); if \(\$p -ne \[IntPtr\]::Zero -and \(Test-Popout \$p\)\)/);
  assert.doesNotMatch(s, /\$pid\s*=|\[ref\]\$pid/i, '$pid is reserved in PowerShell');
});

test('Popout type: the runtime profile carries it, and a text aircraft has none', () => {
  const a310 = profileFor('A310');
  assert.equal(a310.window, 'WASMINSTRUMENT');
  assert.deepEqual(a310.popout, POPOUTS['msfs-wasm-instrument']);
  assert.equal(profileFor('747-8i').popout, null);
});

test('Page values come from the profile: keyboard, LSK alignment, popout size', () => {
  assert.deepEqual(profileFor('A310').lskLines, [0.094, 0.080]);
  assert.deepEqual(profileFor('A330-300 (GE)').lskLines, [0.060, 0.055]);
  assert.deepEqual(profileFor('A330-300 (GE)').popoutSize, { w: 450, h: 400 });
  assert.equal(profileFor('A310').keyboard, 'a310');
  assert.equal(profileFor('Boeing 787-9 (RR) HorizonSim House').boxes, true);
  assert.equal(profileFor('737 Max 8 BBJ').boxes, false);
});
