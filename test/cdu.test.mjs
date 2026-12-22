// SPDX-License-Identifier: GPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import { cellStyle, normalizeScreen, isLocalAddress } from '../src/cdu.js';
import { profileFor, pressSeq } from './helpers/profiles.mjs';
import { JpegSplitter, ffmpegArgs } from '../src/video.js';
import { parseWindowLine, parkScript } from '../src/window.js';
import { versionString, fileVersion, packageVersion } from '../tools/version.mjs';
const b747 = profileFor('747-8i'), a320 = profileFor('A320neo V2');
const cduInput = (k) => b747.control(String(k).toUpperCase())?.input;
import { startCduServer } from '../src/cdu-server.js';
import { CDU_PAGE } from '../src/cdu-page.js';

test('CDU keys map to the 747 input events (MSFS-Deck dumps/747-8i.json)', () => {
  assert.equal(cduInput('a'), 'FMC_B747_1_KEYBOARD_A');
  assert.equal(cduInput('7'), 'FMC_B747_1_KEYBOARD_7');
  assert.equal(cduInput('L1'), 'FMC_B747_1_SOFTKEY_L_1');
  assert.equal(cduInput('R6'), 'FMC_B747_1_SOFTKEY_R_6');
  assert.equal(cduInput('EXEC'), 'FMC_B747_1_BUTTON_EXEC');
  assert.equal(cduInput('DOT'), 'FMC_B747_1_BUTTON_DOT');
  assert.equal(cduInput('INIT'), 'FMC_B747_1_BUTTON_INIT');
  assert.equal(cduInput('L7'), undefined);
  assert.equal(cduInput('RM -RF'), undefined);
  assert.deepEqual(b747.control('CLR'), { click: { h: 'CLR', holdH: 'CLR_Long' } });
});

test('CDU screen: WT renderer classes become colour, size and inverse', () => {
  assert.deepEqual(cellStyle('green d-text'), { color: 'green', small: false, inv: false });
  assert.deepEqual(cellStyle('', 'fmc-row s-text'), { color: 'white', small: true, inv: false });
  assert.deepEqual(cellStyle('magenta', 'fmc-row s-text cyan'), { color: 'magenta', small: true, inv: false });
  assert.deepEqual(cellStyle('blue inverted'), { color: 'cyan', small: false, inv: true });
  const s = normalizeScreen({ side: 1, exec: true, rows: [{ cls: 's-text', cells: [['A', 'amber'], { content: '', styles: '' }] }] });
  assert.deepEqual(s, { side: 1, exec: true, power: true, rows: [[{ t: 'A', color: 'amber', small: true, inv: false }, { t: ' ', color: 'white', small: true, inv: false }]] });
  assert.equal(normalizeScreen({}), null);
});

test('CDU server only lets the home network in', () => {
  for (const a of ['127.0.0.1', '::1', '::ffff:192.168.1.20', '10.0.0.5', '172.20.1.1', 'fe80::1']) assert.ok(isLocalAddress(a), a);
  for (const a of ['8.8.8.8', '172.32.0.1', '::ffff:81.2.3.4', '']) assert.ok(!isLocalAddress(a), a);
});

test('CDU server: key press reaches the sim, screen from the sim reaches the browser', async () => {
  const sent = [];
  const sim = { connected: true, send: (s) => sent.push(s), schedule: (fn, ms) => setTimeout(fn, ms) };
  const log = { info() {}, warn() {} };
  let id = '747-8F';
  const cdu = startCduServer({ sim, log, profile: () => profileFor(id), port: 0 });
  await new Promise((r) => (cdu.server.listening ? r() : cdu.server.once('listening', r)));
  const base = `http://127.0.0.1:${cdu.server.address().port}`;
  try {
    const page = await fetch(base + '/');
    const html = await page.text();
    assert.match(html, /<title>iCDU<\/title>/);
    assert.match(html, /apple-mobile-web-app-title" content="iCDU"/);
    const pageId = html.match(/var PAGE_ID = '([0-9a-f]{12})';/)?.[1];
    assert.ok(pageId, 'the page knows its own id');

    let r = await fetch(base + '/api/key', { method: 'POST', body: JSON.stringify({ key: 'L2' }) });
    assert.deepEqual(await r.json(), { ok: true });
    assert.deepEqual(sent[0][0], { input: 'FMC_B747_1_SOFTKEY_L_2', value: 1 });

    id = 'Cessna 172';
    r = await fetch(base + '/api/key', { method: 'POST', body: JSON.stringify({ key: 'A' }) });
    assert.equal(r.status, 409);
    assert.equal(sent.length, 1);

    const events = await fetch(base + '/events');
    const reader = events.body.getReader();
    await fetch(base + '/api/screen', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ side: 1, rows: [{ cls: '', cells: [['X', 'green']] }] }) });
    let text = '';
    while (!text.includes('event: screen')) text += new TextDecoder().decode((await reader.read()).value);
    assert.match(text, /"t":"X","color":"green"/);
    assert.ok(text.includes(`event: page\ndata: ${pageId}\n\n`), 'the same id is announced, so a current page does not reload');
    await reader.cancel();
  } finally {
    cdu.close();
  }
});

