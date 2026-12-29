// SPDX-License-Identifier: GPL-3.0-or-later
// L-1011 TriStar: INS 1 and the captain's PMS on the iPad. The layout follows the approved design prototype
// (iCDU-TriStar.html, 2026-12-19): the same dimensions, colours and placement, without demo data, lamp test and reset.
// The page in src/cdu-page.js shows this panel instead of the CDU when the profile has keyboard 'l1011'.
// Data comes from msfscdu_l1011.js (screen.ins, screen.pms); the keys go out as window.cduSend(name).
// NOTE: embedded in a template literal in cdu-page.js, so no backticks and no dollar-brace here.

export const TRISTAR_CSS = String.raw`
#tristar{display:none;position:fixed;inset:0;place-items:start center;background:#101316;color:#e3e7ea;font:600 16px -apple-system,BlinkMacSystemFont,"Helvetica Neue",Arial,sans-serif;overflow:hidden}
#tristar.on{display:grid}
#tristar *{box-sizing:border-box;-webkit-touch-callout:none}
#tristar #box{position:relative}
#tristar #deck{position:absolute;top:0;left:0;transform-origin:top left;width:752px}
#tristar section{width:752px;height:464px;position:relative;border-radius:13px;border:1px solid #444d56;background:linear-gradient(112deg,#353c44,#2a3036 75%,#30373f);box-shadow:inset 0 2px #ffffff18,inset 0 -3px #11161c,0 2px 6px #000b}
#tristar #tpms{margin-top:5px}
#tristar #deck.wide{width:1512px;display:grid;grid-template-columns:752px 752px;column-gap:8px}
#tristar .wide #tpms{margin:0}#tristar .wide footer{grid-column:span 2}
#tristar section>*{position:absolute}
#tristar button{color:#e2e7ec;font:inherit;border:0;border-radius:7px;box-shadow:inset 0 0 0 1px #ffffff20,inset 0 2px 0 #ffffff0d,0 3px 0 #12161a,0 4px 5px #12151b9c;background:linear-gradient(#464d55,#383f46);cursor:pointer;padding:0;touch-action:manipulation;letter-spacing:.3px}
#tristar button:active:not(:disabled){box-shadow:inset 0 2px 6px #0e1114;transform:translateY(2px);filter:brightness(1.25)}
#tristar button:disabled{cursor:default}
#tristar .inset{background:#080a0c;box-shadow:inset 0 4px 6px #000b,0 -2px 0 #14181e,0 2px 0 #626a733d;border-radius:7px}
#tristar .screw{height:13px;width:13px;border-radius:50%;background:linear-gradient(135deg,#49515b 40%,#171c22 43% 55%,#41484f 58%);box-shadow:0 0 0 2px #1c232b,0 2px 2px #7f878f;top:39px;left:16px}
#tristar .screw.r{right:16px;left:auto;transform:rotate(70deg)}
#tristar #coords{top:17px;left:47px;width:656px;height:79px;display:flex;align-items:center;justify-content:space-evenly}
#tristar svg{display:block}
#tristar #coords svg{width:295px;height:67px}
#tristar .led{color:#ff733a;filter:drop-shadow(0 0 4px #ff5b1840)}
#tristar #readouts{left:18px;top:111px;width:360px;display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
#tristar .wheel{display:grid;grid-template-columns:1fr 49px;align-items:center;column-gap:6px;grid-template-rows:44px 44px;row-gap:5px}
#tristar .wheel span{grid-row:span 2;text-align:center;font-size:15px;letter-spacing:1px;color:#c1cbd2}
#tristar .wheel b{display:block;color:white;font-size:19px;margin-top:3px;letter-spacing:0;font-variant-numeric:tabular-nums}
#tristar .wheel button{font-size:16px;align-self:stretch}
#tristar #change{display:grid;grid-template-rows:44px 44px;gap:5px}
#tristar #route{display:flex;justify-content:center;align-items:center}
#tristar #route svg{height:37px;width:66px}
#tristar .green{background:linear-gradient(#22794f,#16603f);color:#e6fff3}
#tristar #mode{left:18px;top:216px;display:grid;grid-template-columns:repeat(3,1fr);gap:8px;height:46px;width:360px}
#tristar #insKeys button:not(.green),#tristar #insert{color:#20252a;background:linear-gradient(#e0e1e1,#bdc0c2);border:1px solid #adb0b3;box-shadow:inset 0 1px 1px #fff9,inset 0 -2px 3px #8f949958,0 3px #707477,0 5px 5px #0e131a99}
#tristar #insKeys button:not(.green):active,#tristar #insert:active{filter:brightness(.88);box-shadow:inset 0 2px 4px #0005,0 1px 0 #777}
#tristar #insert{align-self:end;height:44px}
#tristar #selector{top:275px;left:18px;width:360px;height:177px;display:grid;grid-template-columns:122px 93px 133px;grid-template-rows:repeat(4,1fr);gap:5px 6px}
#tristar #selector button{font-size:16px;letter-spacing:.15px;min-height:0;position:relative}
#tristar #selector button:after{content:'';position:absolute;inset:-2px}
#tristar button[aria-pressed=true]{background:linear-gradient(#277955,#19583d);color:#e3ffec;box-shadow:inset 0 0 0 1.5px #63d499,0 0 8px #42c47928,0 2px #0d251c}
#tristar #turn{grid-column:2;grid-row:2/5;display:grid;grid-template-rows:1fr 1fr;gap:6px;padding:1px 3px 0}
#tristar #turn button{display:flex;align-items:center;justify-content:center;gap:7px;background:linear-gradient(#535e67,#444e58)}
#tristar #turn svg{width:25px;height:25px}
#tristar #turn button:disabled,#tristar .wheel button:disabled{opacity:.33;box-shadow:inset 0 1px 3px #000}
#tristar .divider{height:339px;left:390px;top:111px;border-right:1px solid #ffffff0e;border-left:1px solid #161b2080}
#tristar .lamps{display:grid;gap:8px}
#tristar .lamp{font-size:15px;letter-spacing:.75px;display:flex;align-items:center;justify-content:center;text-align:center;background:#191e23;color:#85909a;border:2px solid #101519;border-radius:4px;box-shadow:0 1px #ffffff24,inset 0 2px 3px #0009;white-space:nowrap;line-height:1;font-weight:650}
#tristar .lamp.on{color:#ffe49e;text-shadow:0 0 7px #ffb029;background:#563909;box-shadow:0 0 9px #f7a42540,inset 0 0 13px #d890222e}
#tristar .lamp.on[data-color=green]{color:#a7ffbd;text-shadow:0 0 9px #60ffa7;background:#14432c;box-shadow:0 0 8px #30d08430}
#tristar .lamp.on[data-color=red]{color:#ffb1a3;background:#591c12;text-shadow:0 0 7px red}
#tristar button.lit,#tristar #insert.lit{color:#3b2600;background:linear-gradient(#fff1c9,#f6cf7c);border-color:#ffd47a;text-shadow:0 0 6px #fff6;box-shadow:0 0 14px #ffb029b0,inset 0 0 8px #fff8,0 3px #8a6a2a}
#tristar #insLamps{left:404px;right:18px;top:113px;grid-template-columns:repeat(3,1fr);height:40px}
#tristar .pad{display:grid;grid-template-columns:repeat(3,1fr);grid-template-rows:repeat(4,1fr)}
#tristar #insKeys{left:404px;right:18px;top:167px;bottom:13px;gap:11px}
#tristar #insKeys button{font-size:24px;display:flex;align-items:center;justify-content:center;gap:5px}
#tristar #insKeys button.word{font-size:17px}
#tristar #insKeys small{font-size:16px;color:#34383e}
#tristar #pmsLamps{top:14px;left:19px;right:18px;height:36px;grid-template-columns:repeat(4,1fr) 1.17fr 102.67px}
#tristar .plate{display:flex;align-items:center;justify-content:center;letter-spacing:3px;font-size:15px;color:#a6b0bd}
#tristar #phases{top:58px;right:18px;width:102.67px;grid-template-rows:36px 36px}
#tristar #pmsScreen{left:84px;top:64px;width:433px;height:319px;padding:13px 15px;display:grid;grid-template-rows:repeat(7,1fr);background:linear-gradient(145deg,#121212,#08090a 72%);box-shadow:0 0 0 3px #181d21,0 2px 1px 3px #77848c40,inset 0 3px 7px #000}
#tristar #pmsScreen svg{width:100%;height:100%;color:#ff873d;filter:drop-shadow(0 0 3px #ff69193b)}
#tristar #lsk{top:119px;left:16px;height:251px;width:56px;display:grid;grid-template-rows:repeat(6,1fr)}
#tristar #lsk button{background:none;box-shadow:none;padding:3px 0;display:grid;align-items:center}
#tristar #lsk span{display:grid;place-items:center;height:34px;background:linear-gradient(#2a3035,#1e2227);box-shadow:0 2px 2px #101318,inset 0 0 0 1px #ffffff17;border-radius:5px;font-size:22px}
#tristar #pmsKeys{left:533px;right:18px;top:151px;height:233px;gap:7px}
#tristar #pmsKeys button,#tristar .dark{background:linear-gradient(#31373e,#20252b);border-radius:5px}
#tristar #pmsKeys button{font-size:20px;line-height:1.04}
#tristar #pmsKeys small{font-size:13px;display:block;color:#cad2dc;margin-top:2px;font-weight:550;letter-spacing:1px}
#tristar #pmsKeys .word{font-size:17px}
#tristar #bottom{left:18px;right:18px;bottom:14px;display:grid;grid-template-columns:105px 128px 151px 1fr 96px 96px;height:49px;gap:7px;align-items:stretch}
#tristar #bottom button{font-size:16px}
#tristar #bottom .lamp{height:35px;align-self:center}
#tristar footer{height:55px;display:flex;align-items:center;gap:10px;padding:5px 8px;color:#a0aab6;font-size:14px}
#tristar footer b{font-size:16px;letter-spacing:.5px;color:#c7cfd5}
#tristar #feedback{flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:500;letter-spacing:.1px}
#tristar .proflink{width:58px;height:46px;display:grid;place-items:center;color:#b5bcc1;border:1px solid #394046;border-radius:6px;background:#202529}
#tristar #feedback{text-align:right}
`;

