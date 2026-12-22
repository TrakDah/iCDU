// SPDX-License-Identifier: GPL-3.0-or-later
// The web server's outer edge (review of 9f7de02): a malformed address never stops iCDU, and other web pages cannot change
// anything in the aircraft, on the PC or in the profile choices.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { startCduServer } from '../src/cdu-server.js';

const quiet = { info() {}, warn() {}, debug() {} };

/** A server on a free port, and a raw request (fetch would normalise the address and set its own Host and Origin). */
async function serve(extra = {}) {
  const sent = [], popout = { hwnd: 1, locked: false, hide: false, calls: [], setLock(v) { this.calls.push(['lock', v]); return true; }, setHide(v) { this.calls.push(['hide', v]); return true; } };
  const profile = { id: 'x', screen: 'text', control: () => ({ input: 'A' }), pressSeq: (k) => [{ input: k, value: 1 }], queueMs: () => 0 };
  const sim = { connected: true, send: (s) => { sent.push(s); return true; }, schedule: (f) => f() };
  const cdu = startCduServer({ sim, log: quiet, profile: () => profile, popout, port: 0, ...extra });
  await new Promise((r) => (cdu.server.listening ? r() : cdu.server.once('listening', r)));
  const port = cdu.server.address().port;
  const req = (method, path, headers = {}, body) => new Promise((resolve, reject) => {
    const q = http.request({ host: '127.0.0.1', port, method, path, headers, agent: false }, (r) => { let s = ''; r.on('data', (d) => { s += d; }); r.on('end', () => resolve({ status: r.statusCode, body: s, headers: r.headers })); });
    q.on('error', reject); q.end(body);
  });
  return { cdu, port, sent, popout, req };
}

test('Server: a malformed address is answered with 400 and iCDU keeps running', async () => {
  const s = await serve();
  try {
    for (const p of ['//', '///', '//[', '//:x']) assert.equal((await s.req('GET', p)).status, 400, p);
    assert.equal((await s.req('GET', '/api/status')).status, 200, 'still running');
  } finally { s.cdu.close(); }
});
