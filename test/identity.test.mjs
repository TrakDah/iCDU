// SPDX-License-Identifier: GPL-3.0-or-later
// Sprint 01B M3: aircraft identity and choice of profile against measured data from M0b (MSFS 2024, 2026-12-21).
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseAircraftLoaded, normalizeAtcModel, makeIdentity, matchRank, RANK } from '../src/profiles/identity.js';
import { PROFILES, profileFor as oldProfileFor } from './reference/aircraft-m0.js';
import { store, profileFor } from './helpers/profiles.mjs';

const P = (s) => `SimObjects\\Airplanes\\${s}\\aircraft.CFG`;
// [TITLE, AircraftLoaded (without SimObjects\Airplanes\ and \aircraft.CFG), ATC MODEL, expected profile]
const MEASURED = [
  ['A310', 'a310-300\\presets\\inibuilds\\a310 passenger\\config', 'ATCCOM.AC_MODEL A310.0.text', 'a310-ini'],
  ['A320neo V2', 'microsoft-a320neo\\presets\\inibuilds\\a20n\\config', 'ATCCOM.AC_MODEL_A20N.0.text', 'a320-ini'],
  ['A320neo V2 VIP', 'microsoft-a320neo\\presets\\inibuilds\\a20n_vip\\config', 'ATCCOM.AC_MODEL_A20N.0.text', 'a320-ini'],
  ['FlyByWire A320neo F10 Johan Rod Ghost', 'FlyByWire_A320_NEO', 'ATCCOM.AC_MODEL_A20N.0.text', 'fbw-a32nx'],
  ['Airbus A320 Neo FlyByWire', 'FlyByWire_A320_NEO', 'ATCCOM.AC_MODEL_A20N.0.text', 'fbw-a32nx'],
  ['Airbus A320neo FlyByWire', 'FlyByWire_A320_NEO', 'ATCCOM.AC_MODEL_A20N.0.text', 'fbw-a32nx'],
  ['A330-300 (GE)', 'microsoft-a330\\presets\\inibuilds\\a330-300 (ge)\\config', '', 'a330-ini'],
  ['FlyByWire A380X', 'FlyByWire_A380_842', 'ATCCOM.AC_MODEL A380.0.text', 'fbw-a380x'],
  ['Pride A380X', 'FlyByWire_A380_842', 'ATCCOM.AC_MODEL A380.0.text', 'fbw-a380x'],
  ['A400M Cargo', 'a400m\\presets\\inibuilds\\a400m_cargo\\config', 'A400M', undefined],
  ['737 Max 8 Passengers', 'asobo_b737max\\presets\\asobo\\b737max8_passengers\\config', 'N738B', 'b737-wt'],
  ['747-8i', 'asobo_b747_8i\\presets\\microsoft\\a_b747_8_passenger\\config', 'ATCCOM.AC_MODEL_B748.0.text', 'b747-wt'],
  ['Boeing 787-9 (RR) HorizonSim House', 'HorizonSim_B787_9_TRENT', 'B789', 'b787-wt'],
  ['Boeing 787-9 (GE) HorizonSim House', 'HorizonSim_B787_9_GENX', 'B789', 'b787-wt'],
  ['Cessna Citation CJ4', 'asobo_cj4\\presets\\asobo\\cj4\\config', 'ATCCOM.AC_MODEL_C25C.0.text', 'cj4-wt'],
  ['A321', 'microsoft-a321\\presets\\inibuilds\\a21n\\config', 'ATCCOM.AC_MODEL_A20N.0.text', 'a321-ini'],
  ['B787 10 Orbit Livery', 'Asobo_B787_10', 'ATCCOM.AC_MODEL_B78X.0.text', 'b787-wt'],
  ['L1011-500 Cabin w/ Lounge', 'inibuilds-l1011\\presets\\inibuilds\\l1011-500-stair\\config', '', 'l1011-ini'],
];

