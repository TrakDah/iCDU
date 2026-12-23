// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * iCDU for the FlyByWire A380X: the MFD (FMS 1 on the left, FMS 2 on the right, one instrument) is a touch and cursor page, so the
 * iPad shows a video of its popout and this script carries out what is tapped there. POST /api/sync asks for commands:
 *   { x, y }               a tap, as fractions of the MFD page (0..1): the same mouse events as a click in the cockpit
 *   { h: 'DIR', side: 1 }  a KCCU key: the H event A32NX_KCCU_L_DIR (side 2: _R_) to the instrument
 * Neither the PC's mouse nor its focus is used. Loaded by /JS/dataStorage.js in the same package.
 */
(function () {
  'use strict';
  var VERSION = 1;
  if (window.__msfscdua380 >= VERSION) return;
  window.__msfscdua380 = VERSION;
  var BASE = 'http://127.0.0.1:8095';
  var pauseUntil = 0, busy = false, fastUntil = 0;

  function tap(fx, fy) {
    if (!(fx >= 0 && fx < 1 && fy >= 0 && fy < 1)) return;
    var x = fx * window.innerWidth, y = fy * window.innerHeight, el = document.elementFromPoint(x, y);
    if (!el) return;
    ['mousemove', 'mousedown', 'mouseup', 'click'].forEach(function (type) {
      el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, view: window, clientX: x, clientY: y, button: 0, buttons: type === 'mousedown' ? 1 : 0 }));
    });
  }
  function key(name, side) {
    var mfd = document.querySelector('a380x-mfd');
    if (mfd && typeof mfd.onInteractionEvent === 'function' && /^[A-Z0-9]{1,12}$/.test(name)) mfd.onInteractionEvent(['A32NX_KCCU_' + (side === 2 ? 'R' : 'L') + '_' + name]);
  }
  function tick() {
    if (busy || Date.now() < pauseUntil) return;
    busy = true;
    var x = new XMLHttpRequest();
    x.open('POST', BASE + '/api/sync', true);
    x.setRequestHeader('Content-Type', 'text/plain');
    x.timeout = 1500;
    x.onload = function () {
      busy = false;
      var list = [];
      try { list = JSON.parse(x.responseText || '[]'); } catch (e) { }
      for (var i = 0; i < list.length; i++) {
        // One failing command must not stop the ones after it.
        try { if (list[i].h) key(String(list[i].h), list[i].side); else if (typeof list[i].x === 'number') tap(list[i].x, list[i].y); } catch (e) { }
      }
      if (list.length) fastUntil = Date.now() + 1500;
      if (Date.now() < fastUntil) setTimeout(tick, 30);
    };
    // iCDU is not running, or another aircraft is loaded there: try again a little later.
    x.onerror = x.ontimeout = function () { busy = false; pauseUntil = Date.now() + 3000; };
    try { x.send('{"v":' + VERSION + ',"touch":true,"side":1,"screen":null}'); }
    catch (e) { busy = false; pauseUntil = Date.now() + 3000; }
  }
  setInterval(tick, 120);
})();
