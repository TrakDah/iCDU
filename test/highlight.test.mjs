// SPDX-License-Identifier: GPL-3.0-or-later
// iCDU's own Highlight.js is compared with the sim's original (local copy in dist/ref, not part of the repo): the rectangles'
// position after widening, moving and clipping. The picture is compared visually with tools/highlight-compare.html.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const OWN = fs.readFileSync(new URL('../sim-package/z-msfsdeck-cdu/html_ui/Pages/VCockpit/Instruments/NavSystems/Shared/Templates/Highlight/Highlight.js', import.meta.url), 'utf8');
const origPath = process.env.ICDU_ORIG_HIGHLIGHT
  || new URL('../dist/ref/v1-2-g8d57a57/z-msfsdeck-cdu/html_ui/Pages/VCockpit/Instruments/NavSystems/Shared/Templates/Highlight/Highlight.js', import.meta.url);
const ORIG = fs.existsSync(origPath) ? fs.readFileSync(origPath, 'utf8').split('// --- MSFS-CDU ---')[0] : null;
const BOX = { x: 100, y: 50, z: 400, w: 300 };

function load(src) {
  const ctx = {
    HTMLElement: class { constructor() { this.classList = { toggle() { }, add() { }, remove() { } }; } appendChild() { } },
    customElements: { define: (n, c) => { ctx.defined = [n, c]; } },
    document: { createElementNS: () => ({ setAttribute() { }, getAttribute() { }, appendChild() { }, childNodes: [], removeChild() { } }), querySelector: () => null },
    Avionics: { SVG: { NS: 'svg' } }, diffAndSetAttribute() { }, globalPanelData: { daInstruments: [{ vPosAndSize: BOX }] },
    setInterval: () => 0, clearInterval() { }, window: {},
  };
  vm.createContext(ctx);
  vm.runInContext(src + '\n;this.__H = Highlight; this.__P = typeof drawPath === "undefined" ? null : drawPath;', ctx);
  return ctx;
}

const CASES = ['110 60 170 100', '90 40 160 90', '300 200 420 300', '450 300 600 400', '120 70 120 70'];

test('highlight: same element name and attributes as the original', { skip: !ORIG && 'no local copy' }, () => {
  const a = load(ORIG), b = load(OWN);
  assert.equal(b.defined[0], a.defined[0]);
  assert.deepEqual([...b.__H.observedAttributes], [...a.__H.observedAttributes]);
});

test('highlight: rectangles grow 4 px, move to the instrument and clip like the original', { skip: !ORIG && 'no local copy' }, () => {
  const a = load(ORIG), b = load(OWN);
  const own = vm.runInContext('new __H()', b);
  own.tryBuild();
  for (const c of CASES) {
    const p = new a.__P(c);
    p.offsetOrigin(-BOX.x, -BOX.y); p.trimPoints(0, BOX.z, 0, BOX.w);
    const xs = p.points.map((q) => q.x), ys = p.points.map((q) => q.y);
    const want = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
    assert.deepEqual({ ...own.parseRects(c)[0] }, want, c);
  }
  assert.equal(own.parseRects(';;').length, 0);
});

test('highlight: own file contains no Asobo source', () => {
  assert.ok(!/class drawPath|sourceMappingURL|isOverlapping/.test(OWN));
});
