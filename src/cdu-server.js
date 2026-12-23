// SPDX-License-Identifier: GPL-3.0-or-later
// MSFS-CDU: a small web server (started by src/main.js). The iPad opens http://<the computer's IP>:8095/.
//   GET  /             the CDU page (src/cdu-page.js)
//   GET  /events       Server-Sent Events: which page the server has (an older one reloads), the screen and status
//   POST /api/key      { key: 'A' | 'L1' | 'EXEC' | ..., hold?: true } -> the aircraft's CDU key
//   POST /api/tap      { x, y } (0..1 of the instrument's page): a tap on the screen of an aircraft with a touch screen (A380X)
//   POST /api/screen   from the sim package (127.0.0.1 only): the CDU screen's text
//   POST /api/sync     from sim package v3 (787, 127.0.0.1 only): { side, screen|null } in, buttons to click out
//   GET  /api/cmd      older sim packages (v1-2, long-poll): buttons to click on the screen
//   GET  /video.mjpg   MJPEG from the popped-out MCDU window (aircraft with screen: 'video', src/video.js)
//   GET  /video.jpg    the latest image (troubleshooting)
//   GET  /profiles     the profiles page (src/profiles-page.js); GET /api/profiles the overview
//   POST /api/profiles/assign|unassign|experimental|reload   choices and approvals (only from the page itself)
// Only the home network is let in (src/cdu.js isLocalAddress). No dependencies: node:http.
import { createHash } from 'node:crypto';
import http from 'node:http';
import os from 'node:os';
import { normalizeScreen, isLocalAddress } from './cdu.js';
import { SIM_CALLS, fromOwnPage, fromSimulator } from './request-guard.js';
import { CDU_PAGE } from './cdu-page.js';
import { PROFILES_PAGE } from './profiles-page.js';

export const CDU_PORT = 8095;

// Changes only when the page itself changes, so a restart of the same version reloads nothing.
const PAGE_ID = createHash('sha256').update(CDU_PAGE).digest('hex').slice(0, 12);
const PAGE = CDU_PAGE.replace('__ICDU_PAGE_ID__', PAGE_ID);

/** The computer's addresses on the home network, for the log and the instructions. */
export function lanAddresses() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces?.() ?? {})) {
    for (const i of list ?? []) if (i.family === 'IPv4' && !i.internal && isLocalAddress(i.address)) out.push(i.address);
  }
  // The home network (192.168.x) first; 10.x is often VPN, 192.168.56.x VirtualBox.
  const rank = (ip) => (/^192\.168\.56\./.test(ip) ? 3 : /^192\.168\./.test(ip) ? 0 : /^10\./.test(ip) ? 2 : 1);
  return out.sort((x, y) => rank(x) - rank(y));
}

/**
 * @param {{ sim: import('./sim.js').Sim, log: any, profile: () => object|undefined, video?: import('./video.js').VideoSource, port?: number }} o
 */
