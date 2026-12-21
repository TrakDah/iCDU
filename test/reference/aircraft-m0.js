// SPDX-License-Identifier: GPL-3.0-or-later
// REFERENCE (Sprint 01B M3): this is what the profiles looked like before the migration (tag ref-01b-m0). Used only by
// the equivalence test in test/commands.test.mjs; the app reads profiles/. Do not change.
// Aircraft profiles for MSFS-CDU. A profile says:
//   match     which TITLEs it applies to
//   keyboard  which keyboard the page shows ('boeing' | 'airbus', see src/cdu-page.js)
//   screen    where the screen comes from: 'text' (the sim package's text export, src/cdu-server.js /api/screen)
//             or 'video' (a popped-out MCDU window that is captured, src/video.js)
//   control   the web page's key id -> a sim command ({ input } or { lvar }), undefined = the key does not exist
// Key ids on the page: A-Z, 0-9, L1-L6/R1-R6, DOT, DIV (/), PLUSMINUS, SP, CLR, DEL and the keyboard's own
// page keys (Boeing: INIT, RTE, ..., EXEC; Airbus: DIR, PROG, ..., OVFY, PREV/NEXT/UP/DOWN).
// Marking: [OK] confirmed in the sim, [?] not tested.

/** WT 747-8: input events (the names from MSFS-Deck dumps/747-8i.json). [OK] 2026-12-18 */
const B747 = 'FMC_B747_1_';
const B747_BUTTONS = ['INIT', 'RTE', 'DEPARR', 'ATC', 'VNAV', 'FIX', 'LEGS', 'HOLD', 'FMCCOMM', 'PROG', 'MENU', 'NAVRAD',
  'PREVPAGE', 'NEXTPAGE', 'EXEC', 'CLR', 'DEL', 'SP', 'DOT', 'DIV', 'PLUSMINUS'];
function b747Control(k) {
  if (/^[A-Z0-9]$/.test(k)) return { input: B747 + 'KEYBOARD_' + k };
  const lsk = /^([LR])([1-6])$/.exec(k);
  if (lsk) return { input: `${B747}SOFTKEY_${lsk[1]}_${lsk[2]}` };
  // CLR: the input event BUTTON_CLR does nothing (tested 2026-12-20, the same as 787/CJ4). The sim package's 747 script sends
  // the H event B747_8_FMC_1_BTN_CLR / _CLR_Long to the CDU instrument (the names from WT's CDU.js). [?]
  if (k === 'CLR') return { click: { h: 'CLR', holdH: 'CLR_Long' } };
  if (B747_BUTTONS.includes(k)) return { input: B747 + 'BUTTON_' + k };
  return undefined;
}

/** WT 787 (Asobo 787-10, HorizonSim 787-9): the keyboard is input events FMC_AS01B_1_* (MSFS-Deck dumps/787-10.json),
 * but the page keys and LSKs only exist on the MFD screen: { click } is sent to the sim package's msfscdu_787.js, which clicks
 * the button (GET /api/cmd). [?] */
const B787 = 'FMC_AS01B_1_';
const B787_BUTTONS = ['EXEC', 'DEL', 'SP', 'DOT', 'DIV', 'PLUSMINUS', 'PREVPAGE', 'NEXTPAGE', 'ENTER'];   // ENTER [?]
// The button's text in the DOM: words in separate <span>s without spaces ("INIT"+"REF" = "INITREF") [OK 2026-12-19].
const B787_PAGES = { INIT: 'INITREF', RTE: 'RTE', DEPARR: 'DEPARR', ALTN: 'ALTN', VNAV: 'VNAV', FIX: 'FIX', LEGS: 'LEGS',
  HOLD: 'HOLD', FMCCOMM: 'FMCCOMM', PROG: 'PROG', NAVRAD: 'NAVRAD' };
function b787Control(k) {
  if (/^[A-Z0-9]$/.test(k)) return { input: B787 + 'KEYBOARD_' + k };
  if (/^[LR][1-6]$/.test(k)) return { click: { lsk: k } };
  if (B787_PAGES[k]) return { click: { page: B787_PAGES[k] } };
  // CLR: the input event FMC_AS01B_1_BUTTON_CLR does nothing (tested 2026-12-19, also with 200 ms). The script sends
  // the H event AS01B_FMC_<side>_BTN_CLR directly to the MFD instrument instead, as the sim does. [?]
  if (k === 'CLR') return { click: { h: 'CLR' } };
  if (B787_BUTTONS.includes(k)) return { input: B787 + 'BUTTON_' + k };
  return undefined;
}

