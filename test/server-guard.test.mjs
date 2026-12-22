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
  const sent = [], popout = { hwnd: 1, locked: false, hide: false, calls: [], setLock(v) { this.calls.push(['lock', v]); return true; }, setHide(v) { this.calls.push(['hide', v]); return true; }, showOffscreen: () => true };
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

// ---- Other web pages (point 5) ----
const JSON_TYPE = { 'Content-Type': 'application/json' };
const PAGE_CALLS = [['/api/key', '{"key":"A"}'], ['/api/popout?lock=1', ''], ['/api/popout?hide=1', ''], ['/api/popout?show=1', ''], ['/api/profiles/assign', '{}'],
  ['/api/profiles/unassign', '{}'], ['/api/profiles/experimental', '{"on":true}'], ['/api/profiles/reload', '{}']];
const SIM_CALLS = [['POST', '/api/screen', '{"side":1,"rows":[]}'], ['POST', '/api/sync', '{"v":4,"side":1,"screen":null}'], ['GET', '/api/cmd?side=1&v=2', undefined]];
const profilesApi = () => { const calls = []; const f = (n) => (...a) => { calls.push(n); void a; return null; };
  return { calls, overview: () => ({}), assign: f('assign'), unassign: f('unassign'), experimental: f('experimental'), reload: f('reload') }; };

test('Guard: another web page cannot make any call that changes something', async () => {
  const profiles = profilesApi(), s = await serve({ profiles }), own = `127.0.0.1:${s.port}`;
  try {
    const foreign = [{ Origin: 'http://evil.example' }, { Origin: 'https://evil.example' }, { Origin: 'null' }, { Origin: `http://127.0.0.1:${s.port + 1}` },
      { 'Sec-Fetch-Site': 'cross-site' }, { 'Sec-Fetch-Site': 'same-site' },
      { Host: `evil.example:${s.port}`, Origin: `http://evil.example:${s.port}` }, { Host: `evil.example:${s.port}` }];   // DNS rebinding
    for (const h of foreign) for (const type of ['text/plain', 'application/json']) for (const [p, body] of PAGE_CALLS) {
      assert.equal((await s.req('POST', p, { Host: own, 'Content-Type': type, ...h }, body)).status, 403, `${p} ${JSON.stringify(h)}`);
    }
    for (const [p] of PAGE_CALLS) assert.equal((await s.req('OPTIONS', p, { Origin: 'http://evil.example' })).status, 403, `preflight ${p}`);
    for (const h of [{ Origin: 'http://evil.example' }, { Origin: 'https://evil.example' }, { Origin: `http://${own}` }, { Origin: 'null', 'Sec-Fetch-Site': 'cross-site' },
      { 'Sec-Fetch-Site': 'cross-site' }, { Host: `evil.example:${s.port}` }]) {
      for (const [m, p, body] of SIM_CALLS) assert.equal((await s.req(m, p, { Host: own, ...h }, body)).status, 403, `${p} ${JSON.stringify(h)}`);
    }
    assert.deepEqual([s.sent, s.popout.calls, profiles.calls, s.cdu.screens.size], [[], [], [], 0], 'nothing was carried out');
  } finally { s.cdu.close(); }
});

test('Guard: iCDU\'s own page works from Safari and the home-screen app, by address or computer name', async () => {
  const profiles = profilesApi(), s = await serve({ profiles, hostname: 'SimPC' });
  try {
    for (const host of ['192.168.1.20', '10.0.0.5', '127.0.0.1', 'localhost', '[fd00::1]', 'simpc', 'SimPC.local', 'simpc.fritz.box', 'SIMPC.lan.'].map((h) => `${h}:${s.port}`)) {
      // Safari sends Origin on every POST, older versions without Sec-Fetch-Site; a tool on the network may send neither.
      for (const h of [{ Origin: `http://${host.toLowerCase()}` }, { Origin: `http://${host.toLowerCase()}`, 'Sec-Fetch-Site': 'same-origin' }, {}]) {
        for (const [p, body] of PAGE_CALLS) assert.equal((await s.req('POST', p, { Host: host, ...JSON_TYPE, ...h }, body)).status, 200, `${p} ${host} ${JSON.stringify(h)}`);
      }
    }
    assert.equal((await s.req('POST', '/api/key', { Origin: 'http://evil.example' }, '{"key":"A"}')).body.includes('"ok":false'), true, 'the page can show why');
  } finally { s.cdu.close(); }
});

test('Guard: the scripts in the simulator work as before (coui origin, "null" or none)', async () => {
  const s = await serve();
  try {
    for (const h of [{ Origin: 'coui://html_ui' }, { Origin: 'coui://html_ui', 'Sec-Fetch-Site': 'cross-site' }, { Origin: 'null' }, {}]) {
      for (const p of ['/api/screen', '/api/sync']) {
        const r = await s.req('POST', p, { Host: '127.0.0.1:8095', 'Content-Type': 'text/plain', ...h }, SIM_CALLS.find((c) => c[1] === p)[2]);
        assert.equal(r.status, 200, `${p} ${JSON.stringify(h)}`); assert.equal(r.headers['access-control-allow-origin'], '*');
      }
      assert.equal((await s.req('OPTIONS', '/api/sync', h)).status, 204);
    }
  } finally { s.cdu.close(); }
});
