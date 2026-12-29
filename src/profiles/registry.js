// SPDX-License-Identifier: GPL-3.0-or-later
// The core's register for aircraft profiles (Sprint 01B, docs/architecture.md):
// base layouts, integrations and popout types. A profile can only CHOOSE from these lists, never add to them.

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'.split('');
const LSK = [1, 2, 3, 4, 5, 6].flatMap((n) => [`L${n}`, `R${n}`]);
const keySet = (...extra) => new Set([...LETTERS, ...LSK, ...extra]);
const BOEING = ['INIT', 'RTE', 'DEPARR', 'ATC', 'VNAV', 'FIX', 'LEGS', 'HOLD', 'FMCCOMM', 'PROG', 'EXEC', 'MENU',
  'PREVPAGE', 'NEXTPAGE', 'SP', 'DEL', 'DIV', 'CLR', 'DOT', 'PLUSMINUS'];

/** Base layouts: the keyboard the page draws (keyboard in src/cdu-page.js) and which key ids exist. */
export const LAYOUTS = {
  'airbus-mcdu': { keyboard: 'airbus', keys: keySet('DIR', 'PROG', 'PERF', 'INIT', 'DATA', 'FPLN', 'RADNAV', 'FUEL', 'SEC',
    'ATC', 'MENU', 'AIRPORT', 'PREV', 'NEXT', 'UP', 'DOWN', 'DIV', 'SP', 'OVFY', 'CLR', 'DOT', 'PLUSMINUS') },
  'a310-mcdu': { keyboard: 'a310', keys: keySet('DIR', 'MODE', 'TACT', 'INIT', 'REF', 'FPLN', 'TOAPPR', 'SEC', 'MENU',
    'ENGOUT', 'PROG', 'UP', 'NEXT', 'DOWN', 'MINUS', 'PLUS', 'DIV', 'CLR', 'DOT') },
  'boeing-cdu': { keyboard: 'boeing', keys: keySet(...BOEING, 'NAVRAD') },
  'b737-cdu': { keyboard: 'b737', keys: keySet(...BOEING, 'N1LIMIT') },
  'b787-cdu': { keyboard: 'b787', keys: keySet(...BOEING.filter((k) => k !== 'ATC' && k !== 'MENU'), 'ALTN', 'NAVRAD', 'ENTER') },
  // PMDG: the 737 NG has CLB, CRZ and DES where the MAX has VNAV; the 777 has ALTN and FMC COMM, and both MENU and NAV RAD.
  'b737ng-cdu': { keyboard: 'b737ng', keys: keySet(...BOEING.filter((k) => !['ATC', 'VNAV', 'FMCCOMM'].includes(k)), 'CLB', 'CRZ', 'DES', 'N1LIMIT') },
  'b777-cdu': { keyboard: 'b777', keys: keySet(...BOEING.filter((k) => k !== 'ATC'), 'ALTN', 'NAVRAD') },
  'cj4-fmc': { keyboard: 'cj4', keys: keySet('DIR', 'FPLN', 'LEGS', 'DEPARR', 'PERF', 'MFDMENU', 'MFDADV', 'MFDDATA', 'IDX',
    'TUN', 'MSG', 'EXEC', 'PREVPAGE', 'NEXTPAGE', 'SP', 'DIV', 'CLR', 'DOT', 'PLUSMINUS') },
  // FBW A380X: the MFD is a touch page; the keys are the KCCU's (MAILBOX and ND do nothing in the aircraft yet and are left out).
  'a380-mfd': { keyboard: 'a380', touch: true, keys: new Set([...LETTERS, 'DIR', 'PERF', 'INIT', 'NAVAID', 'CLRINFO', 'ESC', 'FPLN', 'DEST', 'SECINDEX',
    'SURV', 'ATCCOM', 'DIV', 'CLR', 'DOT', 'PLUSMINUS', 'SP', 'ENTER']) },
  // TriStar: no CDU; the panel's keys are owned entirely by the ini-l1011 integration, only the knobs are declared in the profile.
  'l1011-pms-ins': { keyboard: 'l1011', keys: new Set(), rotaries: new Set(['INS_1_DISPLAY', 'INS_1_AUTO', 'INS_1_WPT']) },
};

/** Core-owned integrations (screen readers in the sim package and keys that cannot be data). */
export const INTEGRATIONS = {
  'wt-cdu-747': { screen: true, keys: true },
  'wt-fmc': { screen: true, keys: false },       // 737 MAX and CJ4 (the same WT FMC DOM); the 737's keys are ordinary input events
  'wt-cj4-fmc': { screen: false, keys: true },   // the CJ4's CLR/CLR_LONG as an H event
  'wt-787-mfd': { screen: true, keys: true, boxes: true },   // boxes: the page draws the input fields
  'fbw-mcdu': { screen: true, keys: true },
  'fbw-a380x-mfd': { screen: false, keys: true },   // KCCU keys and taps, carried out by msfscdu_a380.js
  'ini-l1011': { screen: true, keys: true },
  'pmdg-737': { screen: true, keys: true },       // PMDG's own SimConnect interface, no sim package (src/pmdg.js)
  'pmdg-777': { screen: true, keys: true },
};

/** Popout types that may be captured. The core also checks owner and process (M4). */
export const POPOUTS = {
  // Only windows owned by another window (the sim's main window) in the simulator's own process.
  'msfs-wasm-instrument': { className: 'AceApp', title: 'WASMINSTRUMENT', owned: true, processes: ['FlightSimulator2024', 'FlightSimulator'] },
  // The A380X's MFD has a title of its own, so the title and the process are enough. The image is needed in full size.
  'fbw-a380x-mfd': { className: 'AceApp', title: 'A380X_MFD', owned: true, processes: ['FlightSimulator2024', 'FlightSimulator'], videoWidth: 1646 },
};

/** Any popout of the simulator: watched on aircraft without a video screen, only to report one outside every screen. */
export const ANY_POPOUT = { className: 'AceApp', owned: true, processes: ['FlightSimulator2024', 'FlightSimulator'] };

export const SCHEMA_MAJOR = 1;
