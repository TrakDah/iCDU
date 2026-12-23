// SPDX-License-Identifier: GPL-3.0-or-later
// SimConnect connection for MSFS-CDU: only what is needed to press CDU keys.
// - the aircraft's title (to choose the key set)
// - the list of input events (name -> hash), fetched again on an aircraft change
// - setInputEvent, and timers that die on an aircraft change/disconnect
// Reconnects automatically every 5 seconds. Based on MSFS-Deck's src/sim.js (the same proven pattern).
import { EventEmitter } from 'node:events';
import { open, Protocol, RawBuffer, SimConnectDataType, SimConnectPeriod, SimConnectConstants } from 'node-simconnect';
import { sendKey } from './pmdg.js';

const DEF_TITLE = 3, REQ_TITLE = 3;
// The aircraft's identity (Sprint 01B, docs/architecture.md 8.1): AircraftLoaded + ATC MODEL + TITLE.
// Read only. AircraftLoaded can point to the previous aircraft just after a change, and TITLE can change during loading
// (M0b), so the identity is read every second until three reads in a row are equal (stable), and again after 15 and 30 s.
const DEF_IDENT = 4, REQ_IDENT = 4, REQ_LOADED = 5;
const IDENT_VARS = ['ATC MODEL'];
const IDENT_POLLS = 20, IDENT_SAME = 3, IDENT_MISSED = 5;

export class Sim extends EventEmitter {
  constructor(log, { autoConnect = true } = {}) {
    super();
    this.log = log;
    this.handle = null;
    this.connected = false;
    this.title = '';
    this.inputHashes = new Map();
    this.session = 0;
    this.timers = new Set();
    this.nextRequestId = 1000;
    this.enumeration = null;
    if (autoConnect) this.connectLoop();
  }

  /** Only a loaded aircraft receives key presses; the main menu is not enough. */
  get ready() { return this.connected && !!this.handle && !!this.title; }

