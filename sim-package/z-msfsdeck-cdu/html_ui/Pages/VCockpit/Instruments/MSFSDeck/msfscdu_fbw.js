// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * MSFS-CDU for the FlyByWire A32NX: reads the MCDU text from the DOM (#Mainframe: title, 6 x label/line, scratchpad)
 * and sends it as 14 rows x 24 characters to MSFS-CDU (POST /api/sync). The keys come back as
 * { h: 'A' } and are sent as the H event A320_Neo_CDU_1_BTN_<key> into the MCDU instrument (the same as the aircraft's
 * own keys). Loaded by /JS/dataStorage.js in the same package. Works without SimBridge.
 */
(function () {
  'use strict';
  if (window.__msfscdufbw >= 2) return;
  window.__msfscdufbw = 2;
  var BASE = 'http://127.0.0.1:8095', W = 24;
  var COLOR = /^(white|green|cyan|blue|amber|magenta|yellow|red|inop)$/;
  var pauseUntil = 0, last = '', sentAt = 0, busy = false;

  function hidden(el) { return el && el.style && el.style.opacity === '0'; }
  // The characters in a block, with colour and size from the nearest parent that has such a class.
  function cellsOf(block, small) {
    var out = [];
    (function walk(n, color, s) {
      if (n.nodeType === 3) {
        // FBW's font draws _ as a box (input field); on the iPad it becomes □.
        var t = n.nodeValue.replace(/\u00a0/g, ' ').replace(/_/g, '\u25a1');
        for (var i = 0; i < t.length; i++) out.push([t[i], color + (s ? ' s-text' : '')]);
        return;
      }
      if (n.nodeType !== 1 || hidden(n)) return;
      var cls = String(n.className || '').split(/\s+/), c = color, sm = s;
      for (var k = 0; k < cls.length; k++) {
        if (COLOR.test(cls[k])) c = cls[k];
        if (cls[k] === 's-text') sm = true;
        if (cls[k] === 'b-text') sm = false;
      }
      for (var j = 0; j < n.childNodes.length; j++) walk(n.childNodes[j], c, sm);
    })(block, 'white', small);
    return out;
  }
  function blank() { var r = []; for (var i = 0; i < W; i++) r.push([' ', 'white']); return r; }
  // Put a block's characters on the row; spaces do not overwrite what is already there.
  function put(row, cells, align) {
    var n = cells.length;
    while (n > 0 && cells[n - 1][0] === ' ' && align !== 'left') n--;
    var start = 0;
    if (align === 'right') start = W - n;
    else if (align === 'center') { var f = 0; while (f < n && cells[f][0] === ' ') f++; start = Math.floor((W - (n - f)) / 2) - f; }
    for (var i = 0; i < n; i++) {
      var x = start + i;
      if (x >= 0 && x < W && cells[i][0] !== ' ') row[x] = cells[i];
    }
  }
  function blocksRow(el, small) {
    var row = blank();
    ['left', 'right', 'center'].forEach(function (a) {
      var b = el.querySelector('.fmc-block.' + (el.classList.contains('label') ? 'label' : 'line') + '-' + a);
      if (b) put(row, cellsOf(b, small), a);
    });
    return row;
  }

  function snapshot() {
    var rows = [], head = blank();
    var title = document.getElementById('title');
    if (title) put(head, cellsOf(title, false), 'left');
    var pi = document.getElementById('page-info');
    if (pi && pi.textContent.trim()) put(head, cellsOf(pi, true), 'right');
    var ah = document.getElementById('arrow-horizontal');
    if (ah && !hidden(ah)) { var at = ah.textContent.replace(/\u00a0/g, ' ').trim(); if (at) head[pi && pi.textContent.trim() ? 18 : 22] = [at, 'white']; }
    rows.push(head);
    var labels = document.querySelectorAll('#Mainframe > .label'), lines = document.querySelectorAll('#Mainframe > .line');
    for (var i = 0; i < 6; i++) {
      rows.push(labels[i] ? blocksRow(labels[i], true) : blank());
      rows.push(lines[i] ? blocksRow(lines[i], false) : blank());
    }
    var sp = blank(), io = document.getElementById('in-out');
    if (io) put(sp, cellsOf(io, false), 'left');
    var av = document.getElementById('arrow-vertical');
    if (av && !hidden(av)) { var vt = av.textContent.replace(/\u00a0/g, ' ').trim(); if (vt) sp[W - 1] = [vt, 'white']; }
    rows.push(sp);
    var power = true;
    try { power = !!SimVar.GetSimVarValue('L:A32NX_ELEC_AC_ESS_SHED_BUS_IS_POWERED', 'number'); } catch (e) { }
    return { side: 1, exec: false, power: power, rows: rows.map(function (r) { return { cls: '', cells: r }; }) };
  }

  function press(h) {
    var m = document.querySelector('a32nx-mcdu');
    if (m && m.onInteractionEvent) { try { m.onInteractionEvent(['A320_Neo_CDU_1_BTN_' + h]); } catch (e) { } }
  }

  function tick() {
    if (busy || Date.now() < pauseUntil || !document.getElementById('Mainframe')) return;
    var body = JSON.stringify(snapshot()), changed = body !== last || Date.now() - sentAt > 2000;
    busy = true;
    var x = new XMLHttpRequest();
    x.open('POST', BASE + '/api/sync', true);
    x.setRequestHeader('Content-Type', 'text/plain');
    x.timeout = 1500;
    x.onload = function () {
      busy = false;
      if (changed) { last = body; sentAt = Date.now(); }
      var list = [];
      try { list = JSON.parse(x.responseText || '[]'); } catch (e) { }
      for (var i = 0; i < list.length; i++) if (list[i] && list[i].h) press(list[i].h);
      if (list.length) setTimeout(tick, 30);
    };
    x.onerror = x.ontimeout = function () { busy = false; pauseUntil = Date.now() + 3000; };
    try { x.send('{"v":4,"fbw":2,"side":1,"screen":' + (changed ? body : 'null') + '}'); }
    catch (e) { busy = false; pauseUntil = Date.now() + 3000; }
  }
  setInterval(tick, 120);
})();