test('Page: an open page from another version reloads once, a current one never', () => {
  const src = CDU_PAGE.slice(CDU_PAGE.indexOf('function checkPage'), CDU_PAGE.indexOf('function connect()'));
  const page = (store) => {
    let reloads = 0;
    const check = new Function('PAGE_ID', 'sessionStorage', 'location', `${src}; return checkPage;`)('old', store, { reload() { reloads++; } });
    return { check, reloads: () => reloads };
  };
  const m = new Map(), store = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
  const a = page(store);
  a.check('old'); a.check(''); assert.equal(a.reloads(), 0);
  a.check('new'); assert.equal(a.reloads(), 1);
  const b = page(store);                       // still the old page after the reload: do not try again
  b.check('new'); assert.equal(b.reloads(), 0);
  b.check('newer'); assert.equal(b.reloads(), 1);
  const c = page({ getItem() { throw new Error('blocked'); } });
  c.check('new'); assert.equal(c.reloads(), 0);
});

test('Page: when iCDU comes back after a restart the video is requested again', () => {
  const from = CDU_PAGE.indexOf('function connect()'), src = CDU_PAGE.slice(from, CDU_PAGE.indexOf('connect();', from));
  const asked = [];
  let es;
  class FakeSource { constructor() { es = this; } addEventListener() {} }
  const video = { style: {} }, overlay = { style: {}, classList: { add() {} } };
  new Function('EventSource', 'setConn', 'requestReconnect', 'videoOn', 'video', 'overlay', 'setOff', `${src}; connect();`)(FakeSource, () => {}, (why) => asked.push(why), true, video, overlay, () => {});
  es.onopen(); assert.equal(asked.length, 0);              // the first connection starts nothing extra
  assert.equal(video.style.visibility, undefined);
  es.onerror(); assert.equal(video.style.visibility, 'hidden'); assert.match(overlay.textContent, /No connection/);   // no broken image icon
  es.onerror(); es.onerror(); es.onopen(); assert.equal(asked.length, 1);
  es.onopen(); assert.equal(asked.length, 1);
});

test('Aircraft title picks the profile', () => {
  assert.equal(profileFor('747-8F')?.id, 'b747-wt');
  assert.equal(profileFor('Boeing 747-8i')?.id, 'b747-wt');
  assert.equal(profileFor('A320neo V2')?.id, 'a320-ini');
  assert.equal(profileFor('Cessna 172'), undefined);
  assert.equal(profileFor(''), undefined);
});

test('A320 V2 keys are the INI_MCDU1 L-vars from HubHop, pressed then released', () => {
  const lv = (k) => a320.control(k)?.lvar;
  assert.equal(lv('A'), 'L:INI_MCDU1_A');
  assert.equal(lv('7'), 'L:INI_MCDU1_7');
  assert.equal(lv('L1'), 'L:INI_MCDU1_LSK1L');
  assert.equal(lv('R6'), 'L:INI_MCDU1_LSK6R');
  assert.equal(lv('FPLN'), 'L:INI_MCDU1_FPLAN');
  assert.equal(lv('UP'), 'L:INI_MCDU1_UARROW');
  assert.equal(lv('DOT'), 'L:INI_MCDU1_DECIMAL');
  assert.equal(lv('OVFY'), 'L:INI_MCDU1_OVERFLY');
  assert.equal(lv('EXEC'), undefined);
  assert.deepEqual(pressSeq(a320, 'clr'), [{ lvar: 'L:INI_MCDU1_CLR', value: 1 }, { wait: 200 }, { lvar: 'L:INI_MCDU1_CLR', value: 0 }]);
  assert.equal(a320.keyboard, 'airbus');
  assert.equal(a320.screen, 'video');
});

