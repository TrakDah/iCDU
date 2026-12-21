// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * MSFS-Deck remote CDU: sends the WT 747-8 CDU screen to the server (http://127.0.0.1:8095).
 * Loaded by /JS/dataStorage.js in the same package, which has already queued the 747 CDU components (window.__msfscdu748q). Only reads the screen text; the keys go via input events.
 * Hooks the CDU component via msfs-sdk's window._pluginSystem (onComponentCreated) and the renderer's renderToDom.
 */
(function () {
  'use strict';
  // /api/sync (like the 737/787 scripts): the screen in (null = unchanged), keys to press out (CLR, see src/aircraft.js).
  var URL = 'http://127.0.0.1:8095/api/sync';
  var CDU_CLASSES = { B748Cdu: 1 };
  var cdus = [];
  var pauseUntil = 0;

  function sideOf(cdu) {
    var i = cdu && cdu.props && cdu.props.index;
    if (i == null && cdu) i = cdu.cduSideIndex;
    i = Number(i);
    return i === 2 ? 2 : i === 3 ? 3 : 1;
  }

  function snapshot(cdu) {
    var screen = cdu.fmcScreen, r = screen && screen.renderer;
    if (!r || !r.columnData) return null;
    var rowEls = r.rowElArr || [];
    var rows = [];
    for (var y = 0; y < r.columnData.length; y++) {
      var row = r.columnData[y] || [], cells = [];
      for (var x = 0; x < row.length; x++) {
        var c = row[x] || {};
        cells.push([c.content == null || c.content === '' ? ' ' : String(c.content), c.styles == null ? '' : String(c.styles)]);
      }
      var el = rowEls[y];
      rows.push({ cls: el && el.className ? String(el.className) : '', cells: cells });
    }
    var exec = false;
    try { exec = SimVar.GetSimVarValue('L:FMC_EXEC_ACTIVE', 'number') === 1; } catch (e) { }
    var power = true;
    try { if (cdu.__msfsdeckInstrument && cdu.__msfsdeckInstrument.isPowered !== undefined) power = !!cdu.__msfsdeckInstrument.isPowered; } catch (e) { }
    return { side: sideOf(cdu), exec: exec, power: power, rows: rows };
  }

  // At most one request at a time per CDU and at most ~20/s. If the server does not answer: wait 5 s (never block the instrument).
  function post(entry) {
    entry.timer = null;
    if (entry.busy || Date.now() < pauseUntil) { schedule(entry, 250); return; }
    var data = snapshot(entry.cdu);
    if (!data) return;
    var body = JSON.stringify(data), changed = body !== entry.last || Date.now() - entry.sentAt > 2000;
    entry.busy = true;
    var x = new XMLHttpRequest();
    x.open('POST', URL, true);
    x.setRequestHeader('Content-Type', 'text/plain');
    x.timeout = 1500;
    x.onload = function () {
      entry.busy = false;
      if (changed) { entry.last = body; entry.sentAt = Date.now(); }
      var list = [];
      try { list = JSON.parse(x.responseText) || []; } catch (e) { }
      // The H event B747_8_FMC_<n>_BTN_<key> to the instrument, the same path as the cockpit button.
      for (var i = 0; i < list.length; i++) {
        if (!list[i] || !list[i].h || !/^[A-Za-z0-9_]{1,24}$/.test(list[i].h)) continue;
        var inst = document.querySelector('wtb748-cdu');
        try { if (inst && inst.onInteractionEvent) inst.onInteractionEvent([entry.cdu.cduHEventPrefix ? entry.cdu.cduHEventPrefix + list[i].h : 'B747_8_FMC_' + data.side + '_BTN_' + list[i].h]); } catch (e) { }
      }
    };
    x.onerror = x.ontimeout = function () { entry.busy = false; pauseUntil = Date.now() + 5000; };
    try { x.send('{"v":4,"side":' + data.side + ',"screen":' + (changed ? body : 'null') + '}'); } catch (e) { entry.busy = false; pauseUntil = Date.now() + 5000; }
  }
  function schedule(entry, ms) { if (!entry.timer) entry.timer = setTimeout(function () { post(entry); }, ms); }

  function hook(cdu) {
    var entry = { cdu: cdu, timer: null, busy: false, last: '', sentAt: 0 };
    cdus.push(entry);
    // If the script loads after the CDU has been drawn: hook the renderer directly.
    var r0 = cdu.fmcScreen && cdu.fmcScreen.renderer;
    if (r0 && !r0.__msfsdeckHooked) {
      var orig0 = r0.renderToDom;
      r0.renderToDom = function () { var out = orig0.apply(this, arguments); schedule(entry, 50); return out; };
      r0.__msfsdeckHooked = true;
      schedule(entry, 250);
    }
    var origAfter = cdu.onAfterRender;
    cdu.onAfterRender = function () {
      var ret = origAfter ? origAfter.apply(this, arguments) : undefined;
      var r = cdu.fmcScreen && cdu.fmcScreen.renderer;
      if (r && !r.__msfsdeckHooked) {
        var origRender = r.renderToDom;
        r.renderToDom = function () {
          var out = origRender.apply(this, arguments);
          schedule(entry, 50);
          return out;
        };
        r.__msfsdeckHooked = true;
      }
      schedule(entry, 250);
      return ret;
    };
    console.log('[MSFS-Deck CDU] hooked', cdu.constructor.name, 'side', sideOf(cdu));
  }

  // Poll every 120 ms (an unchanged screen is sent as null) so that keys from the iPad arrive quickly.
  setInterval(function () { for (var i = 0; i < cdus.length; i++) schedule(cdus[i], 0); }, 120);

  var mine = {
    onComponentCreating: function () { return undefined; },
    onComponentCreated: function (instance) { if (instance && CDU_CLASSES[instance.constructor.name]) hook(instance); },
    onComponentRendered: function () { },
    onAfterRender: function () { }
  };
  var queued = window.__msfscdu748q;
  if (queued && queued.push) {
    // dataStorage.js already has a hook: take the queued CDUs and let new ones come straight here.
    for (var qi = 0; qi < queued.length; qi++) hook(queued[qi]);
    queued.length = 0;
    queued.push = function (i) { hook(i); return 0; };
  } else if (!window._pluginSystem) {
    window._pluginSystem = mine;
  } else {
    // Another package (e.g. LiM WebCDU) already has a hook: chain onto it.
    var prev = window._pluginSystem, prevCreated = prev.onComponentCreated;
    prev.onComponentCreated = function (instance) {
      if (prevCreated) prevCreated.apply(prev, arguments);
      mine.onComponentCreated(instance);
    };
  }
  console.log('[MSFS-Deck CDU] loaded');
})();
