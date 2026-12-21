// SPDX-License-Identifier: GPL-3.0-or-later
// Pulses L-vars (1, wait, 0), e.g. to find a key's name:  node tools/pulse-lvar.mjs L:INI_MCDU1_CLR [ms]
import { open, Protocol, RawBuffer, SimConnectDataType, SimConnectConstants } from 'node-simconnect';
const [name, ms = '150'] = process.argv.slice(2);
const { handle } = await open('MSFS-CDU pulse', Protocol.SunRise);
handle.on('exception', (e) => console.log('exception', e.exception));
handle.addToDataDefinition(1, name, 'number', SimConnectDataType.FLOAT64);
const set = (x) => { const b = new RawBuffer(8); b.writeFloat64(x); handle.setDataOnSimObject(1, SimConnectConstants.OBJECT_ID_USER, { buffer: b, arrayCount: 0, tagged: false }); };
set(1); await new Promise((r) => setTimeout(r, Number(ms))); set(0);
await new Promise((r) => setTimeout(r, 200)); handle.close(); console.log('pulsed', name); process.exit(0);
