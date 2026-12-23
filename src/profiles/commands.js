// SPDX-License-Identifier: GPL-3.0-or-later
// Sprint 01B M2: the key engine and the semantic check of sim commands
// (docs/architecture.md, sections 5, 8.5 and 9.1).
//  controlFor(profile, key)  the web page's key id -> the same command form as src/aircraft.js ({ lvar } | { input } |
//                            { input, set } | { click } | { pmdg }); undefined = the key does nothing.
//  pressSeq(profile, key, hold)  as aircraft.js: down, wait, up.
//  commandsOf(profile)       all sim commands the profile can send, per key id (for checks and the fingerprint).
//  evaluateCommands(profile) the hybrid model: known/unknown namespace, experimental, absolute blocks.
//  fingerprint(profile)      SHA-256 of the functional configuration (8.5).
// The integrations' keys (H events and clicks) are core code here; a profile can only choose the integration.
import crypto from 'node:crypto';
import { LAYOUTS } from './registry.js';
import { PMDG } from '../pmdg.js';
import { NAMESPACES, BLOCKED_PREFIXES, WARNING_WORDS } from './namespaces.js';

const LETTER = /^[A-Z0-9]$/;
const LSK = /^([LR])([1-6])$/;

/** Keys that the core integrations handle themselves (moved unchanged from src/aircraft.js). */
const INTEGRATION_KEYS = {
  'wt-cdu-747': (k) => (k === 'CLR' ? { click: { h: 'CLR', holdH: 'CLR_Long' } } : undefined),
  'wt-cj4-fmc': (k) => (k === 'CLR' ? { click: { h: 'CLR', holdH: 'CLR_LONG' } } : undefined),
  'wt-787-mfd': (k) => {
    if (LSK.test(k)) return { click: { lsk: k } };
    const pages = { INIT: 'INITREF', RTE: 'RTE', DEPARR: 'DEPARR', ALTN: 'ALTN', VNAV: 'VNAV', FIX: 'FIX', LEGS: 'LEGS',
      HOLD: 'HOLD', FMCCOMM: 'FMCCOMM', PROG: 'PROG', NAVRAD: 'NAVRAD' };
    if (pages[k]) return { click: { page: pages[k] } };
    // Long CLR: the same H event as the WT 747 (CLR_Long); confirmed in the sim 2026-12-21.
    return k === 'CLR' ? { click: { h: 'CLR', holdH: 'CLR_Long' } } : undefined;
  },
  'fbw-mcdu': (k) => {
    const names = { RADNAV: 'RAD', PREV: 'PREVPAGE', NEXT: 'NEXTPAGE' };
    if (!/^([A-Z0-9]|[LR][1-6]|DIR|PROG|PERF|INIT|DATA|FPLN|RADNAV|FUEL|SEC|ATC|MENU|AIRPORT|PREV|NEXT|UP|DOWN|DOT|PLUSMINUS|DIV|SP|OVFY|CLR)$/.test(k)) return undefined;
    return { click: k === 'CLR' ? { h: 'CLR', holdH: 'CLR_Held' } : { h: names[k] ?? k } };
  },
  // The KCCU's names in H:A32NX_KCCU_<L|R>_<key> (FBW's MFD.tsx and InputField.tsx); the side comes from the page.
  'fbw-a380x-mfd': (k) => {
    const names = { CLR: 'BACKSPACE', DIV: 'SLASH', ENTER: 'ENT', EXEC: 'ENT' };
    return /^([A-Z0-9]|DIR|PERF|INIT|NAVAID|CLRINFO|ESC|FPLN|DEST|SECINDEX|SURV|ATCCOM|DOT|PLUSMINUS|SP|CLR|DIV|ENTER|EXEC)$/.test(k) ? { click: { h: names[k] ?? k } } : undefined;
  },
  'ini-l1011': (k) => {
    const m = /^L([1-6])$/.exec(k);
    if (m) return { click: { h: `PAD_PMS_CPT_LSK_${m[1]}` } };
    return /^(PAD_)?(INS_1|PMS_CPT)_[A-Z0-9_]{1,24}$/.test(k) ? { click: { h: k } } : undefined;
  },
  'pmdg-737': (k) => pmdgKey('pmdg-737', k),
  'pmdg-777': (k) => pmdgKey('pmdg-777', k),
};
function pmdgKey(kind, k) {
  return Object.hasOwn(PMDG[kind].keys, k) ? { pmdg: PMDG[kind].keys[k] } : undefined;
}

const wrap = (transport, name) => (transport === 'lvar' ? { lvar: name } : { input: name });
const fill = (tpl, vars) => tpl.replace(/\{(key|n|side)\}/g, (_, v) => vars[v]);

/** The profile's own mapping for a key (without the integration): the command name or undefined. */
function mappedName(c, layout, k) {
  if (!layout.keys.has(k)) return undefined;
  if (c.keys && Object.hasOwn(c.keys, k)) return c.keys[k];
  if (LETTER.test(k) && c.letters) return fill(c.letters, { key: k });
  const m = LSK.exec(k);
  if (m && c.lsk) return fill(c.lsk, { side: m[1], n: m[2] });
  return undefined;
}

