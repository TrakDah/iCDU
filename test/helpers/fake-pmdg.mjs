// SPDX-License-Identifier: GPL-3.0-or-later
// A pretend PMDG CDU for the tests: screens in PMDG's byte layout and a SimConnect handle that records the calls.
import { EventEmitter } from 'node:events';
import { RawBuffer } from 'node-simconnect';
import { COLS, ROWS, SCREEN_BYTES } from '../../src/pmdg.js';

/** rows: up to 14 strings, or lists of [text, colour, flags]. Written column by column, as PMDG does. */
export function screenBytes(rows, { power = true } = {}) {
  const b = Buffer.alloc(SCREEN_BYTES);
  for (let r = 0; r < ROWS; r++) {
    const parts = typeof rows[r] === 'string' ? [[rows[r], 0, 0]] : rows[r] ?? [];
    let c = 0;
    for (const [text, colour = 0, flags = 0] of parts) for (const ch of text) {
      if (c < COLS) b.set([ch.charCodeAt(0), colour, flags], (c * ROWS + r) * 3);
      c++;
    }
    for (; c < COLS; c++) b[(c * ROWS + r) * 3] = 0x20;
  }
  b[SCREEN_BYTES - 1] = power ? 1 : 0;
  return b;
}

export class FakeHandle extends EventEmitter {
  calls = [];
  names(fn) { return this.calls.filter((c) => c[0] === fn); }
  sendClientData(requestID, bytes) { this.emit('clientData', { requestID, data: new RawBuffer(Buffer.from(bytes)) }); }
}
for (const fn of ['mapClientDataNameToID', 'addToClientDataDefinition', 'requestClientData', 'mapClientEventToSimEvent', 'transmitClientEvent']) {
  FakeHandle.prototype[fn] = function (...a) { this.calls.push([fn, ...a]); };
}