/** iniBuilds A320neo V2: L-vars L:INI_MCDU1_* (MobiFlight HubHop). Write 1 and then 0: the aircraft does not reset
 * them itself. [OK] 2026-12-18 letters (80 ms is enough); CLR needs a longer press: 80 ms did nothing,
 * 150 ms deleted a character, hence 200 ms for all keys (pressMs in the profile). */
const A320_KEYS = {
  DIR: 'DIR', PROG: 'PROG', PERF: 'PERF', INIT: 'INIT', DATA: 'DATA', FPLN: 'FPLAN', RADNAV: 'RADNAV', FUEL: 'FUEL',
  SEC: 'SEC', ATC: 'ATC', MENU: 'MENU', AIRPORT: 'AIRPORT', PREV: 'PREV', NEXT: 'NEXT', UP: 'UARROW', DOWN: 'DOWN',
  DOT: 'DECIMAL', PLUSMINUS: 'PLUS', DIV: 'SLASH', SP: 'SPACE', OVFY: 'OVERFLY', CLR: 'CLR',
};
function a320Control(k) {
  if (/^[A-Z0-9]$/.test(k)) return { lvar: 'L:INI_MCDU1_' + k };
  const lsk = /^([LR])([1-6])$/.exec(k);
  if (lsk) return { lvar: `L:INI_MCDU1_LSK${lsk[2]}${lsk[1]}` };
  return A320_KEYS[k] ? { lvar: 'L:INI_MCDU1_' + A320_KEYS[k] } : undefined;
}

/** iniBuilds A310: its own L-vars L:A310_MCDU1_* (MobiFlight HubHop, fetched 2026-12-19). [?] */
const A310_KEYS = {
  DIR: 'DIR_TO', ENGOUT: 'ENGOUT', PROG: 'PROG', REF: 'REF', INIT: 'INIT', FPLN: 'FPLAN', SEC: 'SEC_PLAN', TOAPPR: 'TO_APPR',
  MODE: 'MODE', TACT: 'TACT_MODE', MENU: 'MENU', NEXT: 'NEXT', UP: 'UARROW', DOWN: 'DOWN',
  DOT: 'DOT', MINUS: 'MINUS', PLUS: 'PLUS', DIV: 'SLASH', CLR: 'CLR',
};
function a310Control(k) {
  if (/^[A-Z0-9]$/.test(k)) return { lvar: 'L:A310_MCDU1_' + k };
  const lsk = /^([LR])([1-6])$/.exec(k);
  if (lsk) return { lvar: `L:A310_MCDU1_LSK${lsk[2]}${lsk[1]}` };
  return A310_KEYS[k] ? { lvar: 'L:A310_MCDU1_' + A310_KEYS[k] } : undefined;
}

/** WT 737 MAX: all keys, including LSKs and page keys, are input events FMC_EV_<key>_1 (enumerated in the sim
 * 2026-12-19). The screen is read by msfscdu_737.js. [?] */
const B737_NAMES = { FMCCOMM: 'FMCCOM' };
const B737_KEYS = /^([A-Z0-9]|[LR][1-6]|INIT|RTE|DEPARR|ATC|VNAV|FIX|LEGS|HOLD|FMCCOMM|PROG|MENU|N1LIMIT|PREVPAGE|NEXTPAGE|EXEC|CLR|DEL|SP|DOT|DIV|PLUSMINUS)$/;
function b737Control(k) {
  return B737_KEYS.test(k) ? { input: 'FMC_EV_' + (B737_NAMES[k] ?? k) + '_1' } : undefined;
}

/** WT CJ4: input events FMC_CJ4_1_BUTTON_* / KEYBOARD_* / SOFTKEY_[LR]_n (enumerated in the sim 2026-12-19).
 * The screen is read by msfscdu_737.js (the same WT FMC DOM, 15 rows). [?] */
