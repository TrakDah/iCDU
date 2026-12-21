// SPDX-License-Identifier: GPL-3.0-or-later
// Tests the iniBuilds A320 V2 MCDU keys as L-vars via SimConnect: A (the scratchpad gets an A), then CLR.
// Reads the L-var before and after to see whether the aircraft resets it itself (= is writing 1 enough?).
//   node tools/probe-ini-keys.mjs
import { open, Protocol, RawBuffer, SimConnectDataType, SimConnectConstants, SimConnectPeriod } from 'node-simconnect';

const { handle } = await open('MSFS-CDU keys', Protocol.SunRise);
handle.on('exception', (e) => console.log('exception', e.exception, 'sendId', e.sendId));
const vars = ['L:INI_MCDU1_A', 'L:INI_MCDU1_CLR'];
vars.forEach((v, i) => handle.addToDataDefinition(10 + i, v, 'number', SimConnectDataType.FLOAT64));
const values = {};
handle.on('simObjectData', (d) => { values[vars[d.requestID - 20]] = d.data.readFloat64(); });
const read = () => vars.forEach((v, i) => handle.requestDataOnSimObject(20 + i, 10 + i, SimConnectConstants.OBJECT_ID_USER, SimConnectPeriod.ONCE, 0));
const set = (i, x) => { const b = new RawBuffer(8); b.writeFloat64(x); handle.setDataOnSimObject(10 + i, SimConnectConstants.OBJECT_ID_USER, { buffer: b, arrayCount: 0, tagged: false }); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

read(); await wait(300); console.log('before', JSON.stringify(values));
set(0, 1); await wait(50); read(); await wait(300); console.log('after A=1', JSON.stringify(values));
await wait(1500); read(); await wait(300); console.log('1.5 s later', JSON.stringify(values));
set(0, 0); await wait(1000);
set(1, 1); await wait(50); read(); await wait(300); console.log('after CLR=1', JSON.stringify(values));
await wait(500); set(1, 0); read(); await wait(300); console.log('slut', JSON.stringify(values));
handle.close(); process.exit(0);
