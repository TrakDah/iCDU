// SPDX-License-Identifier: GPL-3.0-or-later
// Validation of aircraft profiles, schema icdu-profile/1 (docs/architecture.md, sections 5, 7, 10).
// Two steps: validateLayer() for each layer on its own (profile, base profile, override; partial) and
// validateFull() for the merged result. Both return a list of errors { path, message }; empty = valid.
// Only syntax and structure here; what the commands may mean (namespace, blocks) is checked in commands.js (M2).
import { LAYOUTS, INTEGRATIONS, POPOUTS, SCHEMA_MAJOR } from './registry.js';

const ID = /^[a-z0-9][a-z0-9-]{1,39}$/;
const SEMVER = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/;
const TEXT = /^[\p{L}\p{N} .,:'()/+&#-]*$/u;                // display text: no angle brackets, quotes or control characters
const IDENT_VALUE = /^[\p{L}\p{N} _.()/+-]{1,64}$/u;        // simObject, ATC values, title words
const SIM_OBJECT = /^[\p{L}\p{N} _.()/+-]{4,63}\*$/u;           // or the start of the name, at least 4 characters, and *
const NAMESPACE = /^[A-Z0-9_]{2,32}$/;
export const LVAR = /^L:[A-Za-z0-9_]{1,64}$/;
export const INPUT = /^[A-Z0-9_]{1,64}$/;
const TEMPLATE_PLACEHOLDER = /\{([a-z]+)\}/g;
const TEMPLATES = { letters: ['key'], lsk: ['n', 'side'] };

const TOP = ['schema', 'id', 'name', 'version', 'author', 'extends', 'match', 'layout', 'layoutTweaks', 'screen', 'controls'];
const MATCH = ['simObject', 'preset', 'atcModel', 'titleWords', 'notTitleWords', 'priority'];
const PRESET = /^[\p{L}\p{N} _.()-]{1,40}\/([\p{L}\p{N} _.()-]{1,40}|\*)$/u;
const SCREEN = ['source', 'popout', 'popoutSize', 'lskLines', 'integration'];
const CONTROLS = ['transport', 'namespace', 'pressMs', 'holdMs', 'letters', 'lsk', 'keys', 'rotaries', 'integrationKeys'];
/** Fields a personal override may change (section 5). Everything else gives an error. */
export const OVERRIDE_FIELDS = new Set(['schema', 'name', 'screen.lskLines', 'screen.popoutSize', 'controls.pressMs', 'controls.holdMs',
  'layoutTweaks.labels', 'layoutTweaks.hide']);
export const LIMITS = { name: 40, author: 40, label: 10, listItems: 20, keys: 200 };

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isInt = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;

/** kind: 'profile' | 'base' | 'override'. Partial check: no required fields, but everything present must be right. */
export function validateLayer(obj, kind) {
  const errs = [];
  const err = (path, message) => errs.push({ path, message });
  if (!isObj(obj)) { err('', 'the profile must be a JSON object'); return errs; }
  if (kind === 'override') {
    walkOverride(obj, '', err);
    if (errs.length) return errs;
  }
  for (const k of Object.keys(obj)) if (!TOP.includes(k)) err(k, `unknown field "${k}"`);
  if (kind === 'base' && 'match' in obj) err('match', 'a base profile has no match (it is never loaded as an aircraft of its own)');
  if (kind === 'base' && 'extends' in obj) err('extends', 'a base profile cannot extend another (one level only)');
  checkNulls(obj, '', err);
  if ('schema' in obj) {
    const m = /^icdu-profile\/(\d+)$/.exec(String(obj.schema));
    if (!m) err('schema', 'must be "icdu-profile/1"');
    else if (Number(m[1]) !== SCHEMA_MAJOR) err('schema', `schema "${obj.schema}" is not supported by this version (supports ${SCHEMA_MAJOR})`);
  }
  if ('id' in obj && !(typeof obj.id === 'string' && ID.test(obj.id))) err('id', 'must be 2-40 characters a-z, 0-9 and -, starting with a letter or digit');
  text(obj, 'name', LIMITS.name, err);
  text(obj, 'author', LIMITS.author, err);
  if ('version' in obj && !(typeof obj.version === 'string' && SEMVER.test(obj.version))) err('version', 'must be semver, for example "1.0.0"');
  if ('extends' in obj && !(typeof obj.extends === 'string' && /^\.base\/[a-z0-9][a-z0-9-]{1,39}$/.test(obj.extends))) {
    err('extends', 'must be ".base/<name>" (a-z, 0-9, -)');
  }
  if ('match' in obj) checkMatch(obj.match, err);
  if ('layout' in obj && !Object.hasOwn(LAYOUTS, obj.layout)) err('layout', `unknown layout "${obj.layout}" (available: ${Object.keys(LAYOUTS).join(', ')})`);
  if ('layoutTweaks' in obj) checkTweaks(obj.layoutTweaks, err);
  if ('screen' in obj) checkScreen(obj.screen, err);
  if ('controls' in obj) checkControls(obj.controls, err);
  return errs;
}

/** Full check of a merged profile (or base profile): required fields and relationships. */
export function validateFull(p, kind = 'profile') {
  const errs = validateLayer(p, kind === 'base' ? 'base' : 'profile');
  const err = (path, message) => errs.push({ path, message });
  if (!isObj(p)) return errs;
  for (const k of ['schema', 'id', 'name', 'version', 'layout', 'screen', 'controls']) if (!(k in p)) err(k, 'missing');
  if (kind !== 'base') {
    const m = p.match;
    if (!isObj(m) || !['simObject', 'atcModel', 'titleWords'].some((k) => Array.isArray(m[k]) && m[k].length)) {
      err('match', 'needs at least one of simObject, atcModel or titleWords');
    } else if (m.preset?.length && !m.simObject?.length) {
      err('match.preset', 'only applies together with simObject');
    }
  }
  const layout = LAYOUTS[p.layout];
  const s = p.screen, c = p.controls;
  if (isObj(s)) {
    if (s.source === 'video') {
      if (!s.popout) err('screen.popout', 'missing (video needs a popout type)');
      if ('integration' in s) err('screen.integration', 'only applies to source "integration"');
    } else if (s.source === 'integration') {
      if (!s.integration) err('screen.integration', 'missing');
      for (const k of ['popout', 'popoutSize', 'lskLines']) if (k in s) err(`screen.${k}`, 'only applies to source "video"');
    } else if (!('source' in s)) err('screen.source', 'missing');
  }
  if (isObj(c) && layout) {
    if (!c.transport) err('controls.transport', 'missing');
    if ((c.transport === 'lvar' || c.transport === 'input') && !c.namespace) err('controls.namespace', 'missing');
    if (c.transport === 'integration' && !c.integrationKeys) err('controls.integrationKeys', 'missing (transport "integration")');
    for (const k of ['letters', 'lsk']) {
      if (c[k] && c.transport === 'integration') err(`controls.${k}`, 'does not apply to transport "integration"');
    }
    if (isObj(c.keys)) {
      if (c.transport === 'integration') err('controls.keys', 'does not apply to transport "integration"');
      for (const [k, v] of Object.entries(c.keys)) {
        if (!layout.keys.has(k)) err(`controls.keys.${k}`, `the key does not exist in the layout "${p.layout}"${hint(k, layout.keys)}`);
        else if (c.transport === 'lvar' && !LVAR.test(v)) err(`controls.keys.${k}`, `"${v}" is not an L-var (L:NAME)`);
        else if (c.transport === 'input' && !INPUT.test(v)) err(`controls.keys.${k}`, `"${v}" is not an input event name`);
      }
    }
    if (isObj(c.rotaries)) {
      for (const k of Object.keys(c.rotaries)) {
        if (!layout.rotaries?.has(k)) err(`controls.rotaries.${k}`, `the rotary does not exist in the layout "${p.layout}"`);
      }
    }
  }
  if (isObj(p.layoutTweaks) && layout) {
    const all = new Set([...layout.keys, ...(layout.rotaries ?? [])]);
    for (const k of Object.keys(p.layoutTweaks.labels ?? {})) if (!all.has(k)) err(`layoutTweaks.labels.${k}`, `the key does not exist in the layout "${p.layout}"`);
    for (const k of p.layoutTweaks.hide ?? []) if (!all.has(k)) err('layoutTweaks.hide', `the key "${k}" does not exist in the layout "${p.layout}"`);
  }
  return errs;
}

function walkOverride(obj, prefix, err) {
  for (const [k, v] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${k}` : k;
    if (OVERRIDE_FIELDS.has(path)) continue;
    if (isObj(v) && [...OVERRIDE_FIELDS].some((f) => f.startsWith(path + '.'))) walkOverride(v, path, err);
    else err(path, 'this field cannot be changed in an override (only appearance and timing; see PROFILES.md)');
  }
}

function checkNulls(v, path, err) {
  if (v === null) { err(path, 'null is not allowed (nothing can be deleted)'); return; }
  if (Array.isArray(v)) v.forEach((x, i) => checkNulls(x, `${path}[${i}]`, err));
  else if (isObj(v)) for (const [k, x] of Object.entries(v)) checkNulls(x, path ? `${path}.${k}` : k, err);
}

function text(obj, key, max, err, path = key) {
  if (!(key in obj)) return;
  const v = obj[key];
  if (typeof v !== 'string' || v.length < 1 || v.length > max || !TEXT.test(v)) err(path, `must be 1-${max} characters of plain text`);
}

function checkMatch(m, err) {
  if (!isObj(m)) { err('match', 'must be an object'); return; }
  for (const k of Object.keys(m)) if (!MATCH.includes(k)) err(`match.${k}`, `unknown field "${k}"`);
  for (const k of MATCH.filter((x) => x !== 'priority' && x !== 'preset')) {
    if (!(k in m)) continue;
    const a = m[k];
    if (!Array.isArray(a) || a.length > LIMITS.listItems || !a.every((x) => typeof x === 'string' && (IDENT_VALUE.test(x) || (k === 'simObject' && SIM_OBJECT.test(x))))) {
      err(`match.${k}`, `must be a list of at most ${LIMITS.listItems} strings (1-64 characters, no special characters)`);
    }
  }
  if ('preset' in m && !(Array.isArray(m.preset) && m.preset.length <= LIMITS.listItems && m.preset.every((x) => typeof x === 'string' && PRESET.test(x)))) err('match.preset', 'must be "publisher/preset" or "publisher/*"');
  if ('priority' in m && !isInt(m.priority, -100, 100)) err('match.priority', 'must be an integer -100..100');
}

function checkTweaks(t, err) {
  if (!isObj(t)) { err('layoutTweaks', 'must be an object'); return; }
  for (const k of Object.keys(t)) if (!['labels', 'hide'].includes(k)) err(`layoutTweaks.${k}`, `unknown field "${k}"`);
  if ('labels' in t) {
    if (!isObj(t.labels)) err('layoutTweaks.labels', 'must be an object');
    else for (const k of Object.keys(t.labels)) text(t.labels, k, LIMITS.label, err, `layoutTweaks.labels.${k}`);
  }
  if ('hide' in t && !(Array.isArray(t.hide) && t.hide.length <= LIMITS.keys && t.hide.every((x) => typeof x === 'string'))) {
    err('layoutTweaks.hide', 'must be a list of key ids');
  }
}

function checkScreen(s, err) {
  if (!isObj(s)) { err('screen', 'must be an object'); return; }
  for (const k of Object.keys(s)) if (!SCREEN.includes(k)) err(`screen.${k}`, `unknown field "${k}"`);
  if ('source' in s && !['video', 'integration'].includes(s.source)) err('screen.source', 'must be "video" or "integration"');
  if ('popout' in s && !Object.hasOwn(POPOUTS, s.popout)) err('screen.popout', `unknown popout type "${s.popout}" (available: ${Object.keys(POPOUTS).join(', ')})`);
  if ('integration' in s && !(Object.hasOwn(INTEGRATIONS, s.integration) && INTEGRATIONS[s.integration].screen)) {
    err('screen.integration', `unknown screen integration "${s.integration}"`);
  }
  if ('popoutSize' in s) {
    const z = s.popoutSize;
    if (!isObj(z) || Object.keys(z).some((k) => k !== 'w' && k !== 'h')) err('screen.popoutSize', 'must be { "w": ..., "h": ... }');
    else {
      if ('w' in z && !isInt(z.w, 200, 2000)) err('screen.popoutSize.w', 'must be an integer 200-2000');
      if ('h' in z && !isInt(z.h, 150, 1200)) err('screen.popoutSize.h', 'must be an integer 150-1200');
    }
  }
  if ('lskLines' in s) {
    const l = s.lskLines;
    if (!(Array.isArray(l) && l.length === 2 && l.every((x) => typeof x === 'number' && x >= 0 && x <= 0.3))) {
      err('screen.lskLines', 'must be two numbers 0-0.3, for example [0.060, 0.055]');
    }
  }
}

function checkControls(c, err) {
  if (!isObj(c)) { err('controls', 'must be an object'); return; }
  for (const k of Object.keys(c)) if (!CONTROLS.includes(k)) err(`controls.${k}`, `unknown field "${k}"`);
  if ('transport' in c && !['lvar', 'input', 'integration'].includes(c.transport)) err('controls.transport', 'must be "lvar", "input" or "integration"');
  if ('namespace' in c && !(typeof c.namespace === 'string' && NAMESPACE.test(c.namespace))) err('controls.namespace', 'must be 2-32 characters A-Z, 0-9 and _ (without "L:")');
  if ('pressMs' in c && !isInt(c.pressMs, 40, 1000)) err('controls.pressMs', 'must be an integer 40-1000');
  if ('holdMs' in c && !isInt(c.holdMs, 300, 3000)) err('controls.holdMs', 'must be an integer 300-3000');
  for (const [k, allowed] of Object.entries(TEMPLATES)) {
    if (!(k in c)) continue;
    const v = c[k];
    if (typeof v !== 'string' || v.length > 80) { err(`controls.${k}`, 'must be a string'); continue; }
    const used = [...v.matchAll(TEMPLATE_PLACEHOLDER)].map((m) => m[1]);
    const bad = used.filter((u) => !allowed.includes(u));
    if (bad.length) err(`controls.${k}`, `the placeholder {${bad[0]}} does not exist (allowed: ${allowed.map((a) => `{${a}}`).join(', ')})`);
    else if (!allowed.every((a) => used.includes(a))) err(`controls.${k}`, `the template must contain ${allowed.map((a) => `{${a}}`).join(' and ')}`);
    else if (/[{}]/.test(v.replace(TEMPLATE_PLACEHOLDER, ''))) err(`controls.${k}`, 'unmatched brace in the template');
  }
  if ('keys' in c) {
    if (!isObj(c.keys) || Object.keys(c.keys).length > LIMITS.keys || !Object.values(c.keys).every((v) => typeof v === 'string' && v.length <= 66)) {
      err('controls.keys', `must be an object with at most ${LIMITS.keys} keys, the values strings`);
    }
  }
  if ('rotaries' in c) {
    if (!isObj(c.rotaries)) err('controls.rotaries', 'must be an object');
    else for (const [k, r] of Object.entries(c.rotaries)) {
      const p = `controls.rotaries.${k}`;
      if (!isObj(r) || Object.keys(r).some((x) => !['input', 'min', 'max'].includes(x))) { err(p, 'must be { "input", "min", "max" }'); continue; }
      if (!(typeof r.input === 'string' && INPUT.test(r.input))) err(`${p}.input`, 'must be an input event name');
      if (!isInt(r.min, 0, 9) || !isInt(r.max, 0, 9) || r.min > r.max) err(p, 'min and max must be integers 0-9, min <= max');
    }
  }
  if ('integrationKeys' in c && !(Object.hasOwn(INTEGRATIONS, c.integrationKeys) && INTEGRATIONS[c.integrationKeys].keys)) {
    err('controls.integrationKeys', `unknown key integration "${c.integrationKeys}"`);
  }
}

/** "(did you mean FPLN?)" when a key id resembles one that exists. */
function hint(k, keys) {
  let best = null, bestD = 3;
  for (const x of keys) {
    const d = distance(k, x);
    if (d < bestD) { best = x; bestD = d; }
  }
  return best ? ` (did you mean ${best}?)` : '';
}
function distance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  }
  return d[a.length][b.length];
}