export function startCduServer({ sim, log, profile, profiles = null, video, popout = null, port = CDU_PORT, hostname = undefined }) {
  const screens = new Map();      // side -> normalised screen
  const clients = new Set();      // open SSE responses
  let busyUntil = 0;              // the key queue: the next press starts no earlier than this (ms, Date.now)
  let lastScreenAt = 0;
  let lastTouchAt = 0;            // the A380X's script asked for taps and keys
  // Clicks on screen buttons (the 787's LSK/page keys) that the sim package fetches: side -> queue, side -> waiting long-poll.
  const cmds = new Map(), waiting = new Map();
  // Several MFDs can show the same CDU and ask at the same time: the first one waiting gets the commands.
  const sendCmds = (side) => {
    const set = waiting.get(side), list = cmds.get(side);
    // H events ({ h }) are only understood by script version 2 and later (?v=2); older scripts (before a restart) do not get them.
    const needV2 = list?.some((c) => c.h);
    const res = set && [...set].find((r) => !needV2 || r.msfscduV >= 2);
    if (!res || !list?.length) return;
    set.delete(res); cmds.delete(side);
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' });
    res.end(JSON.stringify(list));
  };

  // A new screen from the sim. The page only gets it if something changed: every redraw makes the text jump.
  let lastPushed = '', lastKey = null, lastKeyAt = 0;
  function acceptScreen(payload) {
    const screen = normalizeScreen(payload);
    if (!screen) return false;
    // Input fields (box) are only drawn for aircraft that show them (787); the 737 marks the cells but draws no boxes.
    if (!profile()?.boxes) for (const row of screen.rows) for (const c of row) delete c.box;
    const first = !lastScreenAt;
    lastScreenAt = Date.now();
    screens.set(screen.side, screen);
    if (first) log.info(`CDU: first screen from sim (side ${screen.side})`);
    const s = JSON.stringify(screen);
    if (screen.side === 1 && s !== lastPushed) {
      lastPushed = s; push('screen', screen);
      // Troubleshooting latency: how long after the latest key press did the change come from the sim?
      if (lastKey && Date.now() - lastKey.at < 5000) { log.info(`CDU: screen changed ${Date.now() - lastKey.at} ms after key ${lastKey.key}`); lastKey = null; }
    }
    return true;
  }

  const status = () => {
    const p = profile();
    const screenType = p?.screen ?? 'text';
    return {
      sim: !!sim.connected,
      aircraft: p?.id ?? null,
      name: p?.name ?? null,
      supported: !!p,
      keyboard: p?.keyboard ?? 'boeing',
      lskLines: p?.lskLines ?? null,
      profile: p ? { source: p.source, status: p.status, override: !!p.override } : null,
      screenType,
      screenHint: p?.screenHint ?? null,
      screen: screenType === 'video' ? !!video?.live : Date.now() - lastScreenAt < 5000,
      videoError: screenType === 'video' ? (video?.error ?? null) : null,
      touch: p?.touch ? Date.now() - lastTouchAt < 5000 : null,   // is the script that carries out taps and keys there?
      popout: screenType === 'video' && !!popout?.hwnd,   // a popped-out window is being followed: Hide/Reveal can be pressed
      hidePopout: !!popout?.hide,
      lockPopout: !!popout?.locked,
      offscreen: screenType === 'video' ? popout?.offscreen?.length ?? 0 : 0,   // popouts outside every screen: the page offers to fetch them
    };
  };
  const push = (event, data) => {
    const msg = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const res of clients) res.write(msg);
  };

  /** To the A380X's script: a tap or a KCCU key. Nothing is kept for a script that is not there. */
  function enqueueTouch(cmd) {
    if (Date.now() - lastTouchAt > 5000) return 'the MFD does not answer; restart the sim if iCDU was just installed';
    const list = cmds.get(1) ?? [];
    if (list.length >= 10) return 'busy';
    list.push(cmd); cmds.set(1, list); lastKeyAt = Date.now();
    return null;
  }
  function enqueueTap({ x, y }) {
    const ok = (v) => typeof v === 'number' && v >= 0 && v < 1;
    if (!profile()?.touch) return 'this aircraft has no touch screen';
    return ok(x) && ok(y) ? enqueueTouch({ x, y }) : 'outside the screen';
  }

  function enqueueKey(key, hold, side = 1) {
    const p = profile();
    if (!p) return 'aircraft not supported';
    lastKey = { key, at: Date.now() }; lastKeyAt = lastKey.at;
    const c = p.control(String(key ?? '').toUpperCase());
    if (c?.click && p.touch) return enqueueTouch({ h: c.click.h, side: side === 2 ? 2 : 1 });
    if (c?.click) {
      // The button only exists on the aircraft's screen: the sim package clicks it. Side 1 (captain).
      if (Date.now() - lastScreenAt > 5000) return 'no screen from sim';
      const click = hold && c.click.holdH ? { h: c.click.holdH } : { ...c.click, holdH: undefined };
      const list = cmds.get(1) ?? []; if (list.length < 10) list.push(click); cmds.set(1, list); sendCmds(1);
      return null;
    }
    const seq = p.pressSeq(key, hold);
    if (!seq) return 'unknown key';
    if (!sim.connected) return 'sim not connected';
    // One queue: presses that come close together (fast typing) go in one after another, not at the same time.
    const now = Date.now();
    const at = Math.max(now, busyUntil);
    busyUntil = at + p.queueMs(hold);
    if (busyUntil - now > 8000) { busyUntil = at; return 'busy'; }   // the queue has hung: drop the press
    if (at === now) sim.send(seq); else sim.schedule(() => sim.send(seq), at - now);
    return null;
  }

  function readBody(req, max = 256 * 1024) {
    return new Promise((resolve, reject) => {
      let size = 0; const parts = [];
      req.on('data', (c) => { size += c.length; if (size > max) { reject(new Error('too large')); req.destroy(); } else parts.push(c); });
      req.on('end', () => resolve(Buffer.concat(parts).toString('utf8')));
      req.on('error', reject);
    });
  }

  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' };
  const json = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...cors }); res.end(JSON.stringify(obj)); };

  // A refused call is logged once per sender, so that the log shows why a page or a script does not work.
  const seen = new Set();
  const refused = (path, h) => {
    const who = `${path} (Origin ${h.origin ?? '-'}, Host ${h.host ?? '-'}, Sec-Fetch-Site ${h['sec-fetch-site'] ?? '-'})`.slice(0, 300);
    if (seen.size < 50 && !seen.has(who)) { seen.add(who); log.warn(`CDU: refused ${who}`); }
  };

  const server = http.createServer(async (req, res) => {
    const from = req.socket?.remoteAddress;
    if (!isLocalAddress(from)) { res.writeHead(403); res.end(); return; }
    let url;
    // An address that cannot be parsed ("//") must never become an unhandled rejection: that ends iCDU (main.js).
    try { url = new URL(req.url ?? '/', 'http://x'); } catch { res.writeHead(400); res.end(); return; }
    try {
      // Preflights are only answered for the scripts in the simulator; iCDU's own pages never need one.
      if (req.method === 'OPTIONS') { if (SIM_CALLS.has(url.pathname)) res.writeHead(204, cors); else res.writeHead(403); res.end(); return; }
      // Every call that changes something: only from iCDU's own pages or the scripts in the simulator (src/request-guard.js).
      const simCall = SIM_CALLS.has(url.pathname);
      if ((simCall || req.method === 'POST') && !(simCall ? fromSimulator : fromOwnPage)(req.headers, hostname)) {
        refused(url.pathname, req.headers);
        res.writeHead(403, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify({ ok: false, error: 'only allowed from iCDU\'s own page' })); return;
      }
      if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end(PAGE); return;
      }
      if (req.method === 'GET' && url.pathname === '/events') {
        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
        res.write('retry: 2000\n\n');
        clients.add(res);
        res.write(`event: page\ndata: ${PAGE_ID}\n\n`);
        res.write(`event: status\ndata: ${JSON.stringify(status())}\n\n`);
        const s = screens.get(1);
        if (s) res.write(`event: screen\ndata: ${JSON.stringify(s)}\n\n`);
        req.on('close', () => clients.delete(res));
        return;
      }
      if (req.method === 'POST' && url.pathname === '/api/key') {
        const body = JSON.parse((await readBody(req, 1024)) || '{}');
        const err = enqueueKey(body.key, !!body.hold, body.side);
        json(res, err ? 409 : 200, err ? { ok: false, error: err } : { ok: true }); return;
      }
      if (req.method === 'POST' && url.pathname === '/api/tap') {
        const err = enqueueTap(JSON.parse((await readBody(req, 1024)) || '{}') ?? {});
        json(res, err ? 409 : 200, err ? { ok: false, error: err } : { ok: true }); return;
      }
      if (req.method === 'POST' && url.pathname === '/api/screen') {
        // Only the sim on the same computer may write the screen.
        if (!/^(::ffff:)?127\.|^::1$/.test(String(from))) { res.writeHead(403, cors); res.end(); return; }
        if (!acceptScreen(JSON.parse(await readBody(req)))) { json(res, 400, { ok: false }); return; }
        json(res, 200, { ok: true }); return;
      }
      if (req.method === 'POST' && url.pathname === '/api/sync') {
        // The 787 script v3: one short request every ~120 ms with the screen (or null = unchanged), and the answer is the buttons
        // to click. No open long-polls, so nothing gets stuck behind anything else (Coherent has few connections).
        if (!/^(::ffff:)?127\.|^::1$/.test(String(from))) { res.writeHead(403, cors); res.end(); return; }
        const body = JSON.parse((await readBody(req)) || '{}');
        if (body.touch) {
          // The A380X's script (msfscdu_a380.js): no text. Commands from before a pause in its calls are not carried out late.
          const list = profile()?.touch && Date.now() - lastTouchAt < 5000 ? cmds.get(1) ?? [] : [];
          cmds.delete(1); lastTouchAt = Date.now();
          json(res, 200, list); return;
        }
        const side = Number(body.side) === 2 ? 2 : 1;
        if (body.screen) acceptScreen({ ...body.screen, side });
        else if (screens.has(side)) lastScreenAt = Date.now();
        const list = cmds.get(side) ?? []; cmds.delete(side);
        // { fast: 1 }: a key was pressed just now, poll more often for a while so that the change shows quickly (script v4).
        if (Date.now() - lastKeyAt < 1500) list.push({ fast: 1 });
        json(res, 200, list); return;
      }
      if (req.method === 'GET' && url.pathname === '/api/cmd') {
        if (!/^(::ffff:)?127\.|^::1$/.test(String(from))) { res.writeHead(403, cors); res.end(); return; }
        const side = Number(url.searchParams.get('side')) === 2 ? 2 : 1;
        if (!waiting.has(side)) waiting.set(side, new Set());
        const set = waiting.get(side);
        if (set.size >= 6) { json(res, 200, []); return; }
        res.msfscduV = Number(url.searchParams.get('v')) || 1;
        set.add(res);
        // Short wait (2 s): Coherent has only a few simultaneous connections per host, and the screen POST
        // must not get stuck behind open long-polls (the screen stuttered with two scripts running, 2026-12-19).
        const t = setTimeout(() => { if (set.delete(res)) json(res, 200, []); }, 2000);
        res.on('close', () => { clearTimeout(t); set.delete(res); });
        sendCmds(side); return;
      }
      // Lock/Unlock and Hide/Reveal for the video aircraft's popout (IC-03). ?lock=1|0 or ?hide=1|0.
      // ?show=1: put the popouts that are outside every screen on the main screen.
      if (req.method === 'POST' && url.pathname === '/api/popout') {
        const q = url.searchParams;
        const ok = !!popout && (q.has('lock') ? popout.setLock(q.get('lock') === '1') : q.has('hide') ? popout.setHide(q.get('hide') === '1') : q.get('show') === '1' ? popout.showOffscreen() : false);
        json(res, 200, { ok, locked: !!popout?.locked, hide: !!popout?.hide }); return;
      }
      if (req.method === 'GET' && url.pathname === '/api/status') { json(res, 200, status()); return; }
      if (req.method === 'GET' && url.pathname === '/profiles') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end(PROFILES_PAGE); return;
      }
      if (req.method === 'GET' && url.pathname === '/api/profiles' && profiles) { json(res, 200, profiles.overview()); return; }
      if (req.method === 'POST' && url.pathname.startsWith('/api/profiles/') && profiles) {
        // Approvals change what is sent to the sim: besides the check above, another web page cannot set
        // Content-Type: application/json without a CORS preflight (which is not answered for these).
        if (!/^application\/json\b/i.test(String(req.headers?.['content-type'] ?? ''))) { res.writeHead(403); res.end(); return; }
        const body = JSON.parse((await readBody(req, 4096)) || '{}');
        const op = url.pathname.slice('/api/profiles/'.length);
        const scope = body.scope === 'livery' ? 'livery' : 'aircraft';
        const err = op === 'assign' ? profiles.assign({ profile: String(body.profile ?? ''), scope, fingerprint: String(body.fingerprint ?? '') })
          : op === 'unassign' ? profiles.unassign({ scope })
          : op === 'experimental' ? profiles.experimental(body.on === true)
          : op === 'reload' ? profiles.reload() : 'unknown';
        json(res, err ? 409 : 200, err ? { ok: false, error: err } : { ok: true, overview: profiles.overview() }); return;
      }
      if (req.method === 'GET' && url.pathname === '/video.mjpg' && video) {
        const tag = (k) => (url.searchParams.get(k) ?? '').replace(/[^a-z0-9]/gi, '').slice(0, 8);
        const ip = String(req.socket?.remoteAddress ?? '?').replace(/^::ffff:/, '');
        video.addClient(res, tag('c') ? `${ip} page ${tag('c')}#${tag('g')}` : ip, tag('c')); return;
      }
      if (req.method === 'GET' && url.pathname === '/video.jpg' && video?.lastFrame) {
        res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'no-store' }); res.end(video.lastFrame); return;
      }
      res.writeHead(404); res.end();
    } catch (e) {
      log.warn(`CDU: ${req.method} ${url.pathname}: ${e.message}`);
      if (!res.headersSent) json(res, 400, { ok: false, error: 'bad request' });
    }
  });

  server.on('error', (e) => log.warn(`CDU: server error: ${e.code ?? e.message} (port ${port})`));
  server.listen?.(port, '0.0.0.0', () => log.info(`CDU: http://${lanAddresses()[0] ?? 'localhost'}:${port}/ (${lanAddresses().join(', ') || 'no LAN address'})`));
  server.unref?.();

  // Status out to the pages every 2 s (sim connected, aircraft, is the screen coming?) + keeps SSE alive.
  let lastStatus = '';
  // (setInterval does not exist in the tests' sandbox.)
  const tick = typeof setInterval === 'function' && setInterval(() => {
    const s = JSON.stringify(status());
    if (s !== lastStatus) { lastStatus = s; push('status', status()); }
    else for (const res of clients) res.write(': ping\n\n');
  }, 2000);
  if (tick) tick.unref?.();

  return { server, enqueueKey, screens, acceptScreen, close: () => { if (tick) clearInterval(tick); server.close?.(); } };
}