  schedule(fn, delay) {
    const session = this.session;
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      if (this.ready && this.session === session) fn();
    }, delay);
    this.timers.add(timer);
    return timer;
  }

  resetAircraft() {
    this.session++;
    for (const t of this.timers) clearTimeout(t);
    this.timers.clear();
    this.inputHashes.clear();
    this.enumeration = null;
    this.lastEnum = 0;
  }

  async connectLoop() {
    for (;;) {
      if (!this.connected) {
        try { await this.connect(); } catch (e) { this.log.debug?.(`No sim: ${e?.message ?? e}`); }
      }
      await new Promise((r) => setTimeout(r, 5000));
    }
  }

  async connect() {
    const { handle } = await open('MSFS-CDU', Protocol.SunRise);
    this.handle = handle;
    this.connected = true;
    this.log.info('Connected to MSFS');
    this.emit('connected');

    handle.on('exception', (ex) => this.log.debug?.(`SimConnect exception ${ex.exception} (sendId ${ex.sendId})`));
    const lost = (reason) => {
      if (this.handle !== handle) return;
      this.connected = false;
      this.handle = null;
      this.title = '';
      this.lvarDefs = null;   // the data definitions only apply to that connection
      this.resetAircraft();
      this.log.info(`Connection to MSFS lost (${reason})`);
      this.idState = null; this.identity = null;
      this.emit('lost', reason);
      this.emit('aircraft', '');
      handle.close();
    };
    // The reason is logged: quit = the sim is closing; close/error can be a temporary interruption (review suggestion 2026-12-19).
    handle.on('quit', () => lost('quit'));
    handle.on('close', () => lost('close'));
    handle.on('error', (e) => lost(`error: ${e?.message ?? e}`));

    handle.on('simObjectData', (d) => {
      if (this.handle !== handle) return;
      if (d.requestID === REQ_IDENT) {
        this.reading.atcModel = d.data.readString256();
        this.schedule(() => this.evaluateIdentity(), 200);   // the AircraftLoaded answer comes in the same round
        return;
      }
      if (d.requestID !== REQ_TITLE) return;
      const t = d.data.readString256();
      if (t === this.title) return;
      this.resetAircraft();
      this.title = t;
      this.log.info(`Aircraft: ${t}`);
      this.emit('aircraft', t);
      if (!t) { this.idState = null; this.identity = null; this.emit('identity', null); }
      if (t) {
        // Right at the change the aircraft is often not fully loaded: ask at once and again after 5 and 15 s.
        this.refreshInputEvents();
        for (const ms of [5000, 15000]) this.schedule(() => this.refreshInputEvents(), ms);
        this.idState = { key: '', same: 0, polls: 0, emitted: '', stableKey: null, missed: 0, last: null };
        this.identity = { aircraftLoaded: '', atcModel: '', title: t, stable: false };
        this.emit('identity', this.identity);
        this.schedule(() => this.requestIdentity(), 1000);
        for (const ms of [15000, 30000]) this.schedule(() => this.requestIdentity(true), ms);
      }
    });

    handle.on('systemState', (s) => {
      if (this.handle !== handle || s.requestID !== REQ_LOADED) return;
      this.reading.aircraftLoaded = s.dataString;
    });
    handle.on('inputEventsList', (r) => {
      const p = this.enumeration;
      if (this.handle !== handle || !p || r.requestID !== p.id) return;
      for (const e of r.inputEventDescriptors) p.hashes.set(e.name, e.inputEventIdHash);
      p.pages.add(r.entryNumber);
      if (p.pages.size >= r.outOf) {
        this.inputHashes = p.hashes;
        this.enumeration = null;
        this.log.info(`Input events: ${this.inputHashes.size}`);
      }
    });

    handle.addToDataDefinition(DEF_TITLE, 'TITLE', null, SimConnectDataType.STRING256);
    handle.requestDataOnSimObject(REQ_TITLE, DEF_TITLE, SimConnectConstants.OBJECT_ID_USER, SimConnectPeriod.SECOND, 1);
    for (const n of IDENT_VARS) handle.addToDataDefinition(DEF_IDENT, n, null, SimConnectDataType.STRING256);
  }

  /** Read AircraftLoaded and ATC MODEL once. check = a check after the identity has become stable. */
  requestIdentity(check = false) {
    if (!this.ready || (check && !this.idState?.stableKey)) return;
    this.reading = { aircraftLoaded: undefined, check };   // undefined = not answered yet; an empty answer is ''
    this.handle.requestSystemState(REQ_LOADED, 'AircraftLoaded');
    this.handle.requestDataOnSimObject(REQ_IDENT, DEF_IDENT, SimConnectConstants.OBJECT_ID_USER, SimConnectPeriod.ONCE, 0);
  }

  evaluateIdentity() {
    const r = this.reading ?? {}, s = this.idState;
    if (!s) return;
    if (r.aircraftLoaded === undefined) {
      // No answer in time (the sim is busy, often while loading): not a reading, ask again. It must never look like another aircraft.
      if (r.check) { if (++s.missed <= IDENT_MISSED) this.schedule(() => this.requestIdentity(true), 1000); return; }
      if (++s.polls < IDENT_POLLS) { this.schedule(() => this.requestIdentity(), 1000); return; }
      if (s.last) { r.aircraftLoaded = s.last.aircraftLoaded; r.atcModel = s.last.atcModel; }
    } else { s.last = { ...r }; s.missed = 0; }
    const id = { aircraftLoaded: r.aircraftLoaded ?? '', atcModel: r.atcModel ?? '', title: this.title };
    const key = JSON.stringify(id);
    const emit = (stable) => { s.emitted = key; this.identity = { ...id, stable }; this.emit('identity', this.identity); };
    if (r.check) {
      if (key !== s.stableKey) { s.stableKey = key; this.log.warn(`Identity changed after it was stable: ${key}`); emit(true); }
      return;
    }
    if (key === s.key) s.same++; else { s.key = key; s.same = 1; }
    if (s.same >= IDENT_SAME) { s.stableKey = key; this.log.info(`Identity: ${key}`); emit(true); return; }
    if (key !== s.emitted) emit(false);
    if (++s.polls < IDENT_POLLS) this.schedule(() => this.requestIdentity(), 1000);
    else { s.stableKey = key; this.log.warn(`Identity not stable after ${IDENT_POLLS} readings, using: ${key}`); emit(true); }
  }

  refreshInputEvents() {
    if (!this.ready) return;
    this.lastEnum = Date.now();
    const id = this.nextRequestId++;
    this.enumeration = { id, hashes: new Map(), pages: new Set() };
    this.handle.enumerateInputEvents(id);
  }

  /** Set an input event, e.g. ('FMC_B747_1_KEYBOARD_A', 1). */
  input(name, value) {
    if (!this.ready) return false;
    const h = this.inputHashes.get(name);
    if (h === undefined) {
      this.log.warn(`Input event missing: ${name}`);
      if (Date.now() - (this.lastEnum ?? 0) > 3000) this.refreshInputEvents();
      return false;
    }
    this.handle.setInputEvent(h, value);
    return true;
  }

  /** Set an L-var, e.g. ('L:INI_MCDU1_A', 1). SimConnect in MSFS 2024 takes L: names directly in data definitions. */
  setLvar(name, value) {
    if (!this.ready) return false;
    this.lvarDefs ??= new Map();
    let id = this.lvarDefs.get(name);
    if (id === undefined) {
      id = 5000 + this.lvarDefs.size;
      this.handle.addToDataDefinition(id, name, 'number', SimConnectDataType.FLOAT64);
      this.lvarDefs.set(name, id);
    }
    const b = new RawBuffer(8);
    b.writeFloat64(value);
    this.handle.setDataOnSimObject(id, SimConnectConstants.OBJECT_ID_USER, { buffer: b, arrayCount: 0, tagged: false });
    return true;
  }

  /** A key on PMDG's CDU, by its event number (src/pmdg.js). value 1 = press, 0 = release. */
  pmdgKey(number, value) {
    if (!this.ready) return false;
    sendKey(this.handle, number, value);
    return true;
  }

  /** A sequence [{ input|lvar|pmdg, value }, { wait: ms }, ...] or a single command. */
  send(cmd) {
    if (!cmd || !this.ready) return false;
    if (!Array.isArray(cmd) && cmd.pmdg) return this.pmdgKey(cmd.pmdg, cmd.value ?? 1);
    if (!Array.isArray(cmd)) return cmd.lvar ? this.setLvar(cmd.lvar, cmd.value ?? 1) : this.input(cmd.input, cmd.value ?? 1);
    let at = 0;
    for (const c of cmd) {
      if (c?.wait) { at += c.wait; continue; }
      if (at === 0) this.send(c); else this.schedule(() => this.send(c), at);
    }
    return true;
  }
}
