// SPDX-License-Identifier: GPL-3.0-or-later
// MJPEG clients (src/video.js): backpressure per client, skipped frames, closing after 10 s of blocking,
// logging of opened/closed clients (an iPad that lost the image after sleep, 2026-12-21).
import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { VideoSource, BLOCKED_LIMIT_MS } from '../src/video.js';

function fakeRes(accept = () => true) {
  const r = new EventEmitter();
  r.chunks = []; r.destroyed = false;
  r.writeHead = () => {};
  r.write = (b) => { r.chunks.push(b); return accept(r.chunks.length); };
  r.destroy = () => { r.destroyed = true; r.emit('close'); };
  return r;
}

function source() {
  const logs = [];
  const v = new VideoSource({ log: { info: (m) => logs.push(m), warn: (m) => logs.push(m) } });
  v.start = () => { v.proc = {}; }; v.stop = () => { v.proc = null; };
  return { v, logs };
}
const frame = (n) => Buffer.alloc(1000, n);
const broadcast = (v, n) => { v.lastFrame = frame(n); for (const res of v.clients) v.write(res, v.lastFrame); };

test('Video clients: whole frames only, a blocked client skips frames until drain, others unaffected', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const { v, logs } = source();
  const fast = fakeRes();
  let open = true;
  const slow = fakeRes(() => open);
  v.addClient(fast, '192.168.1.10'); v.addClient(slow, '192.168.1.20');
  assert.match(logs[1], /client opened 192\.168\.1\.20 \(2 active\)/);
  open = false;
  for (let i = 0; i < 10; i++) broadcast(v, i);
  assert.equal(fast.chunks.length, 10, 'the fast client gets every frame');
  assert.equal(slow.chunks.length, 1, 'the blocked client gets no more frames after the write that blocked');
  for (const c of [...fast.chunks, ...slow.chunks]) {
    assert.match(c.subarray(0, 40).toString(), /^--msfscduframe\r\nContent-Type: image\/jpeg/);
    assert.equal(c.length, c.indexOf('\r\n\r\n') + 4 + 1000 + 2, 'one write = one complete frame');
  }
  open = true; slow.emit('drain');
  broadcast(v, 10);
  assert.equal(slow.chunks.length, 2, 'frames resume after drain');
  t.mock.timers.tick(BLOCKED_LIMIT_MS * 2);
  assert.equal(slow.destroyed, false, 'a client that drained is not closed');
  slow.emit('close'); fast.emit('close');
  assert.match(logs.at(-2), /client closed 192\.168\.1\.20 after \d+ s \(closed by the browser; 2 frames sent, 9 skipped; 1 active\)/);
  assert.match(logs.at(-1), /0 active/);
});

test('Video clients: a client blocked for 10 s is closed and removed; ffmpeg stops when nobody watches', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const { v, logs } = source();
  v.windowTitle = 'hwnd:1'; v.size = '450x400';
  const dead = fakeRes(() => false);
  v.addClient(dead, '192.168.1.30');
  assert.ok(v.proc, 'ffmpeg started for the first client');
  broadcast(v, 1);
  for (let i = 0; i < 100; i++) broadcast(v, i);
  assert.equal(dead.chunks.length, 1, 'no memory growth: nothing is queued while blocked');
  t.mock.timers.tick(BLOCKED_LIMIT_MS - 1);
  assert.equal(dead.destroyed, false);
  t.mock.timers.tick(1);
  assert.equal(dead.destroyed, true);
  assert.equal(v.clients.size, 0); assert.equal(v.state.size, 0);
  assert.match(logs.at(-1), /client closed 192\.168\.1\.30 after 10 s \(blocked for 10 s; 1 frames sent, 100 skipped; 0 active\)/);
  t.mock.timers.tick(5000);
  assert.equal(v.proc, null, 'one ffmpeg, stopped 5 s after the last client');
});

test('Video clients: at most one stream per page; a newer stream from the same page closes the older at once', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const { v, logs } = source();
  v.windowTitle = 'hwnd:1'; v.size = '450x400';
  const a1 = fakeRes(), b = fakeRes(), a2 = fakeRes();
  v.addClient(a1, '192.168.1.220 page abc#1', 'abc');
  v.addClient(b, '192.168.1.220 page xyz#1', 'xyz');   // another page on the same iPad keeps its stream
  const proc = v.proc;
  v.addClient(a2, '192.168.1.220 page abc#2', 'abc');
  assert.equal(a1.destroyed, true); assert.equal(b.destroyed, false);
  assert.deepEqual([...v.clients], [b, a2]);
  assert.ok(logs.some((m) => /client closed 192\.168\.1\.220 page abc#1 .*replaced by a newer stream from the same page; .*1 active/.test(m)));
  assert.match(logs.at(-1), /client opened 192\.168\.1\.220 page abc#2 \(2 active\)/);
  assert.equal(v.proc, proc, 'ffmpeg keeps running');
});

test('Video clients: a short hide (page unsubscribes, comes back within 5 s) does not restart ffmpeg', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const { v } = source();
  let starts = 0; const start = v.start; v.start = () => { starts++; start(); };
  v.windowTitle = 'hwnd:1'; v.size = '450x400';
  const a1 = fakeRes(); v.addClient(a1, 'ipad page abc#1', 'abc'); assert.equal(starts, 1);
  a1.emit('close');                       // hidden: the page tears down its stream
  t.mock.timers.tick(3000);
  v.addClient(fakeRes(), 'ipad page abc#2', 'abc');
  t.mock.timers.tick(10000);
  assert.equal(starts, 1); assert.ok(v.proc);
  v.clients.forEach((r) => r.emit('close'));
  t.mock.timers.tick(5000);
  assert.equal(v.proc, null, 'a longer hide stops ffmpeg after 5 s');
});

// GH3 review: no frame from a previous source, and no late frames from a stopped ffmpeg.
test('Video source: a new client after a source change A -> none -> B gets no frame from A', () => {
  const { v } = source();
  const procA = {}; v.proc = procA;
  v.frame(procA, frame(0xa));
  assert.ok(v.lastFrame && v.live);
  v.setWindow('hwnd:1'); v.setWindow(null); v.setWindow('hwnd:2');
  assert.equal(v.lastFrame, null); assert.equal(v.live, false);
  const res = fakeRes(); v.addClient(res, 'ipad', 'p1');
  assert.equal(res.chunks.length, 0, 'the new client waits for a frame from B');
  v.frame(procA, frame(0xa));   // a late frame from the stopped process A
  assert.equal(res.chunks.length, 0); assert.equal(v.lastFrame, null);
  const procB = {}; v.proc = procB;
  v.frame(procB, frame(0xb));
  assert.equal(res.chunks.length, 1); assert.equal(v.lastFrame[0], 0xb);
});

test('Video source: the window disappearing clears the cached frame; the 5 s grace keeps it, the stop clears it', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const { v } = source();
  v.setWindow('hwnd:1'); v.setSize({ w: 450, h: 400 });
  const p = {}; v.proc = p; v.frame(p, frame(1));
  v.setSize(null);
  assert.equal(v.lastFrame, null, 'window gone');
  v.setSize({ w: 450, h: 400 }); v.proc = p; v.frame(p, frame(2));
  const res = fakeRes(); v.addClient(res, 'ipad', 'p1'); res.destroy();
  t.mock.timers.tick(4000);
  assert.equal(v.lastFrame[0], 2, 'kept during the grace period');
  t.mock.timers.tick(1500);
  assert.equal(v.lastFrame, null, 'cleared when ffmpeg stops');
});