test('Video: JPEG frames are cut out of the ffmpeg stream, also across chunks', () => {
  const frames = [];
  const s = new JpegSplitter((f) => frames.push(Buffer.from(f).toString('hex')));
  s.push(Buffer.from([0x00, 0xff, 0xd8, 1, 2]));
  s.push(Buffer.from([0xff, 0xd9, 0xff, 0xd8, 3, 0xff, 0x00, 0xff, 0xd9]));
  assert.deepEqual(frames, ['ffd80102ffd9', 'ffd803ff00ffd9']);
  const args = ffmpegArgs({ windowTitle: 'WASMINSTRUMENT', fps: 6, width: 512 }).join(' ');
  assert.match(args, /gfxcapture=window_title=\^WASMINSTRUMENT\$:max_framerate=6/);
  assert.match(args, /hwdownload,format=bgra,scale=512:-2 /);
  assert.doesNotMatch(args, /crop/);                                   // no automatic cropping
  assert.match(args, / -threads 1 -f mjpeg pipe:1$/);                 // one encoder thread: no frames held back
});

test('Window keeper: parses the watcher lines and parks left of all screens', () => {
  assert.deepEqual(parseWindowLine('-1080,100,664,601\r'), { x: -1080, y: 100, w: 664, h: 601 });
  assert.equal(parseWindowLine('none'), null);
  const ps = parkScript({ title: "WASM'X" });
  assert.match(ps, /FindWindowEx\(\[IntPtr\]::Zero, \$p, 'AceApp', 'WASM''X'\)/);
  assert.match(ps, /GetSystemMetrics\(76\) - \(\$r\.R - \$r\.L\) - 200/);
  // Unlocked: follow the latest popout and touch no window. Lock: only cur; closed -> "lost" and nothing else is captured.
  assert.match(ps, /\$mode = 'latest'/);
  assert.match(ps, /\$hide = \$false/);
  assert.match(ps, /elseif \(\$new\.Count\) \{ \$cur = \$new\[-1\] \}/);
  const lock = parkScript({ title: 'W', mode: 'lock', hide: true, cur: 77 });
  assert.match(lock, /\$mode = 'lock'[\s\S]*\$hide = \$true[\s\S]*\$cur = \[int64\]77/);
  assert.match(lock, /Out "lost:\$cur"; \$cur = 0/);
  assert.match(parkScript({ title: 'W', mode: 'latest', hide: true }), /\$hide = \$false/);   // Hide only with Lock
  assert.match(parkScript({ title: 'W', mode: 'wait' }), /\$mode = 'wait'/);
  // A minimised popout is restored only when the user selected it (GH3 review).
  assert.match(ps, /if \(\$mode -eq 'lock' -and \[MsfsCduWin\]::IsIconic\(\$hw\)\)/);
});

test('Lock/Hide state: Hide locks, Reveal keeps the lock, Unlock and a closed window release it', async () => {
  const { WindowKeeper } = await import('../src/window.js');
  const k = new WindowKeeper({ log: { info() {}, warn() {} }, onChange() {} });
  const runs = [];
  k.start = () => runs.push({ mode: k.mode, hide: k.hide, cur: k.hwnd }); k.stop = () => {}; k.restoreHidden = () => runs.push('restore');
  k.watch('WASMINSTRUMENT');
  assert.deepEqual(runs.pop(), { mode: 'latest', hide: false, cur: null });
  assert.equal(k.setLock(true), false);          // no window: nothing to lock
  k.setHandle(5);
  assert.equal(k.setHide(true), true);
  assert.deepEqual(runs.pop(), { mode: 'lock', hide: true, cur: 5 });
  assert.equal(k.locked, true);
  k.setHide(false);                              // Reveal: back, but still locked
  assert.deepEqual(runs.slice(-2), ['restore', { mode: 'lock', hide: false, cur: 5 }]);
  k.setHide(true); k.setLock(false);             // Unlock: back, unlocked, follow the latest
  assert.deepEqual(runs.slice(-2), ['restore', { mode: 'latest', hide: false, cur: 5 }]);
  k.setLock(true); k.lost();                     // locked window closed: waiting state, nothing existing is captured
  assert.deepEqual(runs.pop(), { mode: 'wait', hide: false, cur: null });
  assert.equal(k.locked, false);
  k.watch('OTHER');                              // new aircraft/session: no saved HWND or Hide carries over
  assert.deepEqual(runs.pop(), { mode: 'latest', hide: false, cur: null });
});

