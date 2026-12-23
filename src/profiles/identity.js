// SPDX-License-Identifier: GPL-3.0-or-later
// Aircraft identity and choice of profile (docs/architecture.md, sections 8.1–8.2, locked 2026-12-21
// after measurement M0b). The identity is built from AircraftLoaded (the path to aircraft.cfg), ATC MODEL and TITLE.
//   simObject  the folder after SimObjects\<category>\     e.g. microsoft-a320neo, FlyByWire_A320_NEO
//   preset     <publisher>/<preset> for MSFS 2024 aircraft  e.g. inibuilds/a20n (empty for older packages)
// Ranking: simObject + preset > simObject > atcModel > titleWords. If a profile declares simObject and the sim
// has a simObject, only that decides (no fallback on the title), so that e.g. Asobo's and iniBuilds' A320neo are told apart.
// All comparisons are exact and case-insensitive, except that a simObject may end with * (the start of the name); title words are matched as whole words (the core's own, escaped regex).

/** { simObject, preset } from AircraftLoaded, e.g. "SimObjects\\Airplanes\\a310-300\\presets\\inibuilds\\a310 passenger\\config\\aircraft.CFG". */
export function parseAircraftLoaded(p) {
  const parts = String(p ?? '').split(/[\\/]+/).filter(Boolean);
  const i = parts.findIndex((x) => x.toLowerCase() === 'simobjects');
  if (i < 0 || parts.length < i + 3) return { simObject: '', preset: '' };
  const simObject = parts[i + 2];
  const rest = parts.slice(i + 3);
  const preset = rest[0]?.toLowerCase() === 'presets' && rest.length >= 3 ? `${rest[1]}/${rest[2]}` : '';
  return { simObject: /\.cfg$/i.test(simObject) ? '' : simObject, preset };
}

/** "ATCCOM.AC_MODEL_A20N.0.text" and "ATCCOM.AC_MODEL A310.0.text" -> "A20N"/"A310"; anything else unchanged. */
export function normalizeAtcModel(s) {
  const t = String(s ?? '').trim();
  const m = /^ATCCOM\.AC_MODEL[ _](.+?)\.0\.text$/i.exec(t);
  return m ? m[1] : t;
}

export function makeIdentity({ aircraftLoaded = '', atcModel = '', title = '' } = {}) {
  return { ...parseAircraftLoaded(aircraftLoaded), atcModel: normalizeAtcModel(atcModel), title: String(title ?? '') };
}

const eq = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** A simObject in a profile: exact, or the start of the name with * last ("PMDG 737*": one folder per variant). */
const simObjectMatches = (pattern, so) => (pattern.endsWith('*') ? so.toLowerCase().startsWith(pattern.slice(0, -1).toLowerCase()) : eq(pattern, so));
const hasPhrase = (title, phrase) => new RegExp(`(^|[^\\p{L}\\p{N}])${esc(phrase)}(?=$|[^\\p{L}\\p{N}])`, 'iu').test(title);
function presetMatches(pattern, preset) {
  const [pub, name] = pattern.split('/');
  const [ip, iname] = preset.split('/');
  return !!preset && eq(pub, ip) && (name === '*' || eq(name, iname));
}

export const RANK = { simObjectPreset: 4, simObject: 3, atcModel: 2, title: 1 };

/** How well a profile's match fits the identity: { rank, words } or null. */
export function matchRank(match, id) {
  if (!match) return null;
  const t = id.title ?? '';
  if ((match.notTitleWords ?? []).some((w) => hasPhrase(t, w))) return null;
  const so = match.simObject ?? [];
  if (so.length && id.simObject) {
    if (!so.some((x) => simObjectMatches(x, id.simObject))) return null;
    const pr = match.preset ?? [];
    if (!pr.length) return { rank: RANK.simObject, words: 0 };
    return pr.some((x) => presetMatches(x, id.preset)) ? { rank: RANK.simObjectPreset, words: 0 } : null;
  }
  if ((match.atcModel ?? []).some((x) => id.atcModel && eq(x, id.atcModel))) return { rank: RANK.atcModel, words: 0 };
  const words = (match.titleWords ?? []).filter((w) => hasPhrase(t, w)).length;
  return words ? { rank: RANK.title, words } : null;
}

/**
 * The best profile for the identity among entries (from loader.js). Only official ones are chosen automatically (8.2);
 * matching community profiles are returned as suggestions. Order: rank, priority, number of words, id.
 * Returns { entry, rank, candidates, suggestions }.
 */
export function selectProfile(entries, id) {
  const scored = [];
  for (const e of entries) {
    const r = matchRank(e.profile.match, id);
    if (r) scored.push({ e, ...r, priority: e.profile.match?.priority ?? 0 });
  }
  const order = (a, b) => b.rank - a.rank || b.priority - a.priority || b.words - a.words || (a.e.id < b.e.id ? -1 : 1);
  const official = scored.filter((s) => s.e.source === 'official').sort(order);
  const community = scored.filter((s) => s.e.source !== 'official').sort(order);
  return {
    entry: official[0]?.e ?? null,
    rank: official[0]?.rank ?? 0,
    candidates: official.map((s) => s.e.id),
    suggestions: community.map((s) => s.e.id),
  };
}