const CJ4_BUTTONS = { TUN: 'TUN', DIR: 'DIR', FPLN: 'FPLN', LEGS: 'LEGS', DEPARR: 'DEPARR', PERF: 'PERF', MFDMENU: 'DSPL_MENU',
  MFDADV: 'MFD_ADV', MFDDATA: 'MFD_DATA', IDX: 'IDX', MSG: 'MSG', EXEC: 'EXEC', PREVPAGE: 'PREVPAGE', NEXTPAGE: 'NEXTPAGE',
  SP: 'SP', DIV: 'DIV', DOT: 'DOT', PLUSMINUS: 'PLUSMINUS' };
function cj4Control(k) {
  if (/^[A-Z0-9]$/.test(k)) return { input: 'FMC_CJ4_1_KEYBOARD_' + k };
  const lsk = /^([LR])([1-6])$/.exec(k);
  if (lsk) return { input: `FMC_CJ4_1_SOFTKEY_${lsk[1]}_${lsk[2]}` };
  // CLR: the input event does nothing (tested 2026-12-19). The script sends the H event CJ4_FMC_1_BTN_CLR(_LONG) in the FMC.
  if (k === 'CLR') return { click: { h: 'CLR', holdH: 'CLR_LONG' } };
  return CJ4_BUTTONS[k] ? { input: 'FMC_CJ4_1_BUTTON_' + CJ4_BUTTONS[k] } : undefined;
}

/** FlyByWire A32NX: all keys are the H event A320_Neo_CDU_1_BTN_<key>, which msfscdu_fbw.js sends into
 * the MCDU instrument (the names from FBW's Keypad, mcdu.js 2026-12-19). CLR held = CLR_Held. No SimBridge. [?] */
const FBW_NAMES = { RADNAV: 'RAD', PREV: 'PREVPAGE', NEXT: 'NEXTPAGE' };
const FBW_KEYS = /^([A-Z0-9]|[LR][1-6]|DIR|PROG|PERF|INIT|DATA|FPLN|RADNAV|FUEL|SEC|ATC|MENU|AIRPORT|PREV|NEXT|UP|DOWN|DOT|PLUSMINUS|DIV|SP|OVFY|CLR)$/;
function fbwControl(k) {
  if (!FBW_KEYS.test(k)) return undefined;
  return { click: k === 'CLR' ? { h: 'CLR', holdH: 'CLR_Held' } : { h: FBW_NAMES[k] ?? k } };
}

/** iniBuilds L-1011 TriStar: the captain's PMS + INS 1 (one HTML instrument, msfscdu_l1011.js). The keys are H events
 * that the script sends into the instrument; the iPad page sends the event's name directly (e.g. PAD_INS_1_KEY_1,
 * INS_1_KEY_HOLD, PAD_PMS_CPT_CLR; logged while clicking in the cockpit 2026-12-19). LSK L1-L6 = the PMS's line select keys. [?] */
const L1011_KEYS = /^(PAD_)?(INS_1|PMS_CPT)_[A-Z0-9_]{1,24}$/;
// The knobs (DISPLAY 0-8 = TK/GS..TEST, AUTO/MAN/RMT 0-2, the WPT wheel 0-9) are input events with the position as value;
// the aircraft then sets L:INS_1_ROTARY_* and tells the instrument (seen while turning them, 2026-12-19). [?]
const L1011_ROTARY = { DISPLAY: ['AIRLINER_INS_1_ROTARY_MODE', 8], AUTO: ['AIRLINER_INS_1_ROTARY_AUTO', 2], WPT: ['AIRLINER_INS_1_ROTARY_WPT', 9] };
function l1011Control(k) {
  const r = /^INS_1_(DISPLAY|AUTO|WPT)_(\d)$/.exec(k);
  if (r) { const [input, max] = L1011_ROTARY[r[1]]; return Number(r[2]) <= max ? { input, set: Number(r[2]) } : undefined; }
  const m = /^L([1-6])$/.exec(k);
  if (m) return { click: { h: `PAD_PMS_CPT_LSK_${m[1]}` } };
  return L1011_KEYS.test(k) ? { click: { h: k } } : undefined;
}

