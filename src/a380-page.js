// SPDX-License-Identifier: GPL-3.0-or-later
// The FlyByWire A380X on the iPad: one side of the MFD (FMS 1 or FMS 2) as a touch screen, with the KCCU's keys below. The rest of
// the page (bar, video stream, sending keys) is src/cdu-page.js. The popout holds both sides in one image; this crops and maps taps.

/** The MFD instrument's page in CSS pixels: 768 per side with a gap of 110 between them [measured in the sim 2026-12-23].
 * row: the first row; it lies over iCDU's bar, and only its system selector (sel: FMS, ATC COM, SURV, FCU BKUP) is shown there. */
export const MFD = { w: 1646, h: 1024, side: 768, fo: 878, row: 44, sel: 194 };

/** The place for one side in an area of w x h below the bar, with the first row above the area. */
export function mfdBox(w, h, M) {
  var k = Math.max(0, Math.min(w / M.side, h / (M.h - M.row)));
  return { k: k, width: M.side * k, height: M.h * k, left: (w - M.side * k) / 2, top: -M.row * k };
}

/** Where the image goes so that one side fills a box of bw x bh. iw x ih: the video image. MSFS draws the page centred in its window
 * with the proportions kept, so the image may have black borders. Returns the image's place and scale, or null. */
export function mfdPlace(bw, bh, iw, ih, side, M) {
  if (!(bw > 0 && bh > 0 && iw > 0 && ih > 0)) return null;
  var inImage = Math.min(iw / M.w, ih / M.h);                 // image pixels per page pixel
  var k = Math.min(bw / M.side, bh / M.h);                    // box pixels per page pixel
  var zoom = k / inImage, x0 = side === 2 ? M.fo : 0;
  var ox = (bw - M.side * k) / 2 - x0 * k, oy = (bh - M.h * k) / 2;   // the page's corner in the box
  return { k: k, ox: ox, oy: oy, width: iw * zoom, height: ih * zoom,
    left: ox - (iw - M.w * inImage) / 2 * zoom, top: oy - (ih - M.h * inImage) / 2 * zoom };
}

/** A tap at (px, py) in the box -> fractions of the whole page, or null outside the side that is shown. */
export function mfdTap(px, py, place, side, M) {
  if (!place) return null;
  var x = (px - place.ox) / place.k, y = (py - place.oy) / place.k, x0 = side === 2 ? M.fo : 0;
  if (x < x0 || x >= x0 + M.side || y < 0 || y >= M.h) return null;
  return { x: x / M.w, y: y / M.h };
}

/** The keys as rows of [key, width]; '' is an empty place. A key on two rows in the same place is one tall key. */
const row = (s, w) => s.split(' ').map((k) => [k, w]);
const twice = (r) => [r, r];
const PAD = ['1 2 3', '4 5 6', '7 8 9', 'DOT 0 PLUSMINUS'];
export const A380_KEYS = {
  // A tablet held upright: as on the KCCU, with the number pad to the right of the letters. 14 keys wide.
  // 8 half rows: the page keys are half as high as the others.
  upright: [
    [...row('ESC DIR PERF INIT NAVAID FMS', 11), ...row(PAD[0], 6)],
    [...row('CLRINFO FPLN DEST SECINDEX SURV ATCCOM', 11), ...row(PAD[0], 6)],
    ...twice([...row('Q W E R T Y U I O P CLR', 6), ...row(PAD[1], 6)]),
    ...twice([['', 3], ...row('A S D F G H J K L', 6), ['', 3], ['CLR', 6], ...row(PAD[2], 6)]),
    ...twice([...row('DIV Z X C V B N M', 6), ...row('SP ENTER', 9), ...row(PAD[3], 6)]),
  ],
  // On its side the keys have a tall, narrow place beside the MFD: page keys and number pad above the letters.
  side: [
    [...row('DIR PERF INIT', 12), ...row(PAD[0], 10)],
    [...row('FPLN DEST NAVAID', 12), ...row(PAD[1], 10)],
    [...row('SECINDEX SURV ATCCOM', 12), ...row(PAD[2], 10)],
    [...row('ESC CLRINFO FMS', 12), ...row(PAD[3], 10)],
    row('Q W E R T Y U I O P CLR', 6),
    [['', 3], ...row('A S D F G H J K L', 6), ['', 3], ['CLR', 6]],
    [...row('DIV Z X C V B N M', 6), ...row('SP ENTER', 9)],
  ],
  // A phone is too narrow for the number pad: one row of digits.
  phone: [
    row('ESC DIR PERF INIT NAVAID FMS', 11),
    row('CLRINFO FPLN DEST SECINDEX SURV ATCCOM', 11),
    row('1 2 3 4 5 6 7 8 9 0 DOT', 6),
    row('Q W E R T Y U I O P CLR', 6),
    [...row('A S D F G H J K L', 6), ['PLUSMINUS', 12]],
    [...row('DIV Z X C V B N M', 6), ...row('SP ENTER', 9)],
  ],
};
/** Rows -> the CSS grid: one named area per key. */
export function gridCss(rows) {
  const areas = rows.map((r) => '"' + r.map(([k, w]) => Array(w).fill(k ? 'k' + k : '.').join(' ')).join(' ') + '"').join(' ');
  return `grid-template-areas:${areas}; grid-template-columns:repeat(${rows[0].reduce((n, [, w]) => n + w, 0)},minmax(0,1fr)); grid-template-rows:repeat(${rows.length},minmax(0,1fr));`;
}

