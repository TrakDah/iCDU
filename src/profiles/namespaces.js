// SPDX-License-Identifier: GPL-3.0-or-later
// The core's namespace register (docs/architecture.md, section 9.1). A namespace is KNOWN when the core
// knows exactly which commands in it belong to the CDU; the lists here correspond to what src/aircraft.js sends today
// (confirmed in the sim or taken from MobiFlight HubHop / the aircraft's own lists, see the comments there).
// Profiles with an unknown namespace, or with commands outside the list, are experimental. The blocks always apply.

const LETTERS = '[A-Z0-9]';
const set = (...xs) => new Set(xs);

function known(transport, exact, patterns = [], rotaries = {}) {
  const re = patterns.map((p) => new RegExp(`^${p}$`));
  return {
    transport,
    allows(name) {
      const r = / \[(\d)\.\.(\d)\]$/.exec(name);
      if (r) {
        const max = rotaries[name.slice(0, r.index)];
        return max != null && Number(r[1]) >= 0 && Number(r[2]) <= max;
      }
      return exact.has(name) || re.some((x) => x.test(name));
    },
  };
}

const INI_A320 = ['DIR', 'PROG', 'PERF', 'INIT', 'DATA', 'FPLAN', 'RADNAV', 'FUEL', 'SEC', 'ATC', 'MENU', 'AIRPORT', 'PREV',
  'NEXT', 'UARROW', 'DOWN', 'DECIMAL', 'PLUS', 'SLASH', 'SPACE', 'OVERFLY', 'CLR'];
const INI_A310 = ['DIR_TO', 'ENGOUT', 'PROG', 'REF', 'INIT', 'FPLAN', 'SEC_PLAN', 'TO_APPR', 'MODE', 'TACT_MODE', 'MENU', 'NEXT',
  'UARROW', 'DOWN', 'DOT', 'MINUS', 'PLUS', 'SLASH', 'CLR'];
const B747 = ['INIT', 'RTE', 'DEPARR', 'ATC', 'VNAV', 'FIX', 'LEGS', 'HOLD', 'FMCCOMM', 'PROG', 'MENU', 'NAVRAD', 'PREVPAGE',
  'NEXTPAGE', 'EXEC', 'CLR', 'DEL', 'SP', 'DOT', 'DIV', 'PLUSMINUS'];
const B787 = ['EXEC', 'DEL', 'SP', 'DOT', 'DIV', 'PLUSMINUS', 'PREVPAGE', 'NEXTPAGE', 'ENTER', 'CLR'];
const B737 = ['INIT', 'RTE', 'DEPARR', 'ATC', 'VNAV', 'FIX', 'LEGS', 'HOLD', 'FMCCOM', 'PROG', 'MENU', 'N1LIMIT', 'PREVPAGE',
  'NEXTPAGE', 'EXEC', 'CLR', 'DEL', 'SP', 'DOT', 'DIV', 'PLUSMINUS'];
const CJ4 = ['TUN', 'DIR', 'FPLN', 'LEGS', 'DEPARR', 'PERF', 'DSPL_MENU', 'MFD_ADV', 'MFD_DATA', 'IDX', 'MSG', 'EXEC',
  'PREVPAGE', 'NEXTPAGE', 'SP', 'DIV', 'DOT', 'PLUSMINUS'];

export const NAMESPACES = {
  INI_MCDU1_: known('lvar', set(...INI_A320.map((k) => `L:INI_MCDU1_${k}`)), [`L:INI_MCDU1_${LETTERS}`, 'L:INI_MCDU1_LSK[1-6][LR]']),
  A310_MCDU1_: known('lvar', set(...INI_A310.map((k) => `L:A310_MCDU1_${k}`)), [`L:A310_MCDU1_${LETTERS}`, 'L:A310_MCDU1_LSK[1-6][LR]']),
  FMC_B747_1_: known('input', set(...B747.map((k) => `FMC_B747_1_BUTTON_${k}`)), [`FMC_B747_1_KEYBOARD_${LETTERS}`, 'FMC_B747_1_SOFTKEY_[LR]_[1-6]']),
  FMC_AS01B_1_: known('input', set(...B787.map((k) => `FMC_AS01B_1_BUTTON_${k}`)), [`FMC_AS01B_1_KEYBOARD_${LETTERS}`]),
  FMC_EV_: known('input', set(...B737.map((k) => `FMC_EV_${k}_1`)), [`FMC_EV_${LETTERS}_1`, 'FMC_EV_[LR][1-6]_1']),
  FMC_CJ4_1_: known('input', set(...CJ4.map((k) => `FMC_CJ4_1_BUTTON_${k}`)), [`FMC_CJ4_1_KEYBOARD_${LETTERS}`, 'FMC_CJ4_1_SOFTKEY_[LR]_[1-6]']),
  AIRLINER_INS_1_: known('input', set(), [], { AIRLINER_INS_1_ROTARY_MODE: 8, AIRLINER_INS_1_ROTARY_AUTO: 2, AIRLINER_INS_1_ROTARY_WPT: 9 }),
};

/**
 * Absolute blocks (9.1): namespaces and commands that start like this are never loaded, regardless of approval.
 * The simulator's own and critical systems. Compared against the name without "L:".
 */
export const BLOCKED_PREFIXES = ['XMLVAR_', 'SIMVAR_', 'SIM_', 'SIMULATION', 'HANDLING_', 'CAMERA', 'PAUSE', 'SLEW', 'TELEPORT',
  'MULTIPLAYER', 'WEATHER', 'ZULU', 'TIME_', 'AIRCRAFT_', 'REFUEL', 'PAYLOAD', 'FUEL', 'ENGINE', 'ENG_', 'FIRE', 'DOOR', 'GEAR',
  'BRAKE', 'PARKING', 'THROTTLE', 'MIXTURE', 'MAGNETO', 'BATTERY', 'APU', 'STARTER', 'GENERATOR', 'ELECTRICAL',
  'EXTERNAL_POWER', 'LIGHT', 'AUTOPILOT', 'AP_'];

/** Words that give an extra warning when approving an experimental profile (whole words between underscores). */
export const WARNING_WORDS = new Set(['FUEL', 'PUMP', 'ENGINE', 'ENG', 'FIRE', 'DOOR', 'GEAR', 'BRAKE', 'BRAKES', 'PARKING',
  'THROTTLE', 'MIXTURE', 'APU', 'STARTER', 'MAGNETO', 'BATTERY', 'BAT', 'GEN', 'GENERATOR', 'LIGHT', 'LIGHTS', 'OXYGEN',
  'EVAC', 'SLIDE', 'CARGO', 'PAYLOAD', 'AUTOPILOT', 'AP', 'PAUSE', 'SLEW', 'CAMERA']);
