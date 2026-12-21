// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * MSFS-CDU for the iniBuilds L-1011 TriStar: the captain's PMS and INS 1 live in the same HTML instrument (L1011_INS.html
 * ?Index=1). The script reads the PMS lines (#pms_title, #pms_left_n, #pms_right_n) and the INS windows (#left_n,
 * #right_n, #tk_n, the dots #dot_n, the lamps L:INS_1_*) and sends them to MSFS-CDU (POST /api/sync).
 * The keys come back as { h: '<event>' } and go into the instrument with onInteractionEvent, the same
 * path as the cockpit's own buttons (names logged while clicking in the cockpit, 2026-12-19). Loaded by Highlight.js.
 */
(function () {
  'use strict';
  if (window.__msfscdul1011 >= 3) return;
  window.__msfscdul1011 = 3;
  var BASE = 'http://127.0.0.1:8095', W = 24;
  var pauseUntil = 0, last = '', sentAt = 0, busy = false;
  var LAMPS = ['HOLD_LIGHT', 'KEY_HOLD_LIGHT', 'INSERT_LIGHT', 'TK_CHG_LIGHT', 'WARN', 'READY', 'ON_BAT', 'ALERT_INDEX', 'ALIGNMENT_STATUS'];
  // The PMS lamps are set by the instrument's PMS_lights() as L:INI_CPT_PMS_* (CLB 3, DERATE and PMS WARN have no source).
  var PMS_LAMPS = ['PMS_CLIMB', 'PMS_CLIMB_1', 'PMS_CLIMB_2', 'PMS_CRUISE', 'PMS_DESCENT'];

  function txt(id) { var e = document.getElementById(id); return e ? e.textContent.replace(/\u00a0/g, ' ') : ''; }
  function row(text) {
    var r = [], t = String(text || '');
    for (var i = 0; i < W; i++) r.push([t[i] || ' ', 'amber']);
    return r;
  }
  // PMS: title + 6 lines (left and right column on the same line). Line i ends up where LSK i sits (row 2i).
  function pmsRows() {
    var rows = [], blank = row('');
    rows.push(row(txt('pms_title')));
    for (var i = 1; i <= 6; i++) {
      var l = txt('pms_left_' + i).replace(/\s+$/, ''), r = txt('pms_right_' + i).trim();
      var line = l + (r ? Array(Math.max(1, W - l.length - r.length) + 1).join(' ') + r : '');
      rows.push(blank); rows.push(row(line));
    }
    rows.push(blank);
    return rows;
  }
  // The digit is only visible if its image stack has an active layer (the span keeps its text even when the window is dark).
  function digits(prefix, n) {
    var s = '';
    for (var i = 0; i < n; i++) {
      var st = document.getElementById(prefix + i + '_img');
      s += st && !st.querySelector('.active') ? ' ' : (txt(prefix + i) || ' ')[0];
    }
    return s;
  }
  function pms() {
    var l = [], r = [];
    for (var i = 1; i <= 6; i++) { l.push(txt('pms_left_' + i)); r.push(txt('pms_right_' + i)); }
    return { title: txt('pms_title'), left: l, right: r };
  }
  function ins() {
    var dots = [], lamps = {};
    for (var i = 1; i <= 6; i++) {
      var d = document.getElementById('dot_' + i), cs = d && getComputedStyle(d);
      dots.push(!!d && cs.display !== 'none' && cs.visibility !== 'hidden' && cs.opacity !== '0');
    }
    for (var k = 0; k < LAMPS.length; k++) {
      try { lamps[LAMPS[k]] = SimVar.GetSimVarValue('L:INS_1_' + LAMPS[k], 'number') || 0; } catch (e) { lamps[LAMPS[k]] = 0; }
    }
    for (var p = 0; p < PMS_LAMPS.length; p++) {
      try { lamps[PMS_LAMPS[p]] = SimVar.GetSimVarValue('L:INI_CPT_' + PMS_LAMPS[p], 'number') || 0; } catch (e) { lamps[PMS_LAMPS[p]] = 0; }
    }
    function lv(n) { try { return Math.round(SimVar.GetSimVarValue('L:INS_1_' + n, 'number')) || 0; } catch (e) { return 0; } }
    return { left: digits('left_', 6), right: digits('right_', 7), tk: digits('tk_', 2), dots: dots, lamps: lamps,
      mode: lv('ROTARY_MODE'), auto: lv('ROTARY_AUTO'), wpt: lv('ROTARY_WPT') };
  }
  function snapshot() {
    return { side: 1, exec: false, power: true, rows: pmsRows().map(function (r) { return { cls: '', cells: r }; }), ins: ins(), pms: pms() };
  }

  function press(h) {
    var el = document.querySelector('l1011-ins');
    if (el && el.onInteractionEvent) { try { el.onInteractionEvent([h]); } catch (e) { } }
  }

  function tick() {
    if (busy || Date.now() < pauseUntil || !document.getElementById('pms_container')) return;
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
    try { x.send('{"v":4,"l1011":3,"side":1,"screen":' + (changed ? body : 'null') + '}'); }
    catch (e) { busy = false; pauseUntil = Date.now() + 3000; }
  }
  // Only the captain's unit (Index=1): PMS CPT and INS 1.
  var me = document.querySelector('l1011-ins');
  if (me && /Index=1\b/.test(me.getAttribute('url') || '')) setInterval(tick, 120);
})();
