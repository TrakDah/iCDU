// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * MSFS-CDU for the WT 737 MAX: reads the CDU text from the DOM (#fmc-container: 14 rows x 24 characters, last row =
 * scratchpad) and sends it to MSFS-CDU (POST /api/sync, same as the 787 script). The keys go as input
 * events directly from MSFS-CDU. Also reads the CJ4 FMC (same WT DOM), so the script clicks nothing. Loaded by /JS/dataStorage.js in the same package (the html file cannot be replaced).
 */
(function () {
  'use strict';
  if (window.__msfscdu737 >= 4) return;
  window.__msfscdu737 = 4;
  var BASE = 'http://127.0.0.1:8095';
  var pauseUntil = 0, last = {}, sentAt = {}, busy = {};

  function snapshot(sq, side) {
    var rows = [], rowEls = sq.querySelectorAll('#fmc-container .fmc-row');
    for (var y = 0; y < rowEls.length; y++) {
      var cells = [], ls = rowEls[y].querySelectorAll('.fmc-letter');
      for (var x = 0; x < ls.length; x++) {
        var t = ls[x].textContent;
        // box-s/m/e are present on the cells but not drawn in the 737 (no CSS for them, 2026-12-19): removed.
        cells.push([t === '' ? ' ' : t, String(ls[x].className).replace(/\bfmc-letter\b|\bbox-[sme]\b/g, '').trim()]);
      }
      rows.push({ cls: String(rowEls[y].className), cells: cells });
    }
    var exec = false;
    try { exec = SimVar.GetSimVarValue('L:FMC_EXEC_ACTIVE', 'number') === 1; } catch (e) { }
    var el = document.getElementById('Electricity');
    var power = !el || el.getAttribute('state') !== 'off';
    return { side: side, exec: exec, power: power, rows: rows };
  }

  function sync(side, sq) {
    if (busy[side] || Date.now() < pauseUntil) return;
    var body = JSON.stringify(snapshot(sq, side)), changed = body !== last[side] || Date.now() - (sentAt[side] || 0) > 2000;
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
      // CJ4: CLR only exists as an H event (CJ4_FMC_<side>_BTN_CLR); sent into the FMC instrument.
      for (var i = 0; i < list.length; i++) {
        var fmc = list[i] && list[i].h && document.querySelector('wt21-fmc');
        if (fmc && fmc.onInteractionEvent) { try { fmc.onInteractionEvent(['CJ4_FMC_' + side + '_BTN_' + list[i].h]); } catch (e) { } }
      }
      if (list.length) setTimeout(tick, 30);   // key just pressed: poll more often for a while
    };
    x.onerror = x.ontimeout = function () { busy[side] = false; pauseUntil = Date.now() + 3000; };
    try { x.send('{"v":4,"side":' + side + ',"screen":' + (changed ? body : 'null') + '}'); }
    catch (e) { busy[side] = false; pauseUntil = Date.now() + 3000; }
  }

  function tick() {
    // CJ4 (wt21-fmc): no .wt-square, the side is in the instrument's url (?Index=1/2). 15 rows.
    var fmc = document.querySelector('wt21-fmc');
    if (fmc) {
      var idx = /Index=(\d)/.exec(fmc.getAttribute('url') || '');
      sync(idx && idx[1] === '2' ? 2 : 1, document);
      return;
    }
    var sqs = document.querySelectorAll('.wt-square.CDU');
    for (var i = 0; i < sqs.length; i++) {
      var m = /\bCDU-(\d)\b/.exec(sqs[i].className);
      sync(m && m[1] === '2' ? 2 : 1, sqs[i]);
    }
  }
  setInterval(tick, 120);
})();