export const A380_CSS = `
  #cdu.kb-a380 { gap:0; padding:env(safe-area-inset-top) 8px max(6px,env(safe-area-inset-bottom)); }
  #cdu.kb-a380 #prodbar { margin:0 -8px; padding:2px 8px; border-bottom-width:1px; }
  #cdu.kb-a380 #prodbar button, #cdu.kb-a380 #prodbar .proflink { height:40px; }
  #cdu.kb-a380.video #top { display:block; position:relative; width:100%; flex:1 1 0; min-height:0; }
  #cdu.kb-a380 .lsk, #cdu.kb-a380 #mid { display:none; }
  #cdu.kb-a380.video #screen { display:block; position:absolute; z-index:1; aspect-ratio:auto; border-radius:0; background:#000; touch-action:none; }
  #cdu.kb-a380 #video { inset:auto; max-width:none; object-fit:fill; border-radius:0; pointer-events:none; }
  #cdu.kb-a380 #keys { flex:0 0 22svh; margin-top:6px; column-gap:0; row-gap:4px; ${gridCss(A380_KEYS.upright)} }
  #cdu.kb-a380 #keys button { margin:0 2px; padding:0; min-width:0; color:var(--lbl); }
  #cdu.kb-a380 #keys button.knum { background:#2b3035; }
  #cdu.kb-a380 #keys button.alpha { font-size:clamp(15px,2.6svh,26px); }
  @media (orientation:portrait) and (min-width:600px) {
    #cdu.kb-a380 #keys button.fn { white-space:nowrap; font-size:clamp(10px,1.2svh,14px); border-radius:5px; }
    #cdu.kb-a380 #keys button.fn br { display:none; }
    #fmsbtn b:first-of-type { margin-left:.3em; }
  }
  #fmsbtn b { color:#6d747b; font-weight:600; padding:0 .25em; } #fmsbtn b.on { color:#3fd8f2; }
  #tapdot { position:absolute; width:34px; height:34px; margin:-17px 0 0 -17px; border:3px solid #f4e64a; border-radius:50%; pointer-events:none; opacity:0; transition:opacity .35s; }
  #tapdot.on { opacity:1; transition:none; }
  @media (orientation:portrait) and (max-width:599px) {
    #cdu.kb-a380 #prodbar { gap:3px; }
    #cdu.kb-a380 #keys { flex-basis:33svh; ${gridCss(A380_KEYS.phone)} }
    #cdu.kb-a380 #keys button { margin:0 1px; }
  }
  @media (orientation:landscape) {
    #cdu.kb-a380.video { display:grid; max-width:none; grid-template-columns:min(55%,calc((100svh - 52px) * ${(MFD.side / (MFD.h - MFD.row)).toFixed(3)})) minmax(0,1fr); grid-template-rows:auto minmax(0,1fr); column-gap:12px; }
    #cdu.kb-a380 #prodbar { grid-column:1 / -1; }
    #cdu.kb-a380.video #top { height:100%; }
    #cdu.kb-a380 #keys { height:100%; ${gridCss(A380_KEYS.side)} }
  }
`;