export const PROFILES = [
  // TITLE "L1011-500 Cabin w/ Lounge" [OK 2026-12-19]. No CDU: the PMS screen + INS 1's windows and keypad.
  { id: 'l1011-ini', name: 'iniBuilds L-1011 TriStar', match: /\bL-?1011/i, keyboard: 'l1011', screen: 'text', control: l1011Control },
  // TITLE "FlyByWire A320neo F10 Johan Rod Ghost" [OK 2026-12-19]. The A380X has no MCDU (KCCU), not supported.
  { id: 'fbw-a32nx', name: 'FlyByWire A32NX', match: /\bFlyByWire A320/i, keyboard: 'airbus', screen: 'text', control: fbwControl },
  // TITLE "Cessna Citation CJ4" [OK 2026-12-19].
  { id: 'cj4-wt', name: 'Citation CJ4', match: /\bCJ4\b/i, keyboard: 'cj4', screen: 'text', control: cj4Control },
  { id: 'b747-wt', name: 'Boeing 747-8', match: /^(boeing\s+)?b?747\b/i, keyboard: 'boeing', screen: 'text', control: b747Control },
  // TITLE is the livery's name: "B787 10 Orbit Livery" [OK 2026-12-18], "787-10", "Boeing 787-9 (RR) HorizonSim House". Screen: msfscdu_787.js.
  // TITLE is the livery's name: "737 Max 8 BBJ" [OK 2026-12-19].
  { id: 'b737-wt', name: 'Boeing 737 MAX', match: /\b(B?737|B38M)/i, keyboard: 'b737', screen: 'text', control: b737Control },
  { id: 'b787-wt', name: 'Boeing 787', match: /\bB?787/i, keyboard: 'b787', screen: 'text', boxes: true, control: b787Control },
  // TITLE "A320neo V2" [OK]. The window: the popped-out captain's MCDU (right Alt + click); MSFS calls all popped-out
  // WASM instruments "WASMINSTRUMENT" [OK], so pop out only the MCDU. See src/video.js.
  // iniBuilds A321LR: the same MCDU code as the A320neo V2 (L:INI_MCDU1_*, WasmInstrument). TITLE "A321" [OK 2026-12-19]. [?]
  { id: 'a321-ini', name: 'iniBuilds A321LR', match: /\bA321/i, keyboard: 'airbus', screen: 'video', pressMs: 200, window: 'WASMINSTRUMENT', control: a320Control },
  // iniBuilds A330: tries the same MCDU code as the A320neo V2. TITLE "A330-300 (GE)" [OK 2026-12-19]. [?]
  { id: 'a330-ini', name: 'iniBuilds A330', match: /\bA330/i, keyboard: 'airbus', screen: 'video', pressMs: 200, window: 'WASMINSTRUMENT', control: a320Control },
  // iniBuilds A310: its own L-vars (the A320's did nothing, tested 2026-12-19). TITLE "A310" [OK 2026-12-19].
  { id: 'a310-ini', name: 'iniBuilds A310', match: /\bA310/i, keyboard: 'a310', screen: 'video', pressMs: 200, window: 'WASMINSTRUMENT', control: a310Control },
  { id: 'a320-ini', name: 'iniBuilds A320neo V2', match: /\bA320neo V2\b/i, keyboard: 'airbus', screen: 'video', pressMs: 200, window: 'WASMINSTRUMENT', control: a320Control },
];

/** The profile for the aircraft's TITLE, or undefined. */
export function profileFor(title) {
  const t = String(title ?? '');
  return t ? PROFILES.find((p) => p.match.test(t)) : undefined;
}

/** A press as a sequence for sim.send: down, wait, up. hold = long press (CLR: clear the scratchpad). */
export function pressSeq(profile, key, hold = false) {
  const c = profile?.control(String(key ?? '').toUpperCase());
  if (!c) return null;
  if (c.set != null) return [{ input: c.input, value: c.set }];   // knob: set the position, no release
  return [{ ...c, value: 1 }, { wait: holdMs(profile, hold) }, { ...c, value: 0 }];
}

const holdMs = (profile, hold) => (hold ? 1200 : profile?.pressMs ?? 80);
/** Time a press takes incl. the pause after it (for the queue, so that fast presses do not run into each other). */
export const pressMs = (profile, hold) => holdMs(profile, hold) + 80;
