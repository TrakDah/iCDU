// SPDX-License-Identifier: GPL-3.0-or-later
// The Boeing CDU (737 MAX, 747-8, 787) on the iPad. The look follows the approved design prototype
// (iCDU-Boeing.html, 2026-12-19): layout, colours, typography and proportions from there, without demo functions.
// Two independent values (prototype v5): layout is chosen by the user in the bar at the top (737 MAX / 747-8 / 787,
// stored in the browser) and controls the whole geometry, colours, EXEC lamp and where the scratchpad sits; model comes from
// the connected aircraft (status.keyboard: b737, boeing = 747, b787) and controls which commands exist.
// Without a stored choice the aircraft's own layout is used. The 787 layout exists in portrait and landscape.
// The keys have data-key and are sent by the page's normal press handling in src/cdu-page.js (CLR held = long press).
// NOTE: embedded in a template literal in cdu-page.js, so no backticks and no dollar-brace here.

export const BOEING_CSS = String.raw`
#boeing{display:none;position:fixed;inset:0;place-items:start center;background:#0d0f12;color:#e4e6ea;font-family:-apple-system,BlinkMacSystemFont,"Helvetica Neue",Arial,sans-serif;overflow:hidden}
#boeing.on{display:grid}
#boeing *{box-sizing:border-box;-webkit-touch-callout:none}
#boeing button{color:inherit;font:inherit;cursor:pointer;touch-action:manipulation;padding:0;border:0;background:none;box-shadow:none;border-radius:0}
#boeing #holder{position:relative}
#boeing main{width:768px;position:absolute;left:0;top:0;transform-origin:top left}
#boeing #panel{position:relative;height:962px;border-radius:14px;overflow:hidden;background:var(--body);box-shadow:inset 0 1px 2px #fff3,inset 0 -3px 4px #0008}
#boeing .t737{--body:linear-gradient(122deg,#404448,#292e32 65%,#34383d);--ink:#eeece0;--wire:#dedcd1;--key:#25272a;--edge:#131618;--glow:#fff1ce2e;--alpha:#f4f2e7}
#boeing .t747{--body:linear-gradient(118deg,#907562,#695346 54%,#58463b 100%);--ink:#ffcc87;--wire:#ffbe61;--key:#302823;--edge:#1a1411;--glow:#ffae4373;--alpha:#ffd18b}
#boeing .t787{--body:linear-gradient(130deg,#4c4e60,#383a49);--ink:#e6e7ea;--wire:#51dbdf;--key:#25262b;--edge:#141416;--glow:#ffffff20;--alpha:#e3e3da}
#boeing #face{position:absolute;inset:0 0 auto;height:450px}
#boeing #display{position:absolute;inset:16px 98px 15px;border-radius:14px;background:linear-gradient(134deg,#101318,#06080b 70%);box-shadow:0 0 0 3px #0009,0 -5px 5px #0006,0 5px 2px #fff2,inset 0 2px 6px #0008;padding:11px 14px;display:grid;grid-template-rows:repeat(14,minmax(0,1fr));color:#f4f5ef}
#boeing .t747 #display{background:linear-gradient(135deg,#141311,#090a0b 82%)}
#boeing .line{width:100%;height:100%;min-height:0;overflow:visible;display:block;font-family:"Helvetica Neue",Arial,sans-serif;font-weight:400;text-shadow:0 0 2px #fff3;color:inherit}
#boeing #msg{position:absolute;inset:16px 98px 15px;display:none;align-items:center;justify-content:center;text-align:center;white-space:pre-line;padding:12%;color:#9aa;font-size:17px;border-radius:14px;background:#06080b}
#boeing #msg.on{display:flex}
#boeing #sides{position:absolute;inset:27px 15px 26px;display:grid;grid-template-columns:58px 1fr 58px;grid-template-rows:repeat(14,minmax(0,1fr));pointer-events:none}
#boeing .key{position:relative;display:grid;place-items:center;color:var(--ink);background:linear-gradient(155deg,var(--key),var(--edge));border:1px solid #101010c9;border-radius:6px;box-shadow:0 3px 2px #0009,0 0 0 2px #0002,inset 0 1px 2px #ffffff38,inset 0 -2px 4px #0007;font-size:21px;font-weight:500;line-height:1;text-shadow:0 0 5px var(--glow);min-width:0;min-height:0}
#boeing .key span{display:inline-block;transform:scaleX(.86);pointer-events:none;white-space:pre}
#boeing .key[data-key=EXEC]{padding-top:10px}
#boeing .key[data-key=EXEC]::before{content:"";position:absolute;top:6px;left:22%;right:22%;height:7px;background:#090a0a;box-shadow:inset 0 1px 2px black,0 1px 0 #fff2;border-radius:2px}
#boeing .mod .key[data-key=EXEC]::before{background:#9bef8a;box-shadow:0 0 9px #88ec53}
#boeing #sides .key{pointer-events:auto;height:45px;align-self:center;display:flex;justify-content:center;align-items:center}
#boeing #sides .key span{width:54%;height:3px;background:var(--wire);border-radius:1px;box-shadow:0 0 5px var(--glow)}
#boeing #sides .key:after{content:"";position:absolute;left:100%;width:26px;height:2px;background:var(--wire);opacity:.9}
#boeing #sides .right:after{right:100%;left:auto}
#boeing #commands,#boeing #qwerty,#boeing #numbers,#boeing #repeat{position:absolute;display:grid;gap:8px;grid-template-columns:repeat(18,minmax(0,1fr));grid-template-rows:repeat(8,minmax(0,1fr));inset:461px 16px 18px}
#boeing #commands{pointer-events:none}
#boeing #commands button{pointer-events:auto}
#boeing #physical{display:contents}
#boeing #numbers,#boeing #qwerty,#boeing #repeat{pointer-events:none}
#boeing #physical button{pointer-events:auto}
#boeing #qwerty .key,#boeing #numbers .key{font-size:31px;color:var(--alpha)}
#boeing #qwerty .word,#boeing #numbers .word{font-size:23px}
#boeing #qwerty .compass span{height:35px;width:35px;display:grid;place-items:center;border:2px solid currentColor;border-radius:2px;transform:none;font-size:26px}
#boeing #numbers .digit{width:100%;max-width:62px;aspect-ratio:1;border-radius:50%;height:100%;width:auto;justify-self:center;align-self:center}
#boeing #numbers .enter{font-size:20px;letter-spacing:1px;line-height:1.04;writing-mode:horizontal-tb;text-orientation:mixed;width:auto;justify-self:stretch}
#boeing #repeat{display:none}
#boeing #scratch{display:none}
#boeing .g787 #face{height:405px}
#boeing .g787 #display,#boeing .g787 #msg{inset:12px 77px 44px;border-radius:2px}
#boeing .g787 #display{box-shadow:0 0 0 2px #82858d;background:#0b0d10;grid-template-rows:repeat(13,minmax(0,1fr));padding:5px 8px;color:#e9eaec}
#boeing .g787 #sides{inset:17px 12px 49px;grid-template-columns:47px 1fr 47px;grid-template-rows:repeat(13,minmax(0,1fr))}
#boeing .g787 #sides .key{border-radius:1px;background:#505363;border:2px solid #9196a9;box-shadow:0 0 0 1px #232534;height:43px}
#boeing .g787 #sides .key:after{width:15px;margin-inline:3px}
#boeing .g787 #sides .key span{display:none}
#boeing .g787 #scratch{display:block;position:absolute;left:94px;right:94px;bottom:4px;height:32px;background:#090b0f;border:1px solid #90949f;padding:1px 4px;color:#e9eaec}
#boeing .g787 #commands{inset:408px 12px auto;height:147px;grid-template-rows:repeat(3,minmax(0,1fr));grid-template-columns:repeat(8,minmax(0,1fr));gap:5px}
#boeing .g787 #commands .key{font-size:19px;border-radius:1px;border:1px solid #141521;box-shadow:inset 1px 1px #ffffff3d,inset -2px -2px #1f22306b,0 1px 1px #090a0e;background:linear-gradient(135deg,#686a7c,#515464);text-shadow:0 1px 2px #000}
#boeing .g787 #commands .key[data-key=EXEC]:before{top:5px;height:6px}
#boeing .g787 #physical{display:block;position:absolute;inset:568px 0 0;border-radius:10px 10px 0 0;background:linear-gradient(130deg,#2c2d31,#1c1d21);border-top:2px solid #07080a;box-shadow:inset 0 3px 2px #ffffff0f,0 -1px 3px #0008}
#boeing .g787 #qwerty{inset:14px 15px 15px 346px;grid-template-columns:repeat(5,minmax(0,1fr));grid-template-rows:repeat(6,minmax(0,1fr))}
#boeing .g787 #numbers{inset:16px 445px 91px 16px;grid-template-columns:repeat(4,minmax(0,1fr));grid-template-rows:repeat(4,minmax(0,1fr))}
#boeing .g787 #repeat{display:grid;inset:auto 445px 15px 16px;height:58px;grid-template-columns:1fr 1fr 1.4fr;grid-template-rows:1fr}
#boeing .g787 #physical .key{font-weight:500}
#boeing .g787 #physical .key:not(.digit){border-radius:4px}
#boeing .g787 #physical .compass span{border-radius:50%}
#boeing .g787 #numbers .digit{height:auto;width:100%;max-width:64px}
#boeing .g787 #numbers .enter{grid-row:1/5;grid-column:4;height:73%;align-self:center}
#boeing .g787.wide{width:1216px}
#boeing .wide #panel{height:799px}
#boeing .wide.g787 #physical{inset:0 auto 0 0;width:402px;border-radius:10px;border-right:4px solid #101115}
#boeing .wide.g787 #numbers{inset:24px 23px auto;height:270px}
#boeing .wide.g787 #qwerty{inset:319px 19px 103px}
#boeing .wide.g787 #repeat{inset:auto 19px 20px;height:62px}
#boeing .wide.g787 #face{inset:17px 2px auto 402px;height:537px}
#boeing .wide.g787 #display,#boeing .wide.g787 #msg{bottom:59px}
#boeing .wide.g787 #sides{bottom:64px}
#boeing .wide.g787 #sides .key{height:53px}
#boeing .wide.g787 #scratch{height:42px}
#boeing .wide.g787 #commands{inset:572px 15px auto 419px;height:200px;gap:8px}
#boeing .wide.g787 #commands .key{font-size:22px}
#boeing #base{height:62px;display:flex;align-items:center;gap:8px;padding:6px;background:#101316}
#boeing #base button{font-size:17px;font-weight:600;height:46px;color:#b5bcc1;border:1px solid #394046;min-width:108px;padding:0 12px;border-radius:6px;background:#202529}
#boeing #base .proflink{margin-left:auto;width:58px;height:46px;display:grid;place-items:center;color:#b5bcc1;border:1px solid #394046;border-radius:6px;background:#202529}
#boeing #base button[aria-pressed=true]{color:#fff;background:#3c474f;border-color:#94a6b0}
#boeing #base [data-profile="787"]{position:relative;display:grid;place-items:center}
#boeing #base [data-profile="787"] svg{position:absolute;right:16px;top:50%;transform:translateY(-50%);color:#b5bcc1;pointer-events:none}
#boeing #base [data-profile="787"] span{pointer-events:none}
#boeing #base b{font-size:16px;margin:0 8px;color:#dadfe3;letter-spacing:.3px}
#boeing #conn2{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:13px;color:#8e979e;text-align:right;padding-right:6px}
#boeing #panel .key:active,#boeing #panel .key.down{filter:brightness(1.48);box-shadow:inset 0 2px 7px #0009;transform:translateY(1px)}
#boeing #base button:active{filter:brightness(1.25)}
#boeing .g787 #sides .key:active,#boeing .g787 #sides .key.down{border-color:var(--wire);box-shadow:0 0 9px #31cfd55e;filter:none;background:#205259}
`;