export const TRISTAR_HTML = String.raw`
<div id="tristar"><div id="box"><main id="deck">
<footer><b>iCDU · L-1011</b><output id="feedback" aria-live="polite"></output><button class="offbtn2"></button><a class="proflink" href="/profiles" aria-label="Aircraft profiles (settings)" title="Aircraft profiles"><svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><g fill="currentColor"><rect x="10.4" y="1.6" width="3.2" height="4.6" rx=".6" transform="rotate(0 12 12)"/><rect x="10.4" y="1.6" width="3.2" height="4.6" rx=".6" transform="rotate(45 12 12)"/><rect x="10.4" y="1.6" width="3.2" height="4.6" rx=".6" transform="rotate(90 12 12)"/><rect x="10.4" y="1.6" width="3.2" height="4.6" rx=".6" transform="rotate(135 12 12)"/><rect x="10.4" y="1.6" width="3.2" height="4.6" rx=".6" transform="rotate(180 12 12)"/><rect x="10.4" y="1.6" width="3.2" height="4.6" rx=".6" transform="rotate(225 12 12)"/><rect x="10.4" y="1.6" width="3.2" height="4.6" rx=".6" transform="rotate(270 12 12)"/><rect x="10.4" y="1.6" width="3.2" height="4.6" rx=".6" transform="rotate(315 12 12)"/></g><circle cx="12" cy="12" r="5.6" fill="none" stroke="currentColor" stroke-width="3.4"/></svg></a></footer>
<section id="tins" aria-label="INS">
<i class="screw"></i><i class="screw r"></i>
<div id="coords" class="inset"><div class="led" id="lat"></div><div class="led" id="lon"></div></div>
<div id="readouts">
<div class="wheel"><span>WPT<b id="waypoint"></b></span><button data-tk="WPT+" aria-label="Waypoint up">▲</button><button data-tk="WPT-" aria-label="Waypoint down">▼</button></div>
<div id="change"><div class="inset led" id="route"></div><button class="green" data-tk="INS_1_KEY_CHG">TK CHG</button></div>
<button id="insert" data-tk="INS_1_KEY_INSERT">INSERT</button>
</div>
<div id="mode" role="group" aria-label="AUTO/MAN/RMT"></div>
<div id="selector" role="group" aria-label="INS data selector">
<div id="turn">
<button id="cw" aria-label="One step clockwise"><svg viewBox="0 0 24 24"><path d="M3 16 L12 7 L21 16" stroke="currentColor" fill="none" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
<button id="ccw" aria-label="One step counterclockwise"><svg viewBox="0 0 24 24"><path d="M3 8 L12 17 L21 8" stroke="currentColor" fill="none" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
</div>
</div>
<i class="divider"></i>
<div id="insLamps" class="lamps"></div><div class="pad" id="insKeys"></div>
</section>
<section id="tpms" aria-label="Performance Management System">
<div class="lamps" id="pmsLamps"></div>
<div class="lamps" id="phases"></div>
<div id="pmsScreen" class="inset" role="img"></div>
<div id="lsk"></div>
<div class="pad" id="pmsKeys"></div>
<div id="bottom">
<div class="lamp" data-color="red" data-lamp="">WARN</div>
<button class="dark" data-tk="PAD_PMS_CPT_ALTN">ALTN</button>
<button class="dark" data-tk="PAD_PMS_CPT_STATUS">STATUS</button><button class="dark" data-tk="PAD_PMS_CPT_PERF_MGT">PERF MGT</button><button class="dark" data-tk="PAD_PMS_CPT_BACK">BCK</button><button class="dark" data-tk="PAD_PMS_CPT_FWD">FWD</button>
</div>
</section>
</main></div></div>
`;