test('Identity: AircraftLoaded gives simObject and preset; ATC MODEL is normalized', () => {
  assert.deepEqual(parseAircraftLoaded(P('a310-300\\presets\\inibuilds\\a310 passenger\\config')), { simObject: 'a310-300', preset: 'inibuilds/a310 passenger' });
  assert.deepEqual(parseAircraftLoaded(P('FlyByWire_A320_NEO')), { simObject: 'FlyByWire_A320_NEO', preset: '' });
  assert.deepEqual(parseAircraftLoaded(''), { simObject: '', preset: '' });
  assert.deepEqual(parseAircraftLoaded('SimObjects\\Airplanes\\aircraft.cfg'), { simObject: '', preset: '' });
  assert.equal(normalizeAtcModel('ATCCOM.AC_MODEL_A20N.0.text'), 'A20N');
  assert.equal(normalizeAtcModel('ATCCOM.AC_MODEL A310.0.text'), 'A310');
  assert.equal(normalizeAtcModel('B789'), 'B789');
});

test('Identity: every measured aircraft gets the right profile (or none)', () => {
  for (const [title, loaded, atc, want] of MEASURED) {
    const p = profileFor(title, { aircraftLoaded: P(loaded), atcModel: atc });
    assert.equal(p?.id, want, title);
  }
});

test('Identity: implementations sharing a SimObject are told apart by preset; liveries do not matter', () => {
  // Asobo's own A320neo (not measured; assumed path): the same SimObject as iniBuilds but a different publisher.
  assert.equal(profileFor('Airbus A320neo', { aircraftLoaded: P('microsoft-a320neo\\presets\\asobo\\a320neo\\config') }), undefined);
  // Even if the title were to resemble iniBuilds, the path decides when the profile declares simObject.
  assert.equal(profileFor('A320neo V2', { aircraftLoaded: P('microsoft-a320neo\\presets\\asobo\\a320neo\\config') }), undefined);
  assert.equal(profileFor('Some Livery', { aircraftLoaded: P('a310-300\\presets\\inibuilds\\a310 freighter\\config') })?.id, 'a310-ini');
  assert.equal(profileFor('Some Livery', { aircraftLoaded: P('FlyByWire_A320_NEO') })?.id, 'fbw-a32nx');
});

test('Identity: rank order simObject+preset > simObject > atcModel > title', () => {
  const id = makeIdentity({ aircraftLoaded: P('microsoft-a330\\presets\\inibuilds\\a330-300 (ge)\\config'), title: 'A330' });
  assert.equal(matchRank({ simObject: ['microsoft-a330'], preset: ['inibuilds/*'] }, id).rank, RANK.simObjectPreset);
  assert.equal(matchRank({ simObject: ['microsoft-a330'] }, id).rank, RANK.simObject);
  assert.equal(matchRank({ atcModel: ['A330'] }, makeIdentity({ atcModel: 'ATCCOM.AC_MODEL_A330.0.text', title: 'x' })).rank, RANK.atcModel);
  assert.equal(matchRank({ titleWords: ['A330'] }, id).rank, RANK.title);
  assert.equal(matchRank({ simObject: ['microsoft-a330'], preset: ['asobo/*'] }, id), null);
  assert.equal(matchRank({ titleWords: ['A33'] }, id), null, 'whole words only');
  assert.equal(matchRank({ titleWords: ['A3.0'] }, id), null, 'no regex from profiles');
  assert.equal(matchRank({ titleWords: ['A330'], notTitleWords: ['A330'] }, id), null);
});

test('Identity: title-only (before AircraftLoaded is stable) picks the same profile as before the migration', () => {
  const titles = ['B787 10 Orbit Livery', '787-10', 'Boeing 787-9 (RR) HorizonSim House', '737 Max 8 BBJ', '737 Max 8 Passengers',
    'A330-300 (GE)', 'L1011-500 Cabin w/ Lounge', 'FlyByWire A320neo F10 Johan Rod Ghost', 'Cessna Citation CJ4', 'A321', 'A310',
    'A320neo V2', 'A320neo V2 VIP', '747-8i', '747-8F', 'Boeing 747-8i', 'Cessna 172', 'A400M Cargo', ''];
  for (const t of titles) assert.equal(profileFor(t)?.id, oldProfileFor(t)?.id, t);
  assert.equal(profileFor('FlyByWire A380X')?.id, 'fbw-a380x');   // added after the migration
});

test('Identity: all official profiles load without errors', () => {
  assert.deepEqual(store.errors, []);
  assert.equal(store.entries.length, PROFILES.length + 3);   // + the A380X and PMDG 737 and 777, added after the reference
});