export const BOEING_HTML = String.raw`
<div id="boeing"><div id="holder"><main id="bdeck" class="t787 g787">
<nav id="base" aria-label="Layout">
<b>iCDU</b>
<button data-profile="737">737 MAX</button>
<button data-profile="747">747-8</button>
<button data-profile="787" aria-label="787, portrait and landscape"><span>787</span><svg viewBox="0 0 40 36" width="16" height="14" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
<rect x="3" y="12" width="30" height="21" rx="3"/><path d="M29 20v5M12 8V5a2 2 0 012-2h10M30 3q7 2 7 11m-4-4 4 5 2-6"/>
</svg></button>
<span id="conn2"></span><button class="offbtn2"></button>
<a class="proflink" href="/profiles" aria-label="Aircraft profiles (settings)" title="Aircraft profiles"><svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><g fill="currentColor"><rect x="10.4" y="1.6" width="3.2" height="4.6" rx=".6" transform="rotate(0 12 12)"/><rect x="10.4" y="1.6" width="3.2" height="4.6" rx=".6" transform="rotate(45 12 12)"/><rect x="10.4" y="1.6" width="3.2" height="4.6" rx=".6" transform="rotate(90 12 12)"/><rect x="10.4" y="1.6" width="3.2" height="4.6" rx=".6" transform="rotate(135 12 12)"/><rect x="10.4" y="1.6" width="3.2" height="4.6" rx=".6" transform="rotate(180 12 12)"/><rect x="10.4" y="1.6" width="3.2" height="4.6" rx=".6" transform="rotate(225 12 12)"/><rect x="10.4" y="1.6" width="3.2" height="4.6" rx=".6" transform="rotate(270 12 12)"/><rect x="10.4" y="1.6" width="3.2" height="4.6" rx=".6" transform="rotate(315 12 12)"/></g><circle cx="12" cy="12" r="5.6" fill="none" stroke="currentColor" stroke-width="3.4"/></svg></a>
</nav>
<section id="panel" aria-label="Boeing CDU">
<div id="face">
<div id="display" role="img"></div><div id="msg"></div><div id="sides"></div>
<div id="scratch" role="status"></div>
</div>
<div id="commands"></div>
<div id="physical"><div id="qwerty"></div><div id="numbers"></div><div id="repeat"></div></div>
</section>
</main></div></div>
`;

