// SPDX-License-Identifier: GPL-3.0-or-later
// PMDG 737 (NG3) and 777: the CDU over SimConnect, without the sim package (docs/pmdg.md).
//  - The screen: PMDG publishes it as a client data area, 24 columns x 14 rows, 3 bytes per cell (symbol, colour, flags),
//    column by column, then one byte that is 1 when the CDU has power. The user turns it on in PMDG's options file.
//  - The keys: PMDG's event number as the parameter of ROTOR_BRAKE: number * 100 + mouse action (1 = press, 4 = release).
// Written without access to the aircraft; the 777 is verified in the 777-200LR (2026-12-29), the 737 is not tried.
// The numbers and the layout are interface facts, compared between
// independent published implementations (sources in docs/pmdg.md). No PMDG file is included here.
import { ClientDataPeriod, ClientDataRequestFlag, EventFlag, SimConnectConstants } from 'node-simconnect';

export const COLS = 24, ROWS = 14, SCREEN_BYTES = COLS * ROWS * 3 + 1;
const PRESS = 1, RELEASE = 4;

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
/** Consecutive numbers from first, in the order the keys are listed. */
const run = (first, keys) => Object.fromEntries(keys.map((k, i) => [k, first + i]));
const LSK = ['L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'R1', 'R2', 'R3', 'R4', 'R5', 'R6'];
const TYPING = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'DOT', '0', 'PLUSMINUS', ...LETTERS, 'SP', 'DEL', 'DIV', 'CLR'];

/** Per aircraft: the client data areas, where the captain's EXEC lamp is in the data area, and the captain's CDU keys. */
export const PMDG = {
  'pmdg-737': {
    cdu: 'PMDG_NG3_CDU_0', data: 'PMDG_NG3_Data', execOffset: 543,
    hint: 'The keys may already work, but the PMDG 737 is not sending its CDU screen. Add these lines to 737_Options.ini and restart the flight:\n\n[SDK]\nEnableDataBroadcast=1\nEnableCDUBroadcast.0=1',
    keys: run(534, [...LSK, 'INIT', 'RTE', 'CLB', 'CRZ', 'DES', 'MENU', 'LEGS', 'DEPARR', 'HOLD', 'PROG', 'EXEC', 'N1LIMIT', 'FIX',
      'PREVPAGE', 'NEXTPAGE', ...TYPING]),
  },
  'pmdg-777': {
    cdu: 'PMDG_777X_CDU_0', data: 'PMDG_777X_Data', execOffset: 397,
    hint: 'The keys may already work, but the PMDG 777 is not sending its CDU screen. Add these lines to 777_Options.ini and restart the flight:\n\n[SDK]\nEnableDataBroadcast=1\nEnableCDUBroadcast.0=1',
    keys: { ...run(328, [...LSK, 'INIT', 'RTE', 'DEPARR', 'ALTN', 'VNAV', 'FIX', 'LEGS', 'HOLD', 'PROG', 'EXEC', 'MENU', 'NAVRAD',
      'PREVPAGE', 'NEXTPAGE', ...TYPING]), FMCCOMM: 3471 },
  },
};

/** The ROTOR_BRAKE parameter for a key number, pressed (value 1) or released (value 0). */
export const rotorBrake = (number, value) => number * 100 + (value ? PRESS : RELEASE);

// Codes outside ASCII. The box marks a required entry; the arrows up/down only exist on the 737.
const SYMBOLS = { 0xa1: '←', 0xa2: '→', 0xa3: '↑', 0xa4: '↓', 0xb0: '°', 0xea: '☐' };
const COLOURS = ['white', 'cyan', 'green', 'magenta', 'amber', 'red'];
const SMALL = 1, REVERSE = 2, UNUSED = 4;

/** PMDG's screen bytes -> the same payload the sim package sends (src/cdu.js normalizeScreen), or null if it is too short. */
export function decodeScreen(bytes, exec = false) {
  if (!bytes || bytes.length < SCREEN_BYTES) return null;
  const rows = [];
  for (let r = 0; r < ROWS; r++) {
    const cells = [];
    for (let c = 0; c < COLS; c++) {
      const i = (c * ROWS + r) * 3, code = bytes[i], flags = bytes[i + 2];
      // Lower case is PMDG's small font: shown as small capitals, as in the cockpit.
      const lower = code >= 0x61 && code <= 0x7a;
      const t = SYMBOLS[code] ?? (code >= 0x20 && code <= 0x7e ? String.fromCharCode(lower ? code - 32 : code) : ' ');
      const cls = [flags & UNUSED ? 'grey' : COLOURS[bytes[i + 1]] ?? 'white', lower || flags & SMALL ? 's-text' : 'd-text'];
      if (flags & REVERSE) cls.push('reverse');
      cells.push([t, cls.join(' ')]);
    }
    rows.push({ cls: '', cells });
  }
  return { side: 1, exec: !!exec, power: bytes[SCREEN_BYTES - 1] !== 0, rows };
}

