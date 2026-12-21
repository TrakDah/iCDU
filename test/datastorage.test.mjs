// SPDX-License-Identifier: GPL-3.0-or-later
// iCDU's own /JS/dataStorage.js is compared with the sim's original (Asobo), which is not in the repo: the test uses a
// local copy (ICDU_ORIG_DATASTORAGE, otherwise the reference package in dist/ref) and is skipped if it is missing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const OWN = fs.readFileSync(new URL('../sim-package/z-msfsdeck-cdu/html_ui/JS/dataStorage.js', import.meta.url), 'utf8');
const origPath = process.env.ICDU_ORIG_DATASTORAGE
  || new URL('../dist/ref/v1-2-g8d57a57/z-msfsdeck-cdu/html_ui/JS/dataStorage.js', import.meta.url);
const ORIG = fs.existsSync(origPath) ? fs.readFileSync(origPath, 'utf8').split('// --- MSFS-CDU ---')[0] : null;

/** Runs a script in a fake environment and returns it plus a log of everything that happened. */
function run(src, { attached = true, frame = false, store } = {}) {
  const log = [];
  const mkStore = (name) => store === null ? undefined : {
    getData: (k) => { log.push([name, 'get', k]); if (k === 'boom') throw new Error('x'); return 'v:' + k; },
    setData: (k, d) => { log.push([name, 'set', k, d]); if (k === 'boom') throw new Error('x'); return true; },
    deleteData: (k) => { log.push([name, 'del', k]); if (k === 'boom') throw new Error('x'); return 1; },
    searchData: (k) => { log.push([name, 'search', k]); if (k === 'boom') throw new Error('x'); return [{ key: k + '.a', data: '1' }]; },
  };
  const document = {
    dispatchEvent: (e) => log.push(['event', e.type]),
    getElementById: () => null, querySelector: () => null, head: { appendChild() { } },
  };
  const ctx = {
    console: { log: () => { } }, Event: class { constructor(t) { this.type = t; } },
    Coherent: { isAttached: attached }, document, setInterval: () => 0, clearInterval() { },
    RegisterViewListener: (name, cb) => log.push(['listen', name, cb.name]),
    checkAutoload: () => log.push(['autoload']),
  };
  ctx.window = ctx;
  ctx.top = { datastorage: mkStore('top') };
  ctx.frameElement = frame ? {} : null;
  if (store !== null) ctx.datastorage = mkStore('own');
  vm.createContext(ctx);
  vm.runInContext(src, ctx);
  return { ctx, log };
}

/** The same call against both files must give the same answer and the same side effects. */
function compare(opts) {
  const a = run(ORIG, opts), b = run(OWN, opts);
  const calls = ['GetStoredData("k")', 'SetStoredData("k", "d")', 'DeleteStoredData("k")', 'SearchStoredData("k")',
    'GetStoredData("boom")', 'SetStoredData("boom", 1)', 'DeleteStoredData("boom")', 'SearchStoredData("boom")',
    'OnDataStorageReady()', 'GetDataStorage() === null'];
  for (const c of calls) {
    let ra, rb;
    try { ra = JSON.stringify(vm.runInContext(c, a.ctx)); } catch (e) { ra = 'throws ' + e.constructor.name; }
    try { rb = JSON.stringify(vm.runInContext(c, b.ctx)); } catch (e) { rb = 'throws ' + e.constructor.name; }
    assert.equal(rb, ra, `${c} ${JSON.stringify(opts)}`);
  }
  assert.deepEqual(b.log, a.log, `side effects ${JSON.stringify(opts)}`);
}

const skip = ORIG ? false : 'no local copy of the original';
test('dataStorage: same behaviour as the original, top window', { skip }, () => compare({}));
test('dataStorage: same behaviour as the original, in an iframe', { skip }, () => compare({ frame: true }));
test('dataStorage: same behaviour as the original, Coherent not attached', { skip }, () => compare({ attached: false }));
test('dataStorage: same behaviour as the original, no storage object', { skip }, () => compare({ store: null }));
test('dataStorage: same global names as the original', { skip }, () => {
  const names = (src) => [...src.matchAll(/^function (\w+)/gm)].map((m) => m[1]).filter((n) => !n.startsWith('iCdu')).sort();
  assert.deepEqual(names(OWN), names(ORIG));
});
test('dataStorage: own file contains no Asobo source', () => {
  assert.ok(!/var Storage = GetDataStorage\(\)/.test(OWN));
  assert.ok(!/sourceMappingURL/.test(OWN));
});
