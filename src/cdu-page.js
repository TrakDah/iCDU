// SPDX-License-Identifier: GPL-3.0-or-later
// Remote CDU: the web page the iPad shows (one file, no external resources). See src/cdu-server.js.
import { TRISTAR_CSS, TRISTAR_HTML, TRISTAR_JS } from './tristar-page.js';
import { BOEING_CSS, BOEING_HTML, BOEING_JS } from './boeing-page.js';
import { A380_CSS, A380_JS } from './a380-page.js';

export const CDU_PAGE = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black">
<meta name="apple-mobile-web-app-title" content="iCDU">
<title>iCDU</title>
<style>
  :root { --bezel:#2b2d30; --key:#3a3d41; --key-hi:#4a4e53; --lbl:#e8e8e8; --scr:#05070a; }
  * { box-sizing:border-box; -webkit-tap-highlight-color:transparent; -webkit-user-select:none; user-select:none; }
  html,body { margin:0; height:100%; background:#111; color:var(--lbl); font-family:-apple-system,Helvetica,Arial,sans-serif; touch-action:manipulation; overflow:hidden; }
  #cdu { height:100%; max-width:820px; margin:0 auto; padding:0 10px max(8px,env(safe-area-inset-bottom));   /* the bar covers the top edge */
         display:flex; flex-direction:column; gap:1.2svh; background:var(--bezel); }
  /* Screen area ~20 % smaller so that the keys have room to grow. */
  #top { display:grid; grid-template-columns:9% 1fr 9%; gap:1.5%; flex:0 0 auto; width:80%; margin:0 auto; }
  /* The line select keys sit in the same 14-row grid as the screen: each key covers the label + data row (rows 2-13). */
  /* minmax(0,1fr): the row height must never follow the content. Otherwise Safari could recalculate the height when a key
     was pressed or the text changed, and the whole screen jumped (seen on video from the iPad, 2026-12-19). */
  .lsk { display:grid; grid-template-rows:repeat(14,minmax(0,1fr)); padding:1.5svh 0; }
  /* Each line select key is centred on its data row (rows 2, 4 ... 12), as on the real CDU. */
  .lsk button { align-self:center; height:170%; }
  #screen { background:var(--scr); border-radius:6px; padding:1.5svh 1.2vw; font-family:"Courier New",Menlo,monospace; font-weight:bold;
            display:grid; grid-template-rows:repeat(14,minmax(0,1fr)); aspect-ratio:1.16; position:relative; overflow:hidden; min-height:0; }
  .row { display:grid; grid-template-columns:repeat(24,1fr); align-items:end; font-size:min(3.7vw,2.7svh); line-height:1; white-space:pre; }
  .row span { text-align:center; }
  .s { font-size:72%; }
  .white{color:#f2f2f2} .green{color:#3fe45a} .cyan{color:#3fd8f2} .magenta{color:#f05cf0} .amber{color:#ffb000} .yellow{color:#f4e64a} .red{color:#ff4a4a} .grey{color:#8a8a8a}
  .inv { background:currentColor; } .inv > i { color:#000; font-style:normal; }
  /* 787: input field (grey box as in the aircraft). */
  .box { background:#4a4e55; box-shadow:1px 0 0 #4a4e55; } .bs { border-radius:3px 0 0 3px; } .be { border-radius:0 3px 3px 0; } .bs.be { border-radius:3px; }
  #overlay.wait { color:#7a8a8a; font-size:13px; letter-spacing:.04em; }
  #overlay { position:absolute; inset:0; z-index:1; background:var(--scr); border-radius:6px; display:flex; align-items:center; justify-content:center; text-align:center; white-space:pre-line; color:#9aa; font-family:-apple-system,Helvetica,sans-serif; font-weight:normal; font-size:15px; padding:10%; }
  /* An aircraft without a profile: only the bar and a dark CDU screen with INOP (24 characters wide, as on a CDU), no keys. */
  #cdu.inop #top { width:100%; flex:1 1 auto; grid-template-columns:1fr; min-height:0; }
  #cdu.inop #screen { aspect-ratio:auto; }
  #cdu.inop .lsk, #cdu.inop #keys { display:none; }
  #cdu.inop #overlay { color:#f2f2f2; font:700 min(6vw,8svh,49px)/1.35 "Courier New",Menlo,monospace; letter-spacing:0; padding:0; }
  #inop { white-space:pre; }
  #mid { display:flex; align-items:center; gap:2%; }
  #exec-light { width:10%; height:1.1svh; min-height:6px; border-radius:3px; background:#333; margin-left:auto; }
  #exec-light.on { background:#6cf06c; box-shadow:0 0 8px #6cf06c; }
  /* The keyboards (Boeing/Airbus): 18 narrow columns. Page keys 3 wide, letters/digits 2 wide,
     the digits on the left under MENU/NAV RAD/PREV/NEXT, the letters A-Z + SP DEL / CLR on the right. */
  #keys { flex:1 1 auto; display:grid; grid-template-columns:repeat(18,1fr); gap:0.8svh 0.6%; min-height:0; }
  button { background:var(--key); color:#f0c878; border:0; border-radius:7px; font:600 clamp(11px,1.9svh,18px)/1.05 -apple-system,Helvetica,sans-serif;
           box-shadow:0 2px 0 #18191b, inset 0 0 0 1px #50545a; padding:0; touch-action:manipulation; }
  button.down { background:var(--key-hi); box-shadow:inset 0 0 0 1px #50545a; }
  .lsk button { color:var(--lbl); }
  button.fn { font-size:clamp(10px,1.7svh,17px); }
  button.enter { writing-mode:vertical-rl; text-orientation:upright; letter-spacing:-0.15em; font-size:clamp(12px,2.1svh,21px); width:70%; justify-self:center; }
  button.alpha { font-size:clamp(16px,3.2svh,32px); font-weight:500; }
  /* Only the Airbus page's ring (span); the Boeing panel's keys also have the class compass. */
  span.compass { display:inline-flex; align-items:center; justify-content:center; width:1.45em; height:1.45em;
             border:0.09em solid currentColor; border-radius:50%; font-size:0.8em; pointer-events:none; }
  button.arrow { font-size:clamp(16px,3svh,30px); }
  /* Safari: vh changes when the address bar is shown/hidden (the whole page rescaled on a press); svh is fixed. */
  /* Video screen (A320): larger screen, and the line select keys are centred on the data rows in the image (alignLsk in the script). */
  #cdu.video #top { width:94%; grid-template-columns:8% 1fr 8%; }
  #cdu.video #screen { padding:0; aspect-ratio:1.12; }
  #cdu.video .lsk { padding:0; }
  /* A310: the 1990s MCDU: grey-blue panel, dark square function keys,
     round letters and digits with light grey text. */
  #cdu.kb-a310 { background:#3a414b; }
  #cdu.kb-a310 button { background:#262b31; color:#c9ced6; font-weight:500; border-radius:3px;
                        box-shadow:0 2px 0 #15181c, inset 0 0 0 1px #4b525c; }
  #cdu.kb-a310 button.alpha, #cdu.kb-a310 button.num { border-radius:50%; aspect-ratio:1; justify-self:center; height:100%; max-width:100%; }
  #cdu.kb-a310 button.down { background:#3b424b; }
  #cdu.kb-a310 [data-key="CLR"] { font-size:clamp(11px,1.9svh,19px); }   /* CLR fits in the round key */
  #video { position:absolute; inset:0; width:100%; height:100%; object-fit:contain; display:none; background:#000; border-radius:6px; }
  /* The product bar at the top (all aircraft here; Select and Hide only for the video aircraft, iniBuilds), following the iCDU-Select-Hide-A5 prototype (2026-12-21): the logo
     "iCDU", Select and Hide as icon buttons and the connection on the right. The colour shows the state (white = off,
     teal = on), the icon shows what the next press does. */
  #prodbar { display:flex; flex:0 0 auto; align-items:center; gap:8px; padding:calc(10px + env(safe-area-inset-top)) 12px 10px; margin:0 -10px 8px; border-bottom:2px solid #34393e; background:#0b0e11; }
  #cdu:not(.video) #lockbtn, #cdu:not(.video) #hidebtn { display:none; }
  #prodbar .logo { height:18px; width:auto; margin-right:12px; flex-shrink:0; display:block; }
  #prodbar button { touch-action:manipulation; cursor:pointer; background:#252b32; border:1px solid #515b63; border-radius:6px; color:#e2e7ec;
    width:52px; height:46px; padding:0; display:grid; place-items:center; flex-shrink:0; box-shadow:none; }
  #prodbar button svg { width:26px; height:26px; }
  #prodbar button:active { transform:translateY(1px); }
  #prodbar .proflink { flex-shrink:0; width:52px; height:46px; display:grid; place-items:center; color:#e2e7ec; background:#252b32; border:1px solid #515b63; border-radius:6px; }
  #prodbar button:focus-visible { outline:2px solid #fff; }
  #prodbar button[data-active=true] { color:#87eeee; background:#173c42; border-color:#55cacc; }
  #prodbar button:disabled { opacity:.4; }
  /* Amber button in the bar (design 2026-12-22), only when a popout is outside the computer's screens. The Boeing and
     TriStar panels have a bar of their own: there it takes the place of the connection text, in two lines. */
  .offbtn2 { display:none !important; }
  .off .offbtn2 { display:flex !important; flex-direction:column; align-items:center; justify-content:center; gap:4px; min-width:0 !important; height:46px; margin-left:auto; padding:0 8px !important; border-radius:6px; background:#1f1608 !important; border:1px solid #b87412 !important; color:#ffb000 !important; box-shadow:none; font:400 11px/1 Menlo,Consolas,"Courier New",monospace !important; white-space:nowrap; cursor:pointer; touch-action:manipulation; }
  .offbtn2 b { margin:0 !important; font-size:13px !important; font-weight:700; color:#ffb000 !important; letter-spacing:0 !important; }
  .off #conn2, .off #feedback { display:none; }
  #boeing .off .proflink, #tristar .off .proflink { margin-left:0; }
  #prodbar #offbtn { display:none; flex-shrink:0; width:auto; padding:0 12px; align-items:center; gap:12px; background:#1f1608; border:1px solid #b87412; color:#ffb000; box-shadow:none; font:400 12px/1 Menlo,Consolas,"Courier New",monospace; letter-spacing:.05em; white-space:nowrap; }
  #prodbar #offbtn b { font-size:16px; font-weight:700; }
  #prodbar.off #offbtn { display:flex; }
  @media (max-width:700px) { #prodbar.off #conn3 { display:none; } #prodbar.off #offbtn { margin-left:auto; } }
  @media (max-width:430px) { #prodbar #offbtn { flex-direction:column; justify-content:center; gap:5px; padding:0 7px; font-size:9px; letter-spacing:0; } #prodbar #offbtn b { font-size:12px; } }
  #conn3 { margin-left:auto; flex:1; min-width:0; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; font-size:13px; color:#aeb8bf; text-align:right; }
  @media (max-width:430px) { #prodbar { padding:calc(9px + env(safe-area-inset-top)) 7px 9px; } #prodbar .logo { margin-right:0; } #conn3 { font-size:11px; } }
  button.num { font-size:clamp(16px,3.2svh,32px); font-weight:500; border-radius:50%; aspect-ratio:1; justify-self:center; height:100%; max-width:100%; }
  button.num[data-key="PLUSMINUS"] { font-size:clamp(14px,2.6svh,27px); white-space:nowrap; }   /* +/- fits in the round key */
${TRISTAR_CSS}
${BOEING_CSS}
${A380_CSS}
</style>
</head>
<body>
<div id="cdu">
  <nav id="prodbar" aria-label="iCDU"><svg class="logo" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 685 157" role="img" aria-label="iCDU"><g fill="#FCFCFF"><g fill="#70EDF0"><rect width="49" height="33" rx="3"/><rect y="46" width="49" height="111" rx="3"/></g><path d="M273 56h-50V46c0-6-3-9-10-9h-79c-7 0-10 3-10 10v61c0 7 3 10 10 10h79c7 0 10-3 10-9v-6h50v16c0 23-19 38-42 38H117c-24 0-42-16-42-39V39C75 16 93 0 117 0h114c23 0 42 16 42 39z"/><path fill-rule="evenodd" d="M289 0h139c29 0 51 20 51 46v65c0 26-22 46-51 46H289zM338 38v80h71c13 0 21-8 21-21V59c0-13-8-21-21-21z"/><path d="M493 0h48v108c0 7 4 10 11 10h73c7 0 11-3 11-10V0h49v117c0 24-19 40-43 40H536c-24 0-43-16-43-40z"/></g></svg><button id="lockbtn" disabled></button><button id="hidebtn" disabled></button><button id="offbtn"></button><span id="conn3"></span><a class="proflink" href="/profiles" aria-label="Aircraft profiles (settings)" title="Aircraft profiles"><svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><g fill="currentColor"><rect x="10.4" y="1.6" width="3.2" height="4.6" rx=".6" transform="rotate(0 12 12)"/><rect x="10.4" y="1.6" width="3.2" height="4.6" rx=".6" transform="rotate(45 12 12)"/><rect x="10.4" y="1.6" width="3.2" height="4.6" rx=".6" transform="rotate(90 12 12)"/><rect x="10.4" y="1.6" width="3.2" height="4.6" rx=".6" transform="rotate(135 12 12)"/><rect x="10.4" y="1.6" width="3.2" height="4.6" rx=".6" transform="rotate(180 12 12)"/><rect x="10.4" y="1.6" width="3.2" height="4.6" rx=".6" transform="rotate(225 12 12)"/><rect x="10.4" y="1.6" width="3.2" height="4.6" rx=".6" transform="rotate(270 12 12)"/><rect x="10.4" y="1.6" width="3.2" height="4.6" rx=".6" transform="rotate(315 12 12)"/></g><circle cx="12" cy="12" r="5.6" fill="none" stroke="currentColor" stroke-width="3.4"/></svg></a></nav>
  <div id="top">
    <div class="lsk" id="lskL"></div>
    <div id="screen"><img id="video" alt=""><div id="overlay">Connecting…</div></div>
    <div class="lsk" id="lskR"></div>
  </div>
  <div id="mid"><div id="exec-light" title="EXEC"></div></div>
  <div id="keys"></div>
</div>
${TRISTAR_HTML}
${BOEING_HTML}
<script>${TRISTAR_JS}</script>
<script>${BOEING_JS}</script>
<script>${A380_JS}</script>
<script>
(function () {
  var ROWS = 14, COLS = 24, drawnCols = 24, rowHtml = [];
  var lskL = document.getElementById('lskL'), lskR = document.getElementById('lskR');
  var screen = document.getElementById('screen'), overlay = document.getElementById('overlay');
  var video = document.getElementById('video'), keys = document.getElementById('keys'), execLight = document.getElementById('exec-light');

  var conn3 = document.getElementById('conn3'), hidebtn = document.getElementById('hidebtn'), lockbtn = document.getElementById('lockbtn');
  var hidden = false, locked = false;
  // Lock/Unlock and Hide/Reveal (IC-03, 2026-12-21). Unlocked, iCDU follows the most recently popped-out window and never
  // touches it. Lock binds to the current window. Hide parks it off screen and locks; Reveal puts it
  // back and keeps the lock; Unlock puts it back and releases. The state lives in the server.
  function popout(q) { fetch('/api/popout?' + q, { method: 'POST' }).catch(function () {}); }
  // The icons from the iCDU-Select-Hide-A5 prototype (2026-12-21), unchanged; they inherit the text colour.
  var ICONS = {
    select: '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7" aria-hidden="true"><path d="M20.5 10V5a1.5 1.5 0 0 0-1.5-1.5H4A1.5 1.5 0 0 0 2.5 5v12A1.5 1.5 0 0 0 4 18.5h6M3 7.5h17"/><path d="m11.5 11 10 4-4.1 1.9-1.8 4.6Z" fill="currentColor" stroke-width="1.25"/></svg>',
    release: '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7" aria-hidden="true"><path d="M20.5 10V5a1.5 1.5 0 0 0-1.5-1.5H4A1.5 1.5 0 0 0 2.5 5v12A1.5 1.5 0 0 0 4 18.5h6M3 7.5h17"/><circle cx="17.4" cy="16.9" r="4.65"/><path d="M15.3 16.9h4.2"/></svg>',
    show: '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7" aria-hidden="true"><path d="M1.5 12q4.1-7 10.5-7t10.5 7Q18.4 19 12 19T1.5 12Z"/><circle cx="12" cy="12" r="3.1"/></svg>',
    hide: '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7" aria-hidden="true"><path d="M3 3l18 18M6.1 6.9A16 16 0 0 0 1.5 12Q5.6 19 12 19q2.1 0 4.1-.98M9.8 5.25A11 11 0 0 1 12 5q6.4 0 10.5 7a17 17 0 0 1-3.1 3.95M9.8 9.8a3.1 3.1 0 0 0 4.4 4.4"/></svg>'
  };
  function setIcon(b, icon, active, title) {
    if (b.dataset.icon !== icon) { b.innerHTML = ICONS[icon]; b.dataset.icon = icon; }
    b.dataset.active = String(active); b.title = title; b.setAttribute('aria-label', title);
  }
  setIcon(lockbtn, 'select', false, 'Select window: keep showing this window, ignore all other popouts and size it to the MCDU');
  setIcon(hidebtn, 'hide', false, 'Hide on computer: move this window off your screen (iCDU still shows it; also selects it)');
  lockbtn.onclick = function () { lockbtn.disabled = true; popout('lock=' + (locked ? '0' : '1')); };
  hidebtn.onclick = function () { hidebtn.disabled = true; popout('hide=' + (hidden ? '0' : '1')); };
  // MSFS can open a new popout where the hidden MCDU is, outside every screen. Nothing is moved until the button is tapped.
  // One button in each bar: the common one, Boeing's and the TriStar's.
  var offbtns = [].slice.call(document.querySelectorAll('#offbtn, .offbtn2'));
  function setOff(n) {
    offbtns.forEach(function (b) {
      b.parentNode.classList.toggle('off', n > 0);
      b.innerHTML = '<span>' + (n > 1 ? n + ' WINDOWS' : 'WINDOW') + ' OFF SCREEN</span><b>SHOW ON PC ›</b>';
    });
  }
  offbtns.forEach(function (b) { b.onclick = function () { setOff(0); popout('show=1'); }; });
  function setConn(t) { conn3.textContent = t; if (window.TriStar) window.TriStar.status(t); if (window.BoeingCDU) window.BoeingCDU.status(t); }
  function btn(parent, key, label, cls) {
    var b = document.createElement('button');
    b.textContent = label; b.dataset.key = key; if (cls) b.className = cls;
    // N, E, S, W have a ring around the letter, as on real CDU keyboards.
    if (cls === 'alpha' && /^[NESW]$/.test(key)) b.innerHTML = '<span class="compass">' + label + '</span>';
    parent.appendChild(b); return b;
  }
  for (var i = 1; i <= 6; i++) {
    btn(lskL, 'L' + i, '—').style.gridRow = String(2 * i + 1);   // the data row (0-13: row 2i)
    btn(lskR, 'R' + i, '—').style.gridRow = String(2 * i + 1);
  }

  // Keyboard per aircraft type (status.keyboard). [row, column, width] in a grid of 18 columns.
  function place(key, label, cls, row, col, span) {
    var b = btn(keys, key, label, cls);
    b.style.gridRow = String(row); b.style.gridColumn = col + ' / span ' + span;
    if (label.indexOf(' ') > 0 && /^fn\b/.test(cls || '')) b.innerHTML = label.replace(' ', '<br>');
    return b;
  }
  var KEYBOARDS = {
    // As on the 747-8 CDU: page keys, digits on the left, A-Z + SP DEL / CLR on the right.
    boeing: function () {
      keys.style.gridTemplateRows = 'repeat(8,1fr)';
      [['INIT','INIT REF'],['RTE','RTE'],['DEPARR','DEP ARR'],['ATC','ATC'],['VNAV','VNAV']]
        .forEach(function (k, i) { place(k[0], k[1], 'fn', 1, 1 + 3 * i, 3); });
      [['FIX','FIX'],['LEGS','LEGS'],['HOLD','HOLD'],['FMCCOMM','FMC COMM'],['PROG','PROG']]
        .forEach(function (k, i) { place(k[0], k[1], 'fn', 2, 1 + 3 * i, 3); });
      place('EXEC', 'EXEC', 'fn', 2, 16, 3);
      place('MENU', 'MENU', 'fn', 3, 1, 3); place('NAVRAD', 'NAV RAD', 'fn', 3, 4, 3);
      place('PREVPAGE', 'PREV PAGE', 'fn', 4, 1, 3); place('NEXTPAGE', 'NEXT PAGE', 'fn', 4, 4, 3);
      letters(3, ['SP','SP'], ['DEL','DEL'], ['DIV','/'], ['CLR','CLR']);
      digits(5);
    },
    // As on the 737 MAX CDU: like the 747 but N1 LIMIT instead of NAV RAD.
    b737: function () {
      KEYBOARDS.boeing();
      var nr = keys.querySelector('[data-key="NAVRAD"]');
      nr.dataset.key = 'N1LIMIT'; nr.innerHTML = 'N1<br>LIMIT';
    },
    // As on the 787 CDU: ALTN instead of ATC, no MENU; OFST/RTA missing (inop in the aircraft).
    b787: function () {
      keys.style.gridTemplateRows = 'repeat(8,1fr)';
      [['INIT','INIT REF'],['RTE','RTE'],['DEPARR','DEP ARR'],['ALTN','ALTN'],['VNAV','VNAV']]
        .forEach(function (k, i) { place(k[0], k[1], 'fn', 1, 1 + 3 * i, 3); });
      [['FIX','FIX'],['LEGS','LEGS'],['HOLD','HOLD'],['FMCCOMM','FMC COMM'],['PROG','PROG']]
        .forEach(function (k, i) { place(k[0], k[1], 'fn', 2, 1 + 3 * i, 3); });
      place('EXEC', 'EXEC', 'fn', 2, 16, 3);
      place('NAVRAD', 'NAV RAD', 'fn', 3, 1, 3);
      place('PREVPAGE', 'PREV PAGE', 'fn', 4, 1, 3); place('NEXTPAGE', 'NEXT PAGE', 'fn', 4, 4, 3);
      letters(3, ['SP','SP'], ['DEL','DEL'], ['DIV','/'], ['CLR','CLR']);
      digits(5);
      // ENTER: tall key to the right of the digits, as in the 787.
      var en = btn(keys, 'ENTER', 'ENTER', 'fn enter');
      en.style.gridRow = '5 / span 3'; en.style.gridColumn = '7 / span 2';
    },
    // PMDG 737 NG and 777: only shown by the Boeing panel (src/boeing-page.js).
    b737ng: function () {},
    b777: function () {},
    // The A310 MCDU, as in the aircraft: 1990s style with round keys (CSS kb-a310).
    a310: function () {
      keys.style.gridTemplateRows = 'repeat(8,1fr)';
      [['DIR','DIR'],['MODE','MODE'],['TACT','TACT MODE'],['INIT','INIT'],['REF','REF']]
        .forEach(function (k, i) { place(k[0], k[1], 'fn', 1, 1 + 3 * i, 3); });
      [['FPLN','F-PLN',1],['TOAPPR','TO/ APPR',4],['SEC','SEC F-PLN',10],['MENU','MENU',13],['ENGOUT','ENG OUT',16]]
        .forEach(function (k) { place(k[0], k[1], 'fn', 2, k[2], 3); });
      place('PROG', 'PROG', 'fn', 3, 1, 3); place('UP', '↑', 'fn arrow', 3, 4, 3);
      place('NEXT', 'NEXT PAGE', 'fn', 4, 1, 3); place('DOWN', '↓', 'fn arrow', 4, 4, 3);
      letters(3, ['MINUS','−'], ['PLUS','+'], ['DIV','/'], ['CLR','CLR']);
      [['1','1'],['2','2'],['3','3'],['4','4'],['5','5'],['6','6'],['7','7'],['8','8'],['9','9'],null,['0','0'],['DOT','.']]
        .forEach(function (k, i) { if (k) place(k[0], k[1], 'num', 5 + Math.floor(i / 3), 1 + 2 * (i % 3), 2); });
    },
    // CJ4 (WT): the page keys in the aircraft's order, letters/digits as Boeing.
    cj4: function () {
      keys.style.gridTemplateRows = 'repeat(8,1fr)';
      [['DIR','DIR'],['FPLN','FPLN'],['LEGS','LEGS'],['DEPARR','DEP ARR'],['PERF','PERF'],['MFDMENU','DSPL MENU']]
        .forEach(function (k, i) { place(k[0], k[1], 'fn', 1, 1 + 3 * i, 3); });
      [['MFDADV','MFD ADV'],['MFDDATA','MFD DATA'],['IDX','IDX'],['TUN','TUN'],['MSG','MSG'],['EXEC','EXEC']]
        .forEach(function (k, i) { place(k[0], k[1], 'fn', 2, 1 + 3 * i, 3); });
      // PREV/NEXT below the other keys on the left, as on the other aircraft.
      place('PREVPAGE', 'PREV', 'fn', 3, 1, 3); place('NEXTPAGE', 'NEXT', 'fn', 3, 4, 3);
      letters(3, ['SP','SP'], ['DIV','/'], ['CLR','CLR DEL'], null);   // CLR: short = CLR, long = DEL
      digits(4);
    },
    // FlyByWire A380X: the KCCU (page keys, QWERTY and number pad); the MFD itself is tapped. Where each key goes: src/a380-page.js.
    a380: function () {
      keys.style.gridTemplateRows = '';
      var add = function (k, label, cls) { var b = place(k, label, cls, 1, 1, 1); b.style.gridRow = b.style.gridColumn = ''; b.style.gridArea = 'k' + k; };
      [['ESC','ESC'],['DIR','DIR'],['PERF','PERF'],['INIT','INIT'],['NAVAID','NAV AID'],['CLRINFO','CLR INFO'],
        ['FPLN','F-PLN'],['DEST','DEST'],['SECINDEX','SEC INDEX'],['SURV','SURV'],['ATCCOM','ATC COM']].forEach(function (k) { add(k[0], k[1], 'fn'); });
      var fms = document.createElement('button');
      fms.id = 'fmsbtn'; fms.className = 'fn'; fms.style.gridArea = 'kFMS';
      keys.appendChild(fms); window.A380.toggle(fms);
      'QWERTYUIOPASDFGHJKLZXCVBNM'.split('').forEach(function (k) { add(k, k, 'alpha kccu'); });
      '1234567890'.split('').forEach(function (k) { add(k, k, 'alpha knum'); });
      [['DIV','/',''],['CLR','⌫',''],['DOT','.',' knum'],['PLUSMINUS','+/−',' knum'],['SP','SP',''],['ENTER','ENT','']].forEach(function (k) { add(k[0], k[1], 'alpha' + k[2]); });
    },
    // L-1011 TriStar: no CDU, a dedicated panel (src/tristar-page.js) is shown instead.
    l1011: function () {},
    // No profile for the aircraft: no keys, the screen says INOP.
    none: function () {},
    // As on the A320 MCDU, but AIRPORT fills the free place after DATA so that the letters and digits get a taller keypad.
    // minmax(0,...): the text in a key (+/-, the ringed letters) must not make its row taller than the others on an iPad.
    airbus: function () {
      keys.style.gridTemplateRows = 'repeat(2,minmax(0,.85fr)) repeat(6,minmax(0,1fr))';
      [['DIR','DIR'],['PROG','PROG'],['PERF','PERF'],['INIT','INIT'],['DATA','DATA'],['AIRPORT','AIR PORT']]
        .forEach(function (k, i) { place(k[0], k[1], 'fn', 1, 1 + 3 * i, 3); });
      [['FPLN','F-PLN'],['RADNAV','RAD NAV'],['FUEL','FUEL PRED'],['SEC','SEC F-PLN'],['ATC','ATC COMM'],['MENU','MCDU MENU']]
        .forEach(function (k, i) { place(k[0], k[1], 'fn', 2, 1 + 3 * i, 3); });
      place('PREV', '←', 'fn arrow', 3, 1, 3); place('UP', '↑', 'fn arrow', 3, 4, 3);
      place('NEXT', '→', 'fn arrow', 4, 1, 3); place('DOWN', '↓', 'fn arrow', 4, 4, 3);
      letters(3, ['DIV','/'], ['SP','SP'], ['OVFY','OVFY'], ['CLR','CLR']);
      keys.querySelector('[data-key="OVFY"]').className = 'fn';   // smaller text, as in the aircraft
      digits(5);
    }
  };
  // A-Y in five columns (8-17) from row first, last row Z + four of its own.
  function letters(first, a, b, c, d) {
    'ABCDEFGHIJKLMNOPQRSTUVWXY'.split('').map(function (x) { return [x, x]; }).concat([['Z','Z'], a, b, c, d])
      .forEach(function (k, i) { if (k) place(k[0], k[1], 'alpha', first + Math.floor(i / 5), 9 + 2 * (i % 5), 2); });
  }
  // 1 2 3 / 4 5 6 / 7 8 9 / . 0 +/- from row first, columns 1-6.
  function digits(first) {
    [['1','1'],['2','2'],['3','3'],['4','4'],['5','5'],['6','6'],['7','7'],['8','8'],['9','9'],['DOT','.'],['0','0'],['PLUSMINUS','+/−']]
      .forEach(function (k, i) { place(k[0], k[1], 'num', first + Math.floor(i / 3), 1 + 2 * (i % 3), 2); });
  }
  var keyboard = '';
  var BOEING = { boeing: 1, b737: 1, b787: 1, b737ng: 1, b777: 1 };
  function setKeyboard(kind) {
    if (!KEYBOARDS[kind] || kind === keyboard) return;
    keyboard = kind; keys.innerHTML = ''; KEYBOARDS[kind]();
    document.getElementById('cdu').classList.toggle('kb-a380', kind === 'a380');
    window.A380.show(kind === 'a380');
    document.getElementById('cdu').classList.toggle('kb-a310', kind === 'a310');
    document.getElementById('cdu').classList.toggle('inop', kind === 'none');
    // Dedicated panels: TriStar (INS + PMS) and Boeing (the prototype's look, src/boeing-page.js).
    var own = kind === 'l1011' || BOEING[kind];
    document.getElementById('cdu').style.display = own ? 'none' : '';
    window.TriStar.show(kind === 'l1011');
    window.BoeingCDU.show(BOEING[kind] ? kind : null);
    execLight.parentNode.style.display = kind === 'cj4' ? '' : 'none';   // the only one here with an EXEC lamp
  }
  setKeyboard('boeing');

  // The screen: 14 rows x 24 characters.
  var rowEls = [];
  for (var r = 0; r < ROWS; r++) { var d = document.createElement('div'); d.className = 'row'; screen.appendChild(d); rowEls.push(d); }

  // CJ4: 15 rows (the message row below the scratchpad). The screen and the line select keys share the same row grid.
  function setRows(n) {
    if (n === ROWS || n < 14 || n > 16) return;
    while (rowEls.length < n) { var d = document.createElement('div'); d.className = 'row'; screen.appendChild(d); rowEls.push(d); }
    while (rowEls.length > n) screen.removeChild(rowEls.pop());
    ROWS = n; drawnCols = 0; rowHtml = [];
    [screen, lskL, lskR].forEach(function (el) { el.style.gridTemplateRows = 'repeat(' + n + ',minmax(0,1fr))'; });
  }

  function draw(s) {
    if (keyboard === 'none') return;   // the previous aircraft's text
    if (keyboard === 'l1011') { window.TriStar.draw(s); return; }
    if (BOEING[keyboard]) { window.BoeingCDU.draw(s); return; }
    setRows(s.rows.length);
    execLight.classList.toggle('on', !!s.exec);
    if (!s.power) { overlay.style.display = ''; overlay.textContent = 'CDU has no power'; return; }
    overlay.style.display = 'none';
    // The width follows the aircraft: 24 characters (747), 38 (787). The font size is scaled so that the row fits.
    var cols = COLS;
    for (var q = 0; q < s.rows.length; q++) cols = Math.max(cols, (s.rows[q] || []).length);
    if (cols !== drawnCols) {
      drawnCols = cols; rowHtml = [];
      for (var e = 0; e < ROWS; e++) {
        rowEls[e].style.gridTemplateColumns = 'repeat(' + cols + ',1fr)';
        rowEls[e].style.fontSize = 'min(' + (3.7 * 24 / cols).toFixed(2) + 'vw,' + (2.7 * 14 / ROWS * Math.min(1, 30 / cols)).toFixed(2) + 'svh)';
      }
    }
    for (var r = 0; r < ROWS; r++) {
      var cells = s.rows[r] || [], html = '';
      for (var c = 0; c < cols; c++) {
        var x = cells[c] || { t: ' ', color: 'white' };
        var t = x.t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
        var cls = x.color + (x.small ? ' s' : '') + (x.inv ? ' inv' : '') + (x.box ? ' box' + (x.box.indexOf('s') >= 0 ? ' bs' : '') + (x.box.indexOf('e') >= 0 ? ' be' : '') : '');
        html += '<span class="' + cls + '">' + (x.inv ? '<i>' + t + '</i>' : t) + '</span>';
      }
      // Only rows that changed are redrawn (otherwise the text jumps on every update).
      if (rowHtml[r] !== html) { rowHtml[r] = html; rowEls[r].innerHTML = html; }
    }
  }

  var lastStatus = {}, videoOn = false;
  var DASHES = '------------------------';
  var INOP = '<div id="inop">' + DASHES + '\\n\\n<span class="amber">INOP</span>\\nAIRCRAFT NOT SUPPORTED\\n\\n' + DASHES + '</div>';
  function showStatus(st) {
    lastStatus = st;
    setKeyboard(st.sim && !st.supported ? 'none' : st.keyboard);
    lskLines = st.lskLines || null;
    // Video screen (e.g. iniBuilds A320): the image from the popped-out MCDU window instead of the text grid.
    var wantVideo = st.supported && st.screenType === 'video';
    if (wantVideo !== videoOn) {
      videoOn = wantVideo;
      if (wantVideo) startVideo('start'); else stopVideo();
      for (var r = 0; r < ROWS; r++) rowEls[r].style.visibility = wantVideo ? 'hidden' : '';
      document.getElementById('cdu').classList.toggle('video', wantVideo);
      alignLsk();
    }
    // Aircraft with a video screen (iniBuilds): step-by-step instructions on the screen until the image arrives.
    var videoHelp = 'To show the MCDU here:\\n\\n'
      + '1. In the cockpit, hold Right Alt and click the captain’s MCDU screen. It opens in its own window.\\n'
      + '2. Leave that window open (do not minimize it). You can put it on any screen, or hide it with the eye button at the top.\\n'
      + 'iCDU shows the window you popped out last. Tap the window button to keep it (it is sized to the MCDU); the eye button also moves it off your screen.\\n\\n'
      + 'The keys already work. iniBuilds aircraft ignore MCDU keys while the sim is in Active Pause.';
    if (keyboard === 'a380') videoHelp = 'To show the MFD here:\\n\\n'
      + '1. In the cockpit, hold Right Alt and click the MFD between the pilots. It opens in its own window.\\n'
      + '2. Leave that window open (do not minimize it). The eye button at the top moves it off your screen.\\n\\n'
      + 'Then tap the MFD here as you would in the cockpit. The FMS 1/2 key shows the other side.';
    var msg = !st.sim ? 'Waiting for Microsoft Flight Simulator…'
      : !st.supported ? 'INOP'
      : !st.screen && st.screenType === 'video' ? videoHelp + (st.videoError && !/No such file/.test(st.videoError) ? '\\n\\n(' + st.videoError + ')' : '')
      : !st.screen && st.screenHint ? st.screenHint
      : !st.screen ? 'The keys work, but no screen is coming from the sim. Is the z-msfsdeck-cdu package in your Community folder?'
      : '';
    // While reconnecting: a discreet "Reconnecting…" until the first new frame, instead of a broken image icon
    // or the instructions. The instructions are only shown when there is no popped-out window.
    var waiting = st.sim && wantVideo && videoWaiting && (st.popout || st.screen);
    if (waiting) msg = videoReconnecting ? 'Reconnecting…' : 'Connecting…';
    // The image works without the sim package, but taps and keys do not.
    if (!msg && st.touch === false) setConn('Taps do not reach the MFD: is iCDU\\u2019s package loaded? Restart the sim.');
    else setConn(msg && msg !== 'INOP' ? msg.split('\\n')[0] : 'Connected' + (st.name ? ': ' + st.name : ''));
    hidden = !!st.hidePopout; locked = !!st.lockPopout;
    setIcon(lockbtn, locked ? 'release' : 'select', locked, locked
      ? 'Release window: give it back its size and follow the next window you pop out'
      : 'Select window: keep showing this window, ignore all other popouts and size it to the MCDU');
    setIcon(hidebtn, hidden ? 'show' : 'hide', hidden, hidden
      ? 'Show on computer: put this window back where it was'
      : 'Hide on computer: move this window off your screen (iCDU still shows it; also selects it)');
    hidebtn.disabled = !st.popout;
    setOff(st.sim ? st.offscreen || 0 : 0);
    lockbtn.disabled = !st.popout && !locked;
    // Also when the aircraft is not supported: otherwise the previous aircraft's screen would remain.
    window.BoeingCDU.message(msg && (!st.screen || !st.supported) ? msg : '');
    overlay.classList.toggle('wait', !!waiting);
    if (waiting || (msg && (!st.screen || !st.supported))) { overlay.style.display = ''; if (msg === 'INOP') overlay.innerHTML = INOP; else overlay.textContent = msg; }
    else if (wantVideo) overlay.style.display = 'none';
  }
  // The line select keys' 14-row grid is laid over the MCDU text in the image: the A320's row 0 starts 6.0 % down and row 13
  // ends 5.5 % from the bottom (measured 2026-12-18 on the 512x458 image). The image is scaled with object-fit: contain.
  // The A310's text is tighter (row 0 9.4 % down, row 13 ends 8.0 % from the bottom; measured 2026-12-21).
  // The values come from the profile (screen.lskLines, adjustable with an override); the A320's are the fallback.
  var lskLines = null;
  function alignLsk() {
    window.A380.layout();
    var pads = ['', ''];
    // Computed only from the image's box (not the line select keys', which the padding itself changes: that caused a feedback loop where
    // the keys slid downwards step by step). If the image is much lower than the box (the window has the wrong
    // size, black borders), nothing is aligned.
    if (videoOn && video && video.naturalWidth) {
      var r = video.getBoundingClientRect();
      var k = Math.min(r.width / video.naturalWidth, r.height / video.naturalHeight), h = video.naturalHeight * k;
      if (h > 0.8 * r.height) {
        var gap = (r.height - h) / 2;
        var ln = lskLines || [0.060, 0.055];
        pads = [(gap + ln[0] * h) + 'px', (gap + ln[1] * h) + 'px'];
      }
    }
    [lskL, lskR].forEach(function (e) { e.style.paddingTop = pads[0]; e.style.paddingBottom = pads[1]; });
  }
  window.addEventListener('resize', alignLsk);
  setInterval(alignLsk, 1000);

  // The MJPEG stream after sleep, app switch and network loss. Safari usually gives no onerror when a
  // multipart image dies after the first frame, and a restored page (bfcache, the home-screen app) has dead
  // connections. Therefore: every reconnect is a new img element with a unique URL, and the old element is
  // torn down first (handlers removed, src emptied, out of the DOM) so that WebKit aborts the request and frees the connection.
  // videoGen increases on every teardown; all timers and callbacks check their generation and cannot restart a
  // torn-down stream. Several simultaneous signals (pageshow, online, watchdog) are merged into one reconnect; a hidden page has no stream.
  // No periodic restart: only on error, after the page has been hidden/frozen, or when the network comes back.
  // The page's id in the stream URL: the log then shows which page and which reconnect a client is.
  var pageId = Math.random().toString(36).slice(2, 7);
  var videoGen = 0, videoRetry = null, reconnectTimer = null, framePoll = null;
  var videoWaiting = false, videoReconnecting = false, videoSuspended = false, videoStartedAt = 0;   // waiting for the first frame of the current stream
  function stopVideo() {
    videoGen++;
    clearTimeout(videoRetry); videoRetry = null;
    clearTimeout(reconnectTimer); reconnectTimer = null;
    clearInterval(framePoll); framePoll = null;
    videoWaiting = false;
    if (!video) return;
    var old = video; video = null;
    old.onerror = null; old.onload = null;
    old.removeAttribute('src'); old.src = '';
    if (old.parentNode) old.parentNode.removeChild(old);
  }
  function startVideo(reason) {
    stopVideo();
    // Never video in the background: a hidden page starts no stream (old timers, status events). It is started when
    // the page becomes visible again.
    if (document.visibilityState === 'hidden') { videoSuspended = true; return; }
    videoSuspended = false; videoStartedAt = Date.now();
    var gen = videoGen, img = document.createElement('img');
    img.id = 'video'; img.alt = ''; img.style.display = 'block';
    // Hidden until the first frame has arrived: no broken image icon. The page shows "Reconnecting…" meanwhile.
    img.style.visibility = 'hidden';
    videoWaiting = true; videoReconnecting = reason !== 'start';
    function frameArrived() {
      if (gen !== videoGen || !videoWaiting || !img.naturalWidth) return;
      clearInterval(framePoll); framePoll = null;
      videoWaiting = false; videoReconnecting = false;
      img.style.visibility = '';
      showStatus(lastStatus); alignLsk();
    }
    framePoll = setInterval(frameArrived, 200);
    // Fallback: an error that is actually reported gives a new stream after 2 s, unless a newer one has started in the meantime.
    img.onerror = function () {
      if (gen !== videoGen || !videoOn) return;
      img.style.visibility = 'hidden';
      videoWaiting = true; videoReconnecting = true; showStatus(lastStatus);
      clearTimeout(videoRetry);
      videoRetry = setTimeout(function () { if (gen === videoGen && videoOn) startVideo('error'); }, 2000);
    };
    img.onload = function () { if (gen === videoGen) { frameArrived(); alignLsk(); } };
    img.src = '/video.mjpg?c=' + pageId + '&g=' + gen + '&t=' + Date.now();
    screen.insertBefore(img, overlay);
    video = img;
    if (lastStatus.supported) showStatus(lastStatus);
    if (reason !== 'start') console.log('iCDU video: reconnect (' + reason + ')');
  }
  function requestReconnect(reason) {
    if (!videoOn || reconnectTimer || document.visibilityState === 'hidden') return;
    // A stream started just now (e.g. visible just before pageshow): no second restart.
    if (video && !videoSuspended && Date.now() - videoStartedAt < 1500) return;
    var gen = videoGen;
    reconnectTimer = setTimeout(function () {
      reconnectTimer = null;
      if (gen === videoGen && videoOn && document.visibilityState !== 'hidden') startVideo(reason);
    }, 300);
  }
  // Active unsubscribe: a hidden page tears down its stream and any pending reconnects. The server
  // keeps ffmpeg running for 5 s after the last client, so a short app switch does not restart ffmpeg. Visible again: new stream.
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') {
      if (videoOn) { stopVideo(); videoSuspended = true; }
      return;
    }
    if (videoSuspended) requestReconnect('visible');
  });
  window.addEventListener('pageshow', function (e) { if (e.persisted) requestReconnect('pageshow'); });
  window.addEventListener('online', function () { requestReconnect('online'); });
  // Local watchdog: timers freeze when iOS puts the page to sleep. If much more time has passed than the interval, the page has
  // slept, and the stream is re-established. Independent of the server's status (ffmpeg may have stopped when the client went away).
  var lastTick = Date.now();
  setInterval(function () {
    var now = Date.now(), gap = now - lastTick;
    lastTick = now;
    if (gap > 15000) requestReconnect('slept ' + Math.round(gap / 1000) + ' s');
  }, 5000);

  // An open page (above all the icon on the iPad's home screen) lives on when iCDU is updated and only reconnects. The server
  // says which page it has now; if this is another one, load it. Once per page, so that it can never go round in circles.
  var PAGE_ID = '__ICDU_PAGE_ID__';
  function checkPage(id) {
    if (!id || id === PAGE_ID) return;
    try {
      if (sessionStorage.getItem('icdu-reloaded') === id) return;
      sessionStorage.setItem('icdu-reloaded', id);
    } catch (e) { return; }
    location.reload();
  }

  function connect() {
    var es = new EventSource('/events');
    es.addEventListener('page', function (e) { checkPage(e.data); });
    es.addEventListener('screen', function (e) { draw(JSON.parse(e.data)); });
    es.addEventListener('status', function (e) { showStatus(JSON.parse(e.data)); });
    // iCDU was restarted while the page was open: /events reconnects by itself, but Safari does not report that the video
    // stream died, and the status looks the same as before. So a lost connection also gives a new video stream.
    var lost = false;
    es.onerror = function () {
      lost = true; setOff(0); setConn('No connection to iCDU…');
      // Meanwhile the message instead of a dead picture or Safari's broken image icon. The new stream has an image of its own.
      if (videoOn && video) { video.style.visibility = 'hidden'; overlay.classList.add('wait'); overlay.style.display = ''; overlay.textContent = 'No connection to iCDU…'; }
    };
    es.onopen = function () { if (lost) { lost = false; requestReconnect('iCDU is back'); } };
  }
  connect();

  window.cduSend = function (k) { send(k, false); };
  function send(key, hold) { post('/api/key', { key: key, hold: !!hold, side: keyboard === 'a380' ? window.A380.side : 1 }); }
  window.cduPost = post;
  function post(path, body) {
    fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json(); })
      .then(function (j) { if (!j.ok) setConn((path === '/api/tap' ? 'Tap' : 'Key') + ' not sent: ' + j.error); })
      .catch(function () { setConn('No connection to iCDU…'); });
  }

  // A press is sent when the finger is lifted. CLR held for 0.6 s = long press, which is sent while the finger is still
  // down (as in the cockpit), not only on release; the release then sends nothing more.
  var downBtn = null, holdTimer = null, held = false;
  document.addEventListener('pointerdown', function (e) {
    var b = e.target.closest('button'); if (!b || !b.dataset.key) return;
    e.preventDefault(); downBtn = b; held = false; b.classList.add('down');
    clearTimeout(holdTimer);
    if (b.dataset.key === 'CLR') holdTimer = setTimeout(function () { if (downBtn === b) { held = true; send('CLR', true); } }, 600);
  });
  function up(e) {
    if (!downBtn) return;
    var b = downBtn; downBtn = null; b.classList.remove('down'); clearTimeout(holdTimer);
    if (e.type === 'pointercancel' || held) return;
    send(b.dataset.key, false);
  }
  document.addEventListener('pointerup', up);
  document.addEventListener('pointercancel', up);

  // Keyboard (iPad with keyboard, or computer): letters, digits, . / space, Backspace = CLR, Enter = EXEC.
  document.addEventListener('keydown', function (e) {
    var k = e.key, map = { '.': 'DOT', '/': 'DIV', ' ': 'SP', 'Backspace': 'CLR', 'Delete': 'DEL', 'Enter': 'EXEC', '-': 'PLUSMINUS', '+': 'PLUSMINUS', 'PageUp': 'PREVPAGE', 'PageDown': 'NEXTPAGE' };
    var key = map[k] || (/^[a-z0-9]$/i.test(k) ? k.toUpperCase() : null);
    if (!key || e.metaKey || e.ctrlKey) return;
    e.preventDefault(); send(key, false);
  });
})();
</script>
</body>
</html>
`;
