// SPDX-License-Identifier: GPL-3.0-or-later
// iCDU (MSFS-CDU): an independent implementation of the sim's /JS/dataStorage.js, written against the interface in
// docs/dataStorage-interface.md and tested against the original's behaviour (test/datastorage.test.mjs). The file replaces
// the sim's original (Globally Overriden Base Sim Files) so that iCDU's loader at the bottom is included.
// Contains no code from Asobo.

// The storage object: only when Coherent is attached; in an iframe it lives on the top window.
function GetDataStorage() {
    if (!Coherent.isAttached) return null;
    return window.frameElement ? window.top["datastorage"] : datastorage;
}

// Calls a method on the storage. No storage or an error gives null, never an exception.
function iCduStorageCall(method, args) {
    try {
        var store = GetDataStorage();
        return store ? store[method].apply(store, args) : null;
    } catch (e) {
        return null;
    }
}

function GetStoredData(_key) { return iCduStorageCall("getData", [_key]); }
function SetStoredData(_key, _data) { return iCduStorageCall("setData", [_key, _data]); }
function DeleteStoredData(_key) { return iCduStorageCall("deleteData", [_key]); }
function SearchStoredData(_key) { return iCduStorageCall("searchData", [_key]); }

// The storage is ready: tell the document.
function OnDataStorageReady() {
    if (window.document) window.document.dispatchEvent(new Event("dataStorageReady"));
}

RegisterViewListener("JS_LISTENER_DATASTORAGE", OnDataStorageReady);
if (typeof checkAutoload === "function") checkAutoload();

// --- MSFS-CDU -------------------------------------------------------------------------------------------
// The WT 737 MAX CDU html lives in a streamed package that wins over Community (tested 2026-12-19), so we cannot
// replace wtb38m_cdu.html. The CDU does, however, load this shared file (fs-base): above is our own
// implementation of the file's interface; below, our script is loaded in instruments that show a 737 CDU, CJ4 FMC, FBW A32NX MCDU, FBW A380X MFD or
// the WT 787 MFD (checked for 60 s). The 747-8 CDU also loads the file, before CDU.js: the hook for
// B748Cdu is then registered at once (the component is created shortly after) and msfsdeck_cdu_export.js takes over the queue. So neither a
// custom wtb748_cdu.html nor Highlight.js is needed for the 787 (sprint 01, IC-02: fewer Asobo/WT files).
(function () {
  if (typeof document === 'undefined') return;
  var DIR = '/Pages/VCockpit/Instruments/MSFSDeck/';
  function load(f) { var s = document.createElement('script'); s.src = DIR + f; document.head.appendChild(s); }
  if (document.getElementById('WTB748_CDU') && !window.__msfscdu748q) {
    var q = window.__msfscdu748q = [];
    var mine = {
      onComponentCreating: function () { return undefined; },
      onComponentCreated: function (i) { if (i && i.constructor && i.constructor.name === 'B748Cdu') q.push(i); },
      onComponentRendered: function () { },
      onAfterRender: function () { }
    };
    if (!window._pluginSystem) window._pluginSystem = mine;
    else {
      var prev = window._pluginSystem, prevCreated = prev.onComponentCreated;
      prev.onComponentCreated = function (i) { if (prevCreated) prevCreated.apply(prev, arguments); mine.onComponentCreated(i); };
    }
    load('msfsdeck_cdu_export.js');
    return;
  }
  var tries = 0;
  var t = setInterval(function () {
    if (++tries > 30) { clearInterval(t); return; }
    if (document.querySelector('.wt787-mfd-screen')) {
      clearInterval(t);
      if (!(window.__msfscdu787 >= 4)) load('msfscdu_787.js');
      return;
    }
    if (document.querySelector('a380x-mfd')) {
      clearInterval(t);
      if (!(window.__msfscdua380 >= 1)) load('msfscdu_a380.js');
      return;
    }
    if (!document.querySelector('wtb38m-cdu, wt21-fmc, a32nx-mcdu') || window.__msfscdu737 >= 4 || window.__msfscdufbw >= 2) return;
    clearInterval(t);
    load(document.querySelector('a32nx-mcdu') ? 'msfscdu_fbw.js' : 'msfscdu_737.js');
  }, 2000);
})();
