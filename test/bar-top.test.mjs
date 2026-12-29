// SPDX-License-Identifier: GPL-3.0-or-later
// iCDU's bar is at the top on every layout, with the connection and the gear.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CDU_PAGE } from '../src/cdu-page.js';

/** The element that starts with open is before the element that starts with next, inside the panel that starts with panel. */
function first(panel, open, next) {
  const html = CDU_PAGE.slice(CDU_PAGE.indexOf('<body>')), p = html.indexOf(panel);
  assert.ok(p >= 0, panel);
  const a = html.indexOf(open, p), b = html.indexOf(next, p);
  assert.ok(a > p && b > a, `${open} before ${next}`);
  return html.slice(a, b);
}

test('Bar: at the top on every layout, with the connection and the gear', () => {
  for (const [panel, bar, next, conn, off] of [
    ['<div id="cdu"', '<nav id="prodbar"', '<div id="top"', 'id="conn3"', 'id="offbtn"'],
    ['<div id="boeing"', '<nav id="base"', '<section id="panel"', 'id="conn2"', 'class="offbtn2"'],
    ['<div id="tristar"', '<footer', '<section id="tins"', 'id="feedback"', 'class="offbtn2"'],
  ]) {
    const html = first(panel, bar, next);
    assert.ok(html.includes(conn), `${bar}: ${conn}`);
    assert.ok(html.includes('href="/profiles"'), `${bar}: gear`);
    assert.ok(html.includes(off), `${bar}: the button for windows off screen`);
  }
});

test('Bar: also shown for text aircraft without a panel of their own; Select and Hide only for video aircraft', () => {
  assert.match(CDU_PAGE, /#prodbar \{ display:flex;/);
  assert.match(CDU_PAGE, /#cdu:not\(\.video\) #lockbtn, #cdu:not\(\.video\) #hidebtn \{ display:none; \}/);
});

test('Aircraft without a profile: only the bar and INOP on a dark screen, no keys and no text from the previous aircraft', () => {
  assert.match(CDU_PAGE, /#cdu\.inop \.lsk, #cdu\.inop #keys \{ display:none; \}/);
  assert.ok(CDU_PAGE.includes("setKeyboard(st.sim && !st.supported ? 'none' : st.keyboard);"));
  assert.ok(CDU_PAGE.includes("if (keyboard === 'none') return;"));
  assert.ok(CDU_PAGE.includes(": !st.supported ? 'INOP'"));
  assert.match(CDU_PAGE, /<span class="amber">INOP<\/span>\\nAIRCRAFT NOT SUPPORTED/);
  assert.equal(CDU_PAGE.match(/var DASHES = '(-+)'/)[1].length, 24);
});

test('Bar: the Boeing and TriStar panels start at the top edge, with any spare room below', () => {
  for (const id of ['boeing', 'tristar']) assert.ok(CDU_PAGE.includes(`#${id}{display:none;position:fixed;inset:0;place-items:start center;`), id);
});