// Ids in this program only; client data has its own id spaces. The three requests per aircraft: changes, once a second, EXEC.
const IDS = { 'pmdg-737': 900, 'pmdg-777': 910 };
const RETRY_MS = 5000;

/**
 * Reads the screen of the chosen aircraft and hands it to onScreen. use(kind) starts, use(null) stops.
 * Asks again every 5 s while nothing comes: PMDG creates its data area only when the aircraft has loaded.
 */
export class PmdgScreen {
  constructor({ sim, log, onScreen }) {
    Object.assign(this, { sim, log, onScreen, kind: null, handle: null, mapped: new Set(), timer: null });
    this.reset();
  }

  reset() { this.exec = false; this.bytes = null; this.lastAt = 0; this.asked = 0; }

  use(kind) {
    const next = PMDG[kind] ? kind : null;
    if (next === this.kind && (!next || this.handle === this.sim.handle)) return;
    this.stop();
    if (!next) return;
    this.kind = next;
    this.ask();
    this.timer = setInterval(() => { if (Date.now() - this.lastAt >= RETRY_MS) this.ask(); }, RETRY_MS);
    this.timer.unref?.();
  }

  stop() {
    clearInterval(this.timer); this.timer = null;
    if (this.kind && this.handle && this.handle === this.sim.handle) this.request(ClientDataPeriod.NEVER);
    this.kind = null;
    this.reset();
  }

  ask() {
    const h = this.sim.handle, p = PMDG[this.kind], id = IDS[this.kind];
    if (!h || !p) return;
    if (this.handle !== h) {   // a new connection: names and definitions belong to the connection
      this.handle = h; this.mapped.clear();
      h.on('clientData', (d) => { if (this.handle === h) this.receive(d); });
    }
    if (!this.mapped.has(this.kind)) {
      this.mapped.add(this.kind);
      h.mapClientDataNameToID(p.cdu, id);
      h.addToClientDataDefinition(id, 0, SCREEN_BYTES);
      h.mapClientDataNameToID(p.data, id + 1);
      h.addToClientDataDefinition(id + 1, p.execOffset, 1);
    }
    this.request();
    if (++this.asked === 4) this.log.warn(`PMDG: no CDU screen from ${p.cdu} yet. Is EnableCDUBroadcast.0=1 set in PMDG's options file? (docs/pmdg.md)`);
  }

  request(period = null) {
    const h = this.handle, id = IDS[this.kind], F = ClientDataRequestFlag;
    // Changes at once; and the whole screen once a second, so that iCDU can tell an unchanged screen from a lost one.
    h.requestClientData(id, id, id, period ?? ClientDataPeriod.VISUAL_FRAME, F.CLIENT_DATA_REQUEST_FLAG_CHANGED);
    h.requestClientData(id, id + 1, id, period ?? ClientDataPeriod.SECOND, F.CLIENT_DATA_REQUEST_FLAG_DEFAULT);
    h.requestClientData(id + 1, id + 2, id + 1, period ?? ClientDataPeriod.VISUAL_FRAME, F.CLIENT_DATA_REQUEST_FLAG_CHANGED);
  }

  receive(d) {
    const id = IDS[this.kind];
    if (id === undefined) return;
    if (d.requestID === id + 2) {
      this.exec = d.data.readBytes(1)[0] === 1;
      if (this.bytes) this.emit();
      return;
    }
    if (d.requestID !== id && d.requestID !== id + 1) return;
    this.bytes = d.data.readBytes(SCREEN_BYTES);
    this.lastAt = Date.now();
    this.emit();
  }

  emit() { this.onScreen(decodeScreen(this.bytes, this.exec)); }
}

/** Press or release a key number: ROTOR_BRAKE to the user's aircraft. mapped: remembers that the event is mapped on this connection. */
const EVENT = 900, HIGHEST_PRIORITY = 1;
const eventMapped = new WeakSet();
export function sendKey(handle, number, value) {
  if (!eventMapped.has(handle)) { eventMapped.add(handle); handle.mapClientEventToSimEvent(EVENT, 'ROTOR_BRAKE'); }
  handle.transmitClientEvent(SimConnectConstants.OBJECT_ID_USER, EVENT, rotorBrake(number, value), HIGHEST_PRIORITY, EventFlag.EVENT_FLAG_GROUPID_IS_PRIORITY);
}