export const BOEING_JS = String.raw`
(function () {
  'use strict';
  var root = document.getElementById('boeing');
  function $(s) { return root.querySelector(s); }
  function all(s) { return Array.prototype.slice.call(root.querySelectorAll(s)); }
  var deck = $('#bdeck');
  // The aircraft's keyboard (status.keyboard) -> the prototype's model.
  var GEOM = { b737: '737', boeing: '747', b787: '787', b737ng: '737NG', b777: '777' };
  var LOOK = { '737NG': '737', '777': '747' };   // the panel to start with; the user can choose another
  var model = null, layout = null, last = null;
  try { layout = localStorage.getItem('icdu.boeingLayout'); } catch (e) { }
  if (['737', '747', '787'].indexOf(layout) < 0) layout = null;

  function fit() {
    if (!root.classList.contains('on')) return;
    var w = document.documentElement.clientWidth, h = window.innerHeight;
    deck.classList.toggle('wide', layout === '787' && w / h > 1.17);
    var scale = Math.min(w / deck.offsetWidth, h / deck.offsetHeight);
    deck.style.transform = 'scale(' + scale + ')';
    $('#holder').style.width = deck.offsetWidth * scale + 'px';
    $('#holder').style.height = deck.offsetHeight * scale + 'px';
  }
  // Orientation change: only rescaling, nothing is rebuilt (the scratchpad comes from the aircraft and is not affected).
  window.addEventListener('resize', fit);

  function makeKey(target, key, label, cls, r, c, n) {
    var b = document.createElement('button');
    b.dataset.key = key; b.className = 'key ' + (cls || '');
    var span = document.createElement('span'); span.textContent = label; b.appendChild(span);
    if (r) b.style.gridRow = String(r);
    if (c) b.style.gridColumn = c + ' / span ' + (n || 1);
    b.setAttribute('aria-label', label.replace(/\n/g, ' ') || key);
    $(target).appendChild(b); return b;
  }
  var NAMES = { INIT: 'INIT REF', DEPARR: 'DEP ARR', FMCCOMM: 'FMC COMM', N1LIMIT: 'N1 LIMIT', NAVRAD: 'NAV RAD', PREVPAGE: 'PREV PAGE', NEXTPAGE: 'NEXT PAGE', DIV: '/', DOT: '.', PLUSMINUS: '+/−' };
  function fn(k) { return (NAMES[k] || k).replace(' ', '\n'); }

  // The keys for the connected aircraft (the same commands src/aircraft.js expects).
  // The layout's geometry with the connected aircraft's commands (the same as src/aircraft.js expects):
  // 737 ATC/MENU/N1 LIMIT, 747 ATC/MENU/NAV RAD, 787 ALTN/NAV RAD/ENTER,
  // PMDG 737 NG CLB/CRZ/DES/MENU/N1 LIMIT/FIX, PMDG 777 ALTN/MENU/NAV RAD (ENTER in the MENU position in the 737/747 layout).
  function build() {
    var dream = layout === '787';
    deck.className = 't' + layout + ' g' + layout;
    all('[data-profile]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.profile === layout)); });
    ['sides', 'commands', 'qwerty', 'numbers', 'repeat'].forEach(function (id) { $('#' + id).innerHTML = ''; });
    for (var i = 1; i <= 6; i++) ['L', 'R'].forEach(function (s) { makeKey('#sides', s + i, '', s === 'R' ? 'right' : 'left', 2 * i + 1, s === 'L' ? 1 : 3); });
    var ng = model === '737NG';
    var fnRows = ng ? [['INIT', 'RTE', 'CLB', 'CRZ', 'DES'], ['MENU', 'LEGS', 'DEPARR', 'HOLD', 'PROG']] : [['INIT', 'RTE', 'DEPARR', model === '787' || model === '777' ? 'ALTN' : 'ATC', 'VNAV'], ['FIX', 'LEGS', 'HOLD', 'FMCCOMM', 'PROG']];
    function cmd(k, row, col) { makeKey('#commands', k, fn(k), 'fn', row, dream ? col : 1 + 3 * (col - 1), dream ? 1 : 3); }
    fnRows.forEach(function (list, r) { list.forEach(function (k, j) { cmd(k, r + 1, j + 1); }); });
    if (dream) {
      cmd('EXEC', 1, 8); cmd('PREVPAGE', 3, 7); cmd('NEXTPAGE', 3, 8);
      if (model === '787') cmd('NAVRAD', 3, 1);
      else if (ng) { cmd('N1LIMIT', 3, 1); cmd('FIX', 3, 2); }
      else { cmd('MENU', 3, 1); cmd(model === '737' ? 'N1LIMIT' : 'NAVRAD', 3, 2); }
      ['PREVPAGE', 'NEXTPAGE', 'EXEC'].forEach(function (k) { makeKey('#repeat', k, fn(k), 'fn'); });
    } else {
      cmd('EXEC', 2, 6);
      cmd(ng ? 'N1LIMIT' : model === '787' ? 'ENTER' : 'MENU', 3, 1);
      cmd(ng ? 'FIX' : model === '737' ? 'N1LIMIT' : 'NAVRAD', 3, 2);
      cmd('PREVPAGE', 4, 1); cmd('NEXTPAGE', 4, 2);
    }
    'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').concat(['SP', 'DEL', 'DIV', 'CLR']).forEach(function (k, i) {
      var cls = /^[NEWS]$/.test(k) ? 'compass' : k.length > 1 ? 'word' : 'alpha';
      makeKey('#qwerty', k, NAMES[k] || k, cls, (dream ? 1 : 3) + Math.floor(i / 5), dream ? 1 + i % 5 : 9 + 2 * (i % 5), dream ? 1 : 2);
    });
    '123456789'.split('').concat(['DOT', '0', 'PLUSMINUS']).forEach(function (k, i) {
      makeKey('#numbers', k, NAMES[k] || k, 'digit' + (k === 'PLUSMINUS' ? ' word' : ''), (dream ? 1 : 5) + Math.floor(i / 3), dream ? 1 + i % 3 : 1 + 2 * (i % 3), dream ? 1 : 2);
    });
    if (dream && model === '787') makeKey('#numbers', 'ENTER', 'E\nN\nT\nE\nR', 'enter').setAttribute('aria-label', 'ENTER');
    lineKeys = [];
    $('#display').innerHTML = ''; $('#scratch').innerHTML = '';
    fit();
    if (last) draw(last);
  }
  // Layout change: rebuild the panel (even if the aircraft is the same). Nothing is sent to the sim; the screen is redrawn
  // from the latest data, so input, page and EXEC remain.
  all('[data-profile]').forEach(function (b) {
    b.onclick = function () {
      layout = b.dataset.profile;
      try { localStorage.setItem('icdu.boeingLayout', layout); } catch (e) { }
      if (model) build();
    };
  });

  // The screen: one SVG per row with fixed cells (24 on the 737/747, 38 on the 787), as in the prototype. Colour per cell from the aircraft.
  var FILL = { white: '#f4f5ef', green: '#3fe45a', cyan: '#3fd8f2', magenta: '#f05cf0', amber: '#ffb000', yellow: '#f4e64a', red: '#ff4a4a', grey: '#8a8a8a' };
  var NS = 'http://www.w3.org/2000/svg', lineKeys = [];
  function esc(t) { return t.replace(/&/g, '&amp;').replace(/</g, '&lt;'); }
  function line(cells, n) {
    var modern = n > 30, w = modern ? 598 : 544, h = modern ? 26 : 28, fs = modern ? 23.6 : 28, out = '';
    for (var j = 0; j < n; j++) {
      var c = cells[j]; if (!c) continue;
      var x = (j + 0.5) * w / n, cw = w / n, col = FILL[c.color] || FILL.white;
      if (c.box) out += '<rect x="' + (j * cw) + '" y="1" width="' + (cw + 0.5) + '" height="' + (h - 2) + '" fill="#4a4e55"/>';
      if (c.inv) out += '<rect x="' + (j * cw) + '" y="1" width="' + (cw + 0.5) + '" height="' + (h - 2) + '" fill="' + col + '"/>';
      if (c.t === ' ') continue;
      var size = c.small ? fs * (modern ? 0.74 : 0.72) : fs;
      var sq = modern ? (c.small ? 0.9 : 0.81) : 0.92;
      if (modern && c.t === 'W' && !c.small) sq = 0.66;
      var y = (h + size * 0.7) * 0.5 + (c.small ? 1 : 0);
      out += '<text transform="translate(' + x + ' ' + y + ') scale(' + sq + ' 1)" text-anchor="middle" font-size="' + size + '" fill="' + (c.inv ? '#000' : col) + '">' + esc(c.t) + '</text>';
    }
    return '<svg class="line" viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none" xmlns="' + NS + '">' + out + '</svg>';
  }
  function paint(el, i, cells, n) {
    var html = line(cells, n);
    if (lineKeys[i] === html && el.firstChild) return;
    lineKeys[i] = html; el.innerHTML = html;
  }
  function draw(s) {
    last = s;
    deck.classList.toggle('mod', !!s.exec);
    var msg = $('#msg');
    if (!s.power) { msg.textContent = 'CDU has no power'; msg.classList.add('on'); return; }
    if (!message) msg.classList.remove('on');
    var rows = s.rows || [], n = 24;
    rows.forEach(function (r) { n = Math.max(n, (r || []).length); });
    // 787: the last row (the scratchpad) in its own box below the screen; 737/747: row 14 on the screen.
    var separate = layout === '787' && rows.length > 13;
    var shown = separate ? rows.slice(0, rows.length - 1) : rows, disp = $('#display');
    disp.style.gridTemplateRows = 'repeat(' + Math.max(shown.length, separate ? 13 : 14) + ',minmax(0,1fr))';
    while (disp.children.length < shown.length) disp.appendChild(document.createElement('div'));
    while (disp.children.length > shown.length) disp.removeChild(disp.lastChild);
    shown.forEach(function (r, i) { paint(disp.children[i], i, r || [], n); });
    var sc = $('#scratch');
    if (separate) paint(sc, 99, rows[rows.length - 1] || [], n); else if (sc.innerHTML) { sc.innerHTML = ''; lineKeys[99] = ''; }
  }
  var message = '';
  window.BoeingCDU = {
    // kind: status.keyboard, or null = hide.
    show: function (kind) {
      var m = GEOM[kind] || null;
      root.classList.toggle('on', !!m);
      if (!m) return;
      if (m !== model) { model = m; if (!layout) layout = LOOK[m] || m; build(); } else fit();
    },
    draw: function (s) { draw(s); },
    status: function (t) { $('#conn2').textContent = t || ''; },
    message: function (t) { message = t || ''; var m = $('#msg'); m.textContent = message; m.classList.toggle('on', !!message); }
  };
})();
`;
