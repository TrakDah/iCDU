// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * MSFS-CDU for the WT 787 (WT78X: Asobo 787-10, HorizonSim 787-9): the CDU is drawn in the MFD, so the script is loaded by
 * Highlight.js (a shared file the MFD loads; wtb78x_mfd.html cannot be replaced) in all three MFDs and reads the CDU text directly from the DOM (.wt787-cdu, 13 rows x 38 characters
 * + scratchpad). Page keys and LSKs only exist as buttons on the screen: the script clicks them when MSFS-CDU
 * says so (POST /api/sync every ~120 ms: screen in, clicks out). Letters/digits/EXEC go via input events
 * from MSFS-CDU; CLR as an H event from here ({ h: 'CLR' }).
 * Side: MFD 1 = captain, MFD 2 = first officer, lower MFD (3): left pane = captain, right = first officer [?].
 */
(function () {
  'use strict';
  var VERSION = 4;   // v2: H events ({ h }); v3: /api/sync instead of /api/screen + long-poll /api/cmd; v4: { fast }
  if (window.__msfscdu787 >= VERSION) return;
  window.__msfscdu787 = VERSION;
  var BASE = 'http://127.0.0.1:8095';
  var pauseUntil = 0;
  var last = {}, sentAt = {}, busy = {};

  function txt(e) { return (e && e.textContent || '').replace(/\s+/g, ' ').trim(); }

  /** Visible CDUs in this MFD: { 1: el, 2: el }. */
  function cdus() {
    var out = {};
    var all = document.querySelectorAll('.wt787-cdu');
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      if (!el.offsetWidth) continue;
      var scr = el.closest('.wt787-mfd-screen'), pane = el.closest('.display-pane');
      var m = scr && /wt787-mfd-screen-(\d)/.exec(scr.className);
      var idx = m ? +m[1] : 3;
      var side = idx === 1 ? 1 : idx === 2 ? 2 : (pane && /display-pane-right/.test(pane.className) ? 2 : 1);
      if (!out[side]) out[side] = el;
    }
    return out;
  }

  function snapshot(el, side) {
    var rows = [], rowEls = el.querySelectorAll('.fmc-container .fmc-row, #fmc-container .fmc-row');
    for (var y = 0; y < rowEls.length; y++) {
      var cells = [], ls = rowEls[y].querySelectorAll('.fmc-letter');
      for (var x = 0; x < ls.length; x++) {
        var t = ls[x].textContent;
        cells.push([t === '' ? ' ' : t, String(ls[x].className).replace(/\bfmc-letter\b/, '').trim()]);
      }
      rows.push({ cls: String(rowEls[y].className), cells: cells });
    }
    var sp = txt(el.querySelector('.wt787-cdu-scratchpad')), w = rows.length && rows[0].cells.length || 38, spCells = [];
    for (var i = 0; i < w; i++) spCells.push([sp.charAt(i) || ' ', '']);
    rows.push({ cls: '', cells: spCells });
    var ind = el.querySelector('.wt787-cdu-page-buttons .wt787-cdu-button-indicator');
    var exec = !!(ind && String(ind.className).trim() !== 'wt787-cdu-button-indicator');
    return { side: side, exec: exec, power: true, rows: rows };
  }

  /** One short request per side: the screen (null if unchanged for < 2 s) in, buttons to click out. */
  function sync(side, el) {
    if (busy[side] || Date.now() < pauseUntil) return;
    var body = JSON.stringify(snapshot(el, side)), changed = body !== last[side] || Date.now() - (sentAt[side] || 0) > 2000;
    busy[side] = true;
    var x = new XMLHttpRequest();
    x.open('POST', BASE + '/api/sync', true);
    x.setRequestHeader('Content-Type', 'text/plain');
    x.timeout = 1500;
    x.onload = function () {
      busy[side] = false;
      if (changed) { last[side] = body; sentAt[side] = Date.now(); }
      var list = [];
      try { list = JSON.parse(x.responseText || '[]'); } catch (e) { }
      var cur = cdus()[side], fast = false;
      for (var i = 0; i < list.length; i++) {
        if (list[i].fast) fast = true;
        else if (cur) click(cur, list[i], side);
      }
      // After a key press (or click): poll every ~30 ms instead of 120, so the change shows at once.
      if (list.length) setTimeout(tick, 30);
    };
    x.onerror = x.ontimeout = function () { busy[side] = false; pauseUntil = Date.now() + 3000; };
    try { x.send('{"v":' + VERSION + ',"side":' + side + ',"screen":' + (changed ? body : 'null') + '}'); }
    catch (e) { busy[side] = false; pauseUntil = Date.now() + 3000; }
  }

  /** Click a button on the CDU screen: { lsk: 'L1'..'R6' } or { page: 'INITREF' }; or { h: 'CLR' } =
   * the H event AS01B_FMC_<side>_BTN_CLR to the instrument (the same path as the sim's own H events). */
  function click(el, cmd, side) {
    if (cmd.h) {
      var inst = document.querySelector('wtb78x-mfd');
      if (!inst || typeof inst.onInteractionEvent !== 'function' || !/^\w+$/.test(cmd.h)) return false;
      inst.onInteractionEvent(['AS01B_FMC_' + side + '_BTN_' + cmd.h]);
      return true;
    }
    var b = null;
    var m = cmd.lsk && /^([LR])([1-6])$/.exec(cmd.lsk);
    if (m) {
      var col = el.querySelector('.wt787-cdu-lsk-column-' + (m[1] === 'L' ? 'left' : 'right'));
      var lsk = col && col.querySelectorAll('.wt787-cdu-lsk')[+m[2] - 1];
      b = lsk && lsk.querySelector('.wt787-cdu-button');
    } else if (cmd.page) {
      var bs = el.querySelectorAll('.wt787-cdu-page-buttons .wt787-cdu-button');
      // The label is several <span>s without spaces ("INIT"+"REF"): compare without spaces.
      var want = cmd.page.replace(/ /g, '');
      for (var i = 0; i < bs.length && !b; i++) if (txt(bs[i]).replace(/ /g, '') === want) b = bs[i];
    }
    if (b) b.click();
    return !!b;
  }

  function tick() {
    var c = cdus();
    for (var side in c) sync(+side, c[side]);
  }
  setInterval(tick, 120);
  console.log('[MSFS-CDU 787] loaded');
})();