test('Popout: video follows one window handle; restore targets that handle', async () => {
  const { ffmpegArgs } = await import('../src/video.js');
  const { restoreScript } = await import('../src/window.js');
  assert.match(ffmpegArgs({ windowTitle: 'hwnd:1514896' }).join(' '), /gfxcapture=hwnd=1514896:/);
  assert.match(ffmpegArgs({ windowTitle: 'WASMINSTRUMENT' }).join(' '), /gfxcapture=window_title=/);
  const r = restoreScript({ title: 'W', hwnd: 42 });
  assert.match(r, /\[IntPtr\]\[int64\]42/);
  assert.doesNotMatch(r, /::FindWindow\(/);
  const rr = restoreScript({ title: 'W', hwnd: 42, rect: { x: 10, y: 20, w: 300, h: 200 } });
  assert.match(rr, /\$pos = if \(\$on\) \{ @\(10, 20, 300, 200\) \} else \{ @\(\[int\]/);   // outside all screens: the middle
  // Without a handle (--restore-window): never guess between several windows with the same title (GH3 review).
  const byTitle = restoreScript({ title: 'WASMINSTRUMENT' });
  assert.match(byTitle, /FindWindowEx\(\[IntPtr\]::Zero, \$p, 'AceApp', 'WASMINSTRUMENT'\)/);
  assert.match(byTitle, /if \(\$all\.Count -gt 1\) \{ 'ambiguous'; exit \}/);
});

test('787: keyboard via FMC_AS01B_1 input events, page keys and LSK as screen clicks', () => {
  const b787 = profileFor('787-10');
  assert.equal(b787?.id, 'b787-wt');
  assert.equal(profileFor('B787 10 Orbit Livery')?.id, 'b787-wt');
  assert.equal(profileFor('Boeing 787-9 (RR) HorizonSim House')?.id, 'b787-wt');
  assert.equal(profileFor('Boeing 747-8i')?.id, 'b747-wt');
  assert.deepEqual(b787.control('A'), { input: 'FMC_AS01B_1_KEYBOARD_A' });
  assert.deepEqual(b787.control('EXEC'), { input: 'FMC_AS01B_1_BUTTON_EXEC' });
  assert.deepEqual(b787.control('R6'), { click: { lsk: 'R6' } });
  assert.deepEqual(b787.control('INIT'), { click: { page: 'INITREF' } });
  assert.deepEqual(b787.control('ALTN'), { click: { page: 'ALTN' } });
  assert.deepEqual(b787.control('CLR'), { click: { h: 'CLR', holdH: 'CLR_Long' } });
  assert.deepEqual(b787.control('ENTER'), { input: 'FMC_AS01B_1_BUTTON_ENTER' });
  assert.equal(b787.control('MENU'), undefined);
  assert.equal(b787.keyboard, 'b787');
});

test('787: screen clicks wait in a long-poll for the sim package', async () => {
  const sim = { connected: true, title: '787-10', sent: [], send(s) { this.sent.push(s); }, schedule(f) { f(); } };
  const log = { info() {}, warn() {} };
  const cdu = startCduServer({ sim, log, profile: () => profileFor(sim.title), port: 0 });
  await new Promise((r) => cdu.server.once('listening', r));
  const base = `http://127.0.0.1:${cdu.server.address().port}`;
  const key = (k) => fetch(base + '/api/key', { method: 'POST', body: JSON.stringify({ key: k }) }).then((r) => r.json());
  assert.equal((await key('L1')).error, 'no screen from sim');
  const row = { cls: 'fmc-row d-text', cells: Array.from({ length: 38 }, () => ['X', 'green']) };
  await fetch(base + '/api/screen', { method: 'POST', body: JSON.stringify({ side: 1, rows: [row] }) });
  assert.equal(cdu.screens.get(1).rows[0].length, 38);
  const poll = fetch(base + '/api/cmd?side=1').then((r) => r.json());
  await new Promise((r) => setTimeout(r, 50));
  assert.equal((await key('L1')).ok, true);
  assert.deepEqual(await poll, [{ lsk: 'L1' }]);
  assert.equal((await key('A')).ok, true);
  assert.equal(sim.sent[0][0].input, 'FMC_AS01B_1_KEYBOARD_A');
  cdu.close();
});

test('787 v4: one sync request carries the screen in and the clicks out; unchanged screens are not re-pushed', async () => {
  const sim = { connected: true, title: '787-10', sent: [], send(s) { this.sent.push(s); }, schedule(f) { f(); } };
  const cdu = startCduServer({ sim, log: { info() {}, warn() {} }, profile: () => profileFor(sim.title), port: 0 });
  await new Promise((r) => cdu.server.once('listening', r));
  const base = `http://127.0.0.1:${cdu.server.address().port}`;
  const sync = (screen) => fetch(base + '/api/sync', { method: 'POST', body: JSON.stringify({ v: 3, side: 1, screen }) }).then((r) => r.json());
  const row = { cls: 'fmc-row d-text', cells: [['A', '']] };
  assert.deepEqual(await sync({ rows: [row] }), []);
  assert.equal(cdu.screens.get(1).rows[0][0].t, 'A');
  const key = (k) => fetch(base + '/api/key', { method: 'POST', body: JSON.stringify({ key: k }) }).then((r) => r.json());
  assert.equal((await key('LEGS')).ok, true);
  assert.equal((await key('CLR')).ok, true);
  // Key just pressed: { fast } tells the script to poll more often for a while.
  assert.deepEqual(await sync(null), [{ page: 'LEGS' }, { h: 'CLR' }, { fast: 1 }]);
  assert.deepEqual(await sync(null), [{ fast: 1 }]);
  cdu.close();
});

test('787 input fields: box-s/m/e cell classes become a box flag', () => {
  assert.equal(cellStyle('magenta box-s').box, 's');
  assert.equal(cellStyle('box-m').box, 'm');
  assert.equal(cellStyle('d-text box-e', 'fmc-row d-text').box, 'e');
  assert.equal('box' in cellStyle('magenta'), false);
});

test('737 MAX: profile from livery title, every key is an FMC_EV input event', () => {
  const p = profileFor('737 Max 8 BBJ');
  assert.equal(p.id, 'b737-wt');
  assert.equal(profileFor('Boeing 747-8i').id, 'b747-wt');
  assert.deepEqual(p.control('A'), { input: 'FMC_EV_A_1' });
  assert.deepEqual(p.control('L3'), { input: 'FMC_EV_L3_1' });
  assert.deepEqual(p.control('FMCCOMM'), { input: 'FMC_EV_FMCCOM_1' });
  assert.deepEqual(p.control('N1LIMIT'), { input: 'FMC_EV_N1LIMIT_1' });
  assert.equal(p.control('NAVRAD'), undefined);
});

test('A321LR uses the A320neo V2 MCDU', () => {
  const p = profileFor('A321');
  assert.equal(p.id, 'a321-ini');
  assert.deepEqual(p.control('L1'), profileFor('A320neo V2').control('L1'));
});

test('the served page script is valid JavaScript (escapes inside the template literal)', async () => {
  const { CDU_PAGE } = await import('../src/cdu-page.js');
  const js = CDU_PAGE.split('<script>')[1].split('</script>')[0];
  assert.doesNotThrow(() => new Function(js));
});

test('A310: own L:A310_MCDU1_* keys (HubHop)', () => {
  const p = profileFor('A310');
  assert.equal(p.id, 'a310-ini');
  assert.equal(p.keyboard, 'a310');
  assert.deepEqual(p.control('A'), { lvar: 'L:A310_MCDU1_A' });
  assert.deepEqual(p.control('L3'), { lvar: 'L:A310_MCDU1_LSK3L' });
  assert.deepEqual(p.control('DIR'), { lvar: 'L:A310_MCDU1_DIR_TO' });
  assert.deepEqual(p.control('CLR'), { lvar: 'L:A310_MCDU1_CLR' });
});

test('CJ4: WT input events', () => {
  const p = profileFor('Cessna Citation CJ4');
  assert.equal(p.id, 'cj4-wt');
  assert.deepEqual(p.control('A'), { input: 'FMC_CJ4_1_KEYBOARD_A' });
  assert.deepEqual(p.control('R6'), { input: 'FMC_CJ4_1_SOFTKEY_R_6' });
  assert.deepEqual(p.control('MFDMENU'), { input: 'FMC_CJ4_1_BUTTON_DSPL_MENU' });
  assert.deepEqual(p.control('CLR'), { click: { h: 'CLR', holdH: 'CLR_LONG' } });
});

test('FBW A32NX: H events through the sim script', () => {
  const p = profileFor('FlyByWire A320neo F10 Johan Rod Ghost');
  assert.equal(p.id, 'fbw-a32nx');
  assert.deepEqual(p.control('A'), { click: { h: 'A' } });
  assert.deepEqual(p.control('L3'), { click: { h: 'L3' } });
  assert.deepEqual(p.control('RADNAV'), { click: { h: 'RAD' } });
  assert.deepEqual(p.control('CLR'), { click: { h: 'CLR', holdH: 'CLR_Held' } });
});

test('L-1011: PMS/INS H events, nothing else', () => {
  const p = profileFor('L1011-500 Cabin w/ Lounge');
  assert.equal(p.id, 'l1011-ini');
  assert.deepEqual(p.control('L2'), { click: { h: 'PAD_PMS_CPT_LSK_2' } });
  assert.deepEqual(p.control('PAD_INS_1_KEY_CLEAR'), { click: { h: 'PAD_INS_1_KEY_CLEAR' } });
  assert.deepEqual(p.control('INS_1_KEY_HOLD'), { click: { h: 'INS_1_KEY_HOLD' } });
  assert.equal(p.control('R1'), undefined);
  assert.equal(p.control('AUTOPILOT_DISCONNECT'), undefined);
  assert.equal(p.control('PAD_INS_2_KEY_1'), undefined);
  assert.deepEqual(pressSeq(p, 'INS_1_DISPLAY_8'), [{ input: 'AIRLINER_INS_1_ROTARY_MODE', value: 8 }]);
  assert.deepEqual(pressSeq(p, 'INS_1_AUTO_2'), [{ input: 'AIRLINER_INS_1_ROTARY_AUTO', value: 2 }]);
  assert.deepEqual(pressSeq(p, 'INS_1_WPT_0'), [{ input: 'AIRLINER_INS_1_ROTARY_WPT', value: 0 }]);
  assert.equal(p.control('INS_1_AUTO_3'), undefined);
});

test('L-1011: INS windows pass through the screen', () => {
  const s = normalizeScreen({ rows: [], ins: { left: '04512N', right: '0072 0', tk: '1', dots: [1, 0, 0, 0, 0, 1], lamps: { HOLD_LIGHT: 1, X: 5 } } });
  assert.deepEqual(s.ins, { left: '04512N', right: '0072 0 ', tk: '1 ', dots: [true, false, false, false, false, true],
    lamps: { HOLD_LIGHT: 1, KEY_HOLD_LIGHT: 0, INSERT_LIGHT: 0, TK_CHG_LIGHT: 0, WARN: 0, READY: 0, ON_BAT: 0, ALERT_INDEX: 0, ALIGNMENT_STATUS: 0,
      PMS_CLIMB: 0, PMS_CLIMB_1: 0, PMS_CLIMB_2: 0, PMS_CRUISE: 0, PMS_DESCENT: 0 },
    mode: null, auto: null, wpt: null });
  assert.equal(normalizeScreen({ rows: [] }).ins, undefined);
  const p = normalizeScreen({ rows: [], pms: { title: 'TAKEOFF', left: ['GMT'], right: ['2116Z'] } }).pms;
  assert.deepEqual(p, { title: 'TAKEOFF', left: ['GMT', '', '', '', '', ''], right: ['2116Z', '', '', '', '', ''] });
});

test('version: one source, commit and dirty flag', () => {
  assert.equal(versionString('0.2.0-dev', '8d57a57', false), '0.2.0-dev+8d57a57');
  assert.equal(versionString('0.2.0-dev', '8d57a57', true), '0.2.0-dev+8d57a57.dirty');
  assert.equal(versionString('0.2.0', '', false), '0.2.0+nogit');
  assert.equal(fileVersion('0.2.0-dev+8d57a57'), '0.2.0-dev-8d57a57');
  assert.equal(packageVersion('0.2.0-dev'), '0.2.0');
});

test('ffmpeg: absolute bundled path, never PATH', async () => {
  const { resolveFfmpeg } = await import('../src/video.js');
  const base = 'C:\\iCDU';
  assert.equal(resolveFfmpeg({ env: 'X:\\ff.exe', baseDir: base, exists: () => false }), 'X:\\ff.exe');
  assert.equal(resolveFfmpeg({ baseDir: base, exists: (p) => p.endsWith('vendor\\ffmpeg\\ffmpeg.exe') }), 'C:\\iCDU\\vendor\\ffmpeg\\ffmpeg.exe');
  assert.equal(resolveFfmpeg({ baseDir: base, exists: () => true }), 'C:\\iCDU\\ffmpeg\\ffmpeg.exe');
  assert.equal(resolveFfmpeg({ baseDir: base, exists: () => false }), 'C:\\iCDU\\ffmpeg\\ffmpeg.exe');
});

test('Video: one ffmpeg start per window (window first, then its size)', async () => {
  const { VideoSource } = await import('../src/video.js');
  const v = new VideoSource({ log: { info() {}, warn() {} } });
  let starts = 0; v.start = () => { starts++; v.proc = {}; }; v.stop = () => { v.proc = null; };
  v.clients.add({});
  v.setWindow('hwnd:1'); assert.equal(starts, 0);
  v.setSize({ w: 664, h: 601 }); assert.equal(starts, 1);
  v.setWindow('hwnd:2'); v.setSize({ w: 664, h: 601 }); assert.equal(starts, 2);   // same size, new window
  v.setSize(null); v.setWindow(null); assert.equal(starts, 2);
});

test('Select: sizes only the selected window to the MCDU, keeps its place, and gives the size back on Unselect', async () => {
  const { sizeScript, WindowKeeper, MCDU_SIZE } = await import('../src/window.js');
  const s = sizeScript({ hwnd: 77, ...MCDU_SIZE });
  assert.match(s, /\[IntPtr\]\[int64\]77/);
  assert.match(s, /SetWindowPos\(\$h, \[IntPtr\]::Zero, 0, 0, \$nw, \$nh, 0x16\)/);   // NOMOVE: the position is kept
  assert.match(s, /450 \* \$s/); assert.match(s, /400 \* \$s/);
  assert.doesNotMatch(s, /FindWindow/);                                              // only exactly that window
  assert.doesNotMatch(s, /\$[WH]\b/);                                              // $H would be the same variable as $h
  assert.match(sizeScript({ hwnd: 77, restore: { w: 755, h: 193 } }), /\$nw = 755; \$nh = 193/);
  const k = new WindowKeeper({ log: { info() {}, warn() {} }, onChange() {} });
  const calls = []; k.start = () => {}; k.stop = () => {}; k.restoreHidden = () => {};
  k.selectSize = () => { calls.push('size'); k.preSelect = { x: 1, y: 2, w: 755, h: 193 }; };
  const rs = k.restoreSize.bind(k); k.restoreSize = () => { calls.push(k.preSelect ? 'unsize' : 'noop'); k.preSelect = null; };
  k.title = 'W'; k.hwnd = 5;
  assert.equal(k.setLock(true), true); assert.deepEqual(calls, ['size']);
  k.setHide(true); assert.deepEqual(calls, ['size']);                               // already selected: no new size
  k.setHide(false); k.setLock(false); assert.deepEqual(calls, ['size', 'unsize']);
  k.setHide(true); assert.deepEqual(calls, ['size', 'unsize', 'size']);           // Hide selects and resizes
  void rs;
});

test('Video: dragging the window does not restart ffmpeg; a Select resize restarts it once', async () => {
  const { VideoSource } = await import('../src/video.js');
  const v = new VideoSource({ log: { info() {}, warn() {} } });
  let starts = 0; v.start = () => { starts++; v.proc = {}; }; v.stop = () => { v.proc = null; };
  v.clients.add({});
  v.setWindow('hwnd:1'); v.setSize({ w: 755, h: 193 }); assert.equal(starts, 1);
  v.setSize({ w: 900, h: 300 }); v.setSize({ w: 600, h: 400 }); assert.equal(starts, 1);   // the user drags
  v.resized(); v.setSize({ w: 450, h: 400 }); assert.equal(starts, 2);                    // Select
  v.setSize({ w: 500, h: 400 }); assert.equal(starts, 2);
});