export function controlFor(profile, key) {
  const k = String(key ?? '').toUpperCase();
  const c = profile?.controls, layout = LAYOUTS[profile?.layout];
  if (!c || !layout) return undefined;
  if (layout.keys.has(k) && profile.layoutTweaks?.hide?.includes(k)) return undefined;
  // Knobs: "<knob>_<position>", the position within the profile's min..max.
  const r = /^(.+)_(\d)$/.exec(k);
  if (r && c.rotaries && Object.hasOwn(c.rotaries, r[1])) {
    const { input, min, max } = c.rotaries[r[1]], v = Number(r[2]);
    return v >= min && v <= max ? { input, set: v } : undefined;
  }
  const viaIntegration = c.integrationKeys && INTEGRATION_KEYS[c.integrationKeys]?.(k);
  if (viaIntegration) return viaIntegration;
  if (c.transport === 'integration') return undefined;
  const name = mappedName(c, layout, k);
  return name ? wrap(c.transport, name) : undefined;
}

const holdMs = (p, hold) => (hold ? p?.controls?.holdMs ?? 1200 : p?.controls?.pressMs ?? 80);
export function pressSeq(profile, key, hold = false) {
  const c = controlFor(profile, key);
  if (!c) return null;
  if (c.set != null) return [{ input: c.input, value: c.set }];
  return [{ ...c, value: 1 }, { wait: holdMs(profile, hold) }, { ...c, value: 0 }];
}

/** All sim commands the profile itself can send (not the integration's): { key id: name }, sorted. */
export function commandsOf(profile) {
  const c = profile?.controls ?? {}, layout = LAYOUTS[profile?.layout];
  const out = {};
  if (!layout) return out;
  if (c.transport === 'lvar' || c.transport === 'input') {
    for (const k of [...layout.keys].sort()) {
      if (c.integrationKeys && INTEGRATION_KEYS[c.integrationKeys]?.(k)) continue;   // the integration takes the key
      const n = mappedName(c, layout, k);
      if (n) out[k] = n;
    }
  }
  for (const [k, r] of Object.entries(c.rotaries ?? {}).sort()) out[k] = `${r.input} [${r.min}..${r.max}]`;
  return out;
}

const bare = (name) => name.replace(/^L:/, '').replace(/ \[\d\.\.\d\]$/, '');

/**
 * The hybrid model (9.1). Returns { namespace, known, experimental, violations, outsideAllow, warnings, commands }.
 * violations = absolute blocks: the profile may not be loaded at all. experimental = requires allowExperimental + its own approval.
 */
export function evaluateCommands(profile) {
  const c = profile?.controls ?? {};
  const commands = commandsOf(profile);
  const ns = c.namespace ?? null;
  const violations = [], outsideAllow = [], warnings = [];
  for (const p of BLOCKED_PREFIXES) {
    if (ns && ns.startsWith(p)) violations.push(`namespace "${ns}" is blocked (it controls the simulator or critical systems)`);
  }
  for (const [k, name] of Object.entries(commands)) {
    const b = bare(name);
    if (!ns || !b.startsWith(ns)) violations.push(`${k}: "${name}" does not start with the namespace "${ns ?? '(missing)'}"`);
    for (const p of BLOCKED_PREFIXES) if (b.startsWith(p)) violations.push(`${k}: "${name}" is blocked`);
  }
  const reg = ns ? NAMESPACES[ns] : undefined;
  const known = !!reg && reg.transport === transportOf(c);
  if (known) {
    for (const [k, name] of Object.entries(commands)) if (!reg.allows(name)) outsideAllow.push(`${k}: ${name}`);
  }
  if (!known) {
    for (const [k, name] of Object.entries(commands)) {
      const words = bare(name).slice(ns?.length ?? 0).split('_');
      const hit = words.find((w) => WARNING_WORDS.has(w));
      if (hit) warnings.push(`${k}: "${name}" contains "${hit}"`);
    }
    if (ns && !/(MCDU|CDU|FMC|FMS|INS|PMS)/.test(ns)) warnings.push(`namespace "${ns}" does not look like a CDU`);
  }
  const hasOwnCommands = Object.keys(commands).length > 0;
  return {
    namespace: ns, known, experimental: hasOwnCommands && (!known || outsideAllow.length > 0),
    violations, outsideAllow, warnings, commands,
  };
}
const transportOf = (c) => (c.transport === 'integration' ? 'input' : c.transport);   // knobs are input events

/** Fingerprint of the functional configuration (8.5): not changed by name, alignment, size, labels or timings. */
export function fingerprint(profile) {
  const p = profile ?? {}, s = p.screen ?? {}, c = p.controls ?? {};
  const functional = {
    layout: p.layout ?? null,
    screen: { source: s.source ?? null, popout: s.popout ?? null, integration: s.integration ?? null },
    controls: { transport: c.transport ?? null, namespace: c.namespace ?? null, integrationKeys: c.integrationKeys ?? null },
    commands: commandsOf(p),
  };
  return 'sha256:' + crypto.createHash('sha256').update(canonical(functional)).digest('hex');
}
function canonical(v) {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join(',')}}`;
  return JSON.stringify(v);
}
