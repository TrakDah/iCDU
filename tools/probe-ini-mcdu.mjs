// SPDX-License-Identifier: GPL-3.0-or-later
// Tests whether the iniBuilds aircraft in the sim publishes the MCDU screen as SimConnect client data
// (the way MobiFlight's ini_a300/ini_a340 scripts read it: 24 x 14 characters, 3 bytes per character: symbol, colour, flags).
//   node tools/probe-ini-mcdu.mjs
import { open, Protocol } from 'node-simconnect';

const NAMES = ['MobiFlight.Command', 'iniAirbusMCDU_1', 'iniAirbusMCDU_2', 'A320MCDU', 'A340MCDU', 'A330MCDU'];
const SIZE = 24 * 14 * 3;
const { handle } = await open('MSFS-CDU probe', Protocol.SunRise);
handle.on('exception', (e) => console.log('exception', e.exception, 'sendId', e.sendId));
NAMES.forEach((name, i) => {
  handle.mapClientDataNameToID(name, 100 + i);
  handle.addToClientDataDefinition(200 + i, 0, SIZE);
  handle.requestClientData(100 + i, 300 + i, 200 + i, 4 /* SECOND */, 0);
});
const seen = new Set();
handle.on('clientData', (d) => {
  const i = d.requestID - 300;
  if (seen.has(i)) return;
  seen.add(i);
  const b = d.data.readBytes(SIZE);
  const rows = [];
  for (let r = 0; r < 14; r++) {
    let s = '';
    for (let c = 0; c < 24; c++) { const ch = b[(r * 24 + c) * 3]; s += ch >= 32 && ch < 127 ? String.fromCharCode(ch) : ' '; }
    rows.push(s);
  }
  const colors = [...new Set(Array.from({ length: 336 }, (_, k) => b[k * 3 + 1]))];
  console.log(`== ${NAMES[i]} (row by row), colour codes ${colors.join(',')}\n` + rows.map((x) => '|' + x + '|').join('\n'));
});
setTimeout(() => { console.log('answer from:', [...seen].map((i) => NAMES[i]).join(', ') || 'none'); handle.close(); process.exit(0); }, 4000);