export const A380_JS = `
(function () {
  var M = ${JSON.stringify(MFD)};
  ${mfdBox.toString()}
  ${mfdPlace.toString()}
  ${mfdTap.toString()}
  var screen = document.getElementById('screen'), bar = document.getElementById('prodbar'), dot = document.createElement('div'), side = 1, shown = false, place = null, start = null;
  dot.id = 'tapdot';
  try { side = sessionStorage.getItem('icdu-fms') === '2' ? 2 : 1; } catch (e) { }
  function label(b) { b.innerHTML = 'FMS<br><b' + (side === 1 ? ' class="on"' : '') + '>1</b><b' + (side === 2 ? ' class="on"' : '') + '>2</b>'; b.setAttribute('aria-label', 'FMS ' + side + ' is shown; show the other one'); }
  function layout() {
    var v = document.getElementById('video'), logo = bar.querySelector('.logo'), BOX = ['width', 'height', 'left', 'top'];
    if (!shown) {
      BOX.forEach(function (p) { screen.style[p] = ''; if (v) v.style[p] = ''; });
      screen.style.clipPath = screen.style.webkitClipPath = logo.style.width = logo.style.height = logo.style.marginRight = ''; place = null; return;
    }
    var top = document.getElementById('top'), box = mfdBox(top.clientWidth, top.clientHeight, M), row = M.row * box.k, sel = M.sel * box.k;
    BOX.forEach(function (p) { screen.style[p] = box[p] + 'px'; });
    // Only the system selector of the first row: the rest of it would cover the bar's buttons (what is clipped takes no taps either).
    var live = !!v && v.naturalWidth > 0 && v.style.visibility !== 'hidden', x = live ? sel : 0;
    screen.style.clipPath = screen.style.webkitClipPath = 'polygon(0 ' + (live ? 0 : row) + 'px,' + x + 'px ' + (live ? 0 : row) + 'px,' + x + 'px ' + row + 'px,100% ' + row + 'px,100% 100%,0 100%)';
    // The bar leaves room for the selector: the logo to the left of it (smaller if need be), the buttons to the right.
    var left = top.getBoundingClientRect().left + box.left - bar.getBoundingClientRect().left - 8, w = Math.min(78, left - 8);
    if (w < 40) w = 0;
    logo.style.width = w + 'px'; logo.style.height = 'auto'; logo.style.marginRight = (live ? left - w + sel : Math.max(0, left - w)) + 'px';
    if (!v) { place = null; return; }
    place = mfdPlace(screen.clientWidth, screen.clientHeight, v.naturalWidth, v.naturalHeight, side, M);
    if (place) BOX.forEach(function (p) { v.style[p] = place[p] + 'px'; });
  }
  window.A380 = {
    get side() { return side; },
    layout: layout,
    show: function (on) { shown = on; if (on) screen.appendChild(dot); else if (dot.parentNode) dot.parentNode.removeChild(dot); layout(); },
    // The FMS 1/2 key: which side is shown, and which side's KCCU the keys belong to.
    toggle: function (b) {
      label(b);
      b.onclick = function () { side = side === 1 ? 2 : 1; try { sessionStorage.setItem('icdu-fms', String(side)); } catch (e) { } label(b); layout(); };
    }
  };
  screen.addEventListener('pointerdown', function (e) { if (shown && e.isPrimary) { e.preventDefault(); start = [e.clientX, e.clientY]; } });
  screen.addEventListener('pointercancel', function () { start = null; });
  screen.addEventListener('pointerup', function (e) {
    var s = start; start = null;
    if (!shown || !s || Math.abs(e.clientX - s[0]) + Math.abs(e.clientY - s[1]) > 24) return;   // a swipe is not a tap
    var v = document.getElementById('video');
    if (!v || v.style.visibility === 'hidden') return;
    var r = screen.getBoundingClientRect(), px = s[0] - r.left - screen.clientLeft, py = s[1] - r.top - screen.clientTop;
    layout();
    var t = mfdTap(px, py, place, side, M);
    if (!t) return;
    dot.style.left = px + 'px'; dot.style.top = py + 'px'; dot.classList.add('on'); setTimeout(function () { dot.classList.remove('on'); }, 150);
    window.cduPost('/api/tap', t);
  });
})();
`;