export const TRISTAR_JS = String.raw`
(function () {
  'use strict';
  var root = document.getElementById('tristar');
  function $(s) { return root.querySelector(s); }
  function all(s) { return Array.prototype.slice.call(root.querySelectorAll(s)); }
  var deck = $('#deck'), box = $('#box');
  function fit() {
    if (!root.classList.contains('on')) return;
    var w = document.documentElement.clientWidth, h = window.innerHeight;
    deck.classList.toggle('wide', w / h > 1.27);
    var scale = Math.min(w / deck.offsetWidth, h / deck.offsetHeight);
    deck.style.transform = 'scale(' + scale + ')';
    box.style.width = deck.offsetWidth * scale + 'px';
    box.style.height = deck.offsetHeight * scale + 'px';
  }
  window.addEventListener('resize', fit);

  // The DISPLAY knob: positions 0-8 in the aircraft (L:INS_1_ROTARY_MODE), in the same order as here.
  var stops = ['TK/GS', 'HDG/DA', 'XTK/TKE', 'POS', 'WPT', 'DIS/TIME', 'WIND', 'DSR TK/STS', 'TEST'];
  var positions = [[1, 4], [1, 3], [1, 2], [1, 1], [2, 1], [3, 1], [3, 2], [3, 3], [3, 4]];
  var modes = ['AUTO', 'MAN', 'RMT'];
  var state = { mode: null, auto: null, wpt: null };
  function send(k) { if (window.cduSend) window.cduSend(k); }
  function button(where, html, key) {
    var b = document.createElement('button'); b.innerHTML = html;
    if (key) b.dataset.tk = key;
    $(where).appendChild(b); return b;
  }
  var selectors = stops.map(function (name, i) {
    var b = button('#selector', name);
    b.style.gridColumn = positions[i][0]; b.style.gridRow = positions[i][1];
    b.onclick = function () { send('INS_1_DISPLAY_' + i); };
    return b;
  });
  var modeKeys = modes.map(function (name, i) {
    var b = button('#mode', name);
    b.onclick = function () { send('INS_1_AUTO_' + i); };
    return b;
  });
  // The arrows step from the knob's actual position: ▲ clockwise, ▼ counter-clockwise.
  function step(n) { var i = state.mode; if (i == null || i + n < 0 || i + n > 8) return; send('INS_1_DISPLAY_' + (i + n)); }
  $('#cw').onclick = function () { step(1); };
  $('#ccw').onclick = function () { step(-1); };

  // The lamps: [name, source in screen.ins.lamps or '' = no data source (always off), colour].
  var LAMPS = {
    insLamps: [['ALERT', 'ALERT_INDEX', 'amber'], ['BATT', 'ON_BAT', 'amber'], ['WARN', 'WARN', 'red']],
    pmsLamps: [['CLB 1', 'PMS_CLIMB_1', 'amber'], ['CLB 2', 'PMS_CLIMB_2', 'amber'], ['CLB 3', '', 'amber'], ['DERATE', '', 'amber'], null, ['CLIMB', 'PMS_CLIMB', 'amber']],
    phases: [['CRUISE', 'PMS_CRUISE', 'amber'], ['DESCENT', 'PMS_DESCENT', 'amber']]
  };
  Object.keys(LAMPS).forEach(function (id) {
    LAMPS[id].forEach(function (l) {
      var el = document.createElement('div');
      if (!l) { el.className = 'plate'; el.textContent = 'PMS'; }
      else { el.className = 'lamp'; el.textContent = l[0]; el.dataset.lamp = l[1]; el.dataset.color = l[2]; }
      $('#' + id).appendChild(el);
    });
  });
  // The INS keypad (the H events logged while clicking in the cockpit, 2026-12-19).
  [['1', '1'], ['2', 'N 2'], ['3', '3'], ['4', 'W 4'], ['5', '5'], ['6', '6 E'], ['7', 'L 7'], ['8', '8 S'], ['9', '9 R'], ['HOLD', 'HOLD'], ['0', '0 DTK'], ['CLEAR', 'CLEAR']].forEach(function (k) {
    var key = k[0] === 'HOLD' ? 'INS_1_KEY_HOLD' : 'PAD_INS_1_KEY_' + k[0];
    var b = button('#insKeys', k[1].replace(/[A-Z]+/g, '<small>$&</small>'), key);
    if (k[0] === '1') b.innerHTML = '<svg viewBox="0 0 40 34" height="32" width="38" aria-label="1"><path d="M20 3L37 31H3Z" stroke="currentColor" stroke-width="2" fill="none"/><text x="20" y="26" text-anchor="middle" fill="currentColor" font-size="18">1</text></svg>';
    if (k[0] === 'CLEAR' || k[0] === 'HOLD') { b.className = 'word' + (k[0] === 'HOLD' ? ' green' : ''); b.textContent = k[0]; }
  });
  ['1 ABC', '2 DEF', '3 GHI', '4 JKL', '5 MNO', '6 PQR', '7 STU', '8 VWX', '9 YZ-', 'CLR', '0', 'SP'].forEach(function (k) {
    var p = k.split(' '), b = button('#pmsKeys', p[0] + (p[1] ? '<small>' + p[1] + '</small>' : ''), 'PAD_PMS_CPT_' + p[0]);
    if (p[0].length > 1) b.className = 'word';
  });
  for (var i = 1; i <= 6; i++) button('#lsk', '<span>→</span>', 'L' + i).setAttribute('aria-label', 'LSK ' + i);
  // Lamps in the keys: HOLD, TK CHG and INSERT are lit by the aircraft.
  var KEY_LAMPS = { HOLD_LIGHT: 'INS_1_KEY_HOLD', TK_CHG_LIGHT: 'INS_1_KEY_CHG', INSERT_LIGHT: 'INS_1_KEY_INSERT' };

  all('button[data-tk]').forEach(function (b) {
    b.onclick = function () {
      var k = b.dataset.tk;
      // The WPT wheel: reversed as in the aircraft, ▲ = lower number.
      if (k === 'WPT+' || k === 'WPT-') {
        if (state.wpt == null) return;
        var n = state.wpt + (k === 'WPT+' ? -1 : 1);
        if (n < 0 || n > 9) return;
        k = 'INS_1_WPT_' + n;
      }
      send(k);
    };
  });

  // The digit windows: 7-segment in SVG. "." = dot down, "'" = dot up.
  var PATHS = ['M3 2H21', 'M23 4V21', 'M23 25V42', 'M21 44H3', 'M1 42V25', 'M1 21V4', 'M3 23H21', 'M2 3L22 43'];
  var SEG = { '0': '012345', '1': '12', '2': '01643', '3': '01623', '4': '5612', '5': '05623', '6': '056423', '7': '012', '8': '0123456', '9': '012356', N: '12547', E: '05643', W: '12543', S: '05623', '-': '6' };
  function segmented(el, value) {
    var x = 0, out = '';
    for (var q = 0; q < value.length; q++) {
      var c = value[q];
      if (c === '.') { out += '<circle cx="' + (x - 6) + '" cy="50" r="2.5"/>'; continue; }
      if (c === "'") { out += '<circle cx="' + (x - 6) + '" cy="-2" r="2.5"/>'; continue; }
      var s = SEG[c] || '';
      for (var j = 0; j < s.length; j++) out += '<path d="' + PATHS[s[j]] + '" transform="translate(' + x + ' 0)" stroke="currentColor" stroke-width="3.3"/>';
      x += 37;
    }
    var html = '<svg viewBox="-4 -6 ' + Math.max(1, x - 3) + ' 61" fill="currentColor">' + out + '</svg>';
    if (el.innerHTML !== html) el.innerHTML = html;
  }
  // The decimal points #dot_1-6 in the aircraft: [window, after character no., "." down or "'" up] (measured 2026-12-19). [?]
  var DOTS = [['left', 1, "'"], ['left', 4, "'"], ['right', 2, "'"], ['right', 5, "'"], ['left', 3, '.'], ['right', 4, '.']];
  function withDots(win, text, dots) {
    var out = '';
    for (var q = 0; q < text.length; q++) {
      out += text[q];
      DOTS.forEach(function (d, n) { if (d[0] === win && d[1] === q && dots[n]) out += d[2]; });
    }
    return out;
  }
  // The PMS screen: 5x7 dot matrix in SVG (the prototype's font).
  var FONT = {
    A: '0e11111f111111', B: '1e11111e11111e', C: '0f10101010100f', D: '1e11111111111e', E: '1f10101e10101f', F: '1f10101e101010', G: '0f10101311110f',
    H: '1111111f111111', I: '0e04040404040e', J: '0702020212120c', K: '11121418141211', L: '1010101010101f', M: '111b1515111111', N: '11191513111111',
    O: '0e11111111110e', P: '1e11111e101010', Q: '0e11111115120d', R: '1e11111e141211', S: '0f10100e01011e', T: '1f040404040404', U: '1111111111110e',
    V: '11111111110a04', W: '1111111515150a', X: '11110a040a1111', Y: '11110a04040404', Z: '1f01020408101f',
    0: '0e11131519110e', 1: '040c040404040e', 2: '0e11010204081f', 3: '1e01010e01011e', 4: '02060a121f0202', 5: '1f10101e01011e', 6: '0e10101e11110e',
    7: '1f010204080808', 8: '0e11110e11110e', 9: '0e11110f01010e', '-': '0000001f000000', '/': '01010204081010', '.': '00000000000c0c', ':': '00040400040400', '+': '0004041f040400',
    '?': '0e110102040004', '*': '00150e1f0e1500', '(': '02040808080402', ')': '08040202020408', '<': '02040810080402', '>': '08040201020408', ',': '00000000000c08', '%': '18190204081303'
  };
  var pmsKey = '';
  function matrix(rows) {
    var key = JSON.stringify(rows);
    if (key === pmsKey) return;
    pmsKey = key;
    var cols = 17;
    rows.forEach(function (r) { cols = Math.max(cols, (r[0] + ' ' + r[1]).replace(/\s+$/, '').length); });
    $('#pmsScreen').setAttribute('aria-label', rows.map(function (r) { return r.join(' '); }).join(', '));
    $('#pmsScreen').innerHTML = rows.map(function (r) {
      var left = r[0], right = r[1], dots = '';
      var str = (left + Array(Math.max(1, cols - left.length - right.length) + 1).join(' ') + right).slice(0, cols);
      for (var j = 0; j < str.length; j++) {
        var g = FONT[str[j]]; if (!g) continue;
        for (var y = 0; y < 7; y++) for (var x = 0; x < 5; x++) if (parseInt(g.slice(y * 2, y * 2 + 2), 16) & (16 >> x)) dots += 'M' + (j * 6 + x) + ' ' + y + 'h.86v.86h-.86Z';
      }
      return '<svg viewBox="-.3 -1.6 ' + (cols * 6 - 0.4) + ' 10.1" fill="currentColor" aria-hidden="true"><path d="' + dots + '"/></svg>';
    }).join('');
  }

  function draw(s) {
    var ins = s.ins, pms = s.pms;
    if (pms) {
      // Underscores are padding in the aircraft's PMS text; here they become spaces.
      var clean = function (t) { return String(t || '').replace(/_/g, ' ').replace(/\s+$/, ''); };
      var rows = [[clean(pms.title), '']];
      for (var r = 0; r < 6; r++) rows.push([clean(pms.left[r]), clean(pms.right[r]).trim()]);
      matrix(rows);
    }
    if (!ins) return;
    state.mode = ins.mode; state.auto = ins.auto; state.wpt = ins.wpt;
    selectors.forEach(function (b, i) { b.setAttribute('aria-pressed', String(i === ins.mode)); });
    modeKeys.forEach(function (b, i) { b.setAttribute('aria-pressed', String(i === ins.auto)); });
    $('#cw').disabled = ins.mode == null || ins.mode >= 8;
    $('#ccw').disabled = ins.mode == null || ins.mode <= 0;
    $('#waypoint').textContent = ins.wpt == null ? '' : ins.wpt;
    all('.wheel button').forEach(function (b) {
      var up = b.dataset.tk === 'WPT+';
      b.disabled = ins.wpt == null || (up ? ins.wpt <= 0 : ins.wpt >= 9);
    });
    segmented($('#lat'), withDots('left', ins.left, ins.dots));
    segmented($('#lon'), withDots('right', ins.right, ins.dots));
    segmented($('#route'), ins.tk);
    all('[data-lamp]').forEach(function (el) { el.classList.toggle('on', !!el.dataset.lamp && !!ins.lamps[el.dataset.lamp]); });
    Object.keys(KEY_LAMPS).forEach(function (l) { var b = $('[data-tk="' + KEY_LAMPS[l] + '"]'); if (b) b.classList.toggle('lit', !!ins.lamps[l]); });
  }

  window.TriStar = {
    show: function (on) { root.classList.toggle('on', !!on); fit(); },
    draw: draw,
    status: function (text) { $('#feedback').textContent = text || ''; }
  };
})();
`;
