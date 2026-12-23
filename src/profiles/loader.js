// SPDX-License-Identifier: GPL-3.0-or-later
// Loading of aircraft profiles (docs/architecture.md, sections 4, 8, 9.2, 10).
//   officialDir\profiles\<folder>\profile.json       official profiles
//   officialDir\profiles\.base\<name>\profile.json   official base profiles
//   userDir\profiles\<folder>\profile.json           community profiles (dot folders, e.g. .template, are skipped)
//   userDir\overrides\<profile-id>.json              personal adjustments
// Every file is read and validated on its own; a broken file never stops others. No code from the profile folders is run:
// only JSON.parse. The order is deterministic (ordinal, case-insensitive name order).
import nodeFs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { validateLayer, validateFull } from './schema.js';
import { mergeLayers, originOf } from './merge.js';

export const LOAD_LIMITS = { profileBytes: 64 * 1024, overrideBytes: 4 * 1024, maxDirs: 200, maxOverrides: 200 };

export const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const byName = (a, b) => { const x = a.toLowerCase(), y = b.toLowerCase(); return x < y ? -1 : x > y ? 1 : a < b ? -1 : a > b ? 1 : 0; };

/**
 * manifest: the core's built-in list of shipped files,
 *   { profiles: { <id>: { sha256, status: 'verified'|'candidate'|'experimental' } }, bases: { <name>: { sha256 } } }.
 * Returns { profiles: [entry], bases: Map, overrides: Map<id, override>, errors: [{ file, path, message }] }.
 * entry = { id, source: 'official'|'community', status, dir, file, sha256, base, profile, modifiedOfficial? }.
 */
export function loadProfiles({ officialDir, userDir, manifest = { profiles: {}, bases: {} }, fs = nodeFs }) {
  const errors = [];
  const report = (file, e) => errors.push({ file, path: e.path ?? '', message: e.message, ...(e.unreadable && { unreadable: true }) });
  const officialIds = new Set(Object.keys(manifest.profiles ?? {}));

  // 1. Official base profiles: only those whose hash matches the manifest are loaded.
  const bases = new Map();
  const baseRoot = officialDir && path.join(officialDir, 'profiles', '.base');
  for (const { name, file, buf } of readProfileDirs(baseRoot, fs, report, { dotDirs: false })) {
    const want = manifest.bases?.[name]?.sha256;
    const hash = sha256(buf);
    if (!want) { report(file, { message: `base profile .base/${name} is not in the built-in manifest and is not loaded` }); continue; }
    if (want !== hash) { report(file, { message: `base profile changed: .base/${name} (checksum does not match); profiles that extend it are not loaded` }); continue; }
    const json = parse(buf, file, report);
    if (!json) continue;
    const errs = validateFull(json, 'base');
    if (errs.length) { errs.forEach((e) => report(file, e)); continue; }
    bases.set(name, { name, file, sha256: hash, value: json });
  }

  // 2. Official and 3. community profiles.
  const profiles = [];
  const seen = new Map();
  const load = (root, source) => {
    for (const { name, file, buf } of readProfileDirs(root, fs, report, { dotDirs: false })) {
      const hash = sha256(buf);
      const json = parse(buf, file, report);
      if (!json) continue;
      const layerErrs = validateLayer(json, 'profile');
      if (layerErrs.length) { layerErrs.forEach((e) => report(file, e)); continue; }
      let entrySource = source, status = 'community', modifiedOfficial = false;
      if (source === 'official') {
        const m = manifest.profiles?.[json.id];
        if (m && m.sha256 === hash) status = ['candidate', 'experimental'].includes(m.status) ? m.status : 'verified';
        else { entrySource = 'community'; modifiedOfficial = true; report(file, { message: `official profile changed or unknown (${json.id ?? name}): treated as a community profile and must be chosen explicitly` }); }
      } else if (officialIds.has(json.id)) {
        report(file, { path: 'id', message: `id ${json.id} is reserved for the official profile; give your profile its own id and choose it on the Profiles page` });
        continue;
      }
      let base = null;
      const layers = [];
      if (json.extends) {
        base = json.extends.slice('.base/'.length);
        const b = bases.get(base);
        if (!b) { report(file, { path: 'extends', message: `base profile ${json.extends} does not exist or is not verified` }); continue; }
        layers.push({ name: json.extends, value: b.value });
      }
      layers.push({ name: path.relative(root, file), value: json });
      const { value, origin } = mergeLayers(layers);
      delete value.extends;
      const errs = validateFull(value);
      if (errs.length) { errs.forEach((e) => report(file, withOrigin(e, origin))); continue; }
      // The base profile's approved state is included: an official profile is verified only if its base profile is too.
      if (seen.has(value.id)) {
        const first = seen.get(value.id);
        if (source === 'official' && first.source === 'official') report(file, { path: 'id', message: `build error: two official profiles with id ${value.id}` });
        else report(file, { path: 'id', message: `duplicate id ${value.id}, ignored (already loaded from ${first.dir})` });
        continue;
      }
      const entry = { id: value.id, source: entrySource, status, dir: name, file, sha256: hash, base, profile: value };
      if (modifiedOfficial) entry.modifiedOfficial = true;
      seen.set(value.id, entry);
      profiles.push(entry);
    }
  };
  if (officialDir) load(path.join(officialDir, 'profiles'), 'official');
  if (userDir) load(path.join(userDir, 'profiles'), 'community');

  // 4. Overrides: the file name is the profile's id. Validated against the override rules and against the profile they apply to.
  const overrides = new Map();
  const ovRoot = userDir && path.join(userDir, 'overrides');
  for (const { name, file, buf } of readOverrideFiles(ovRoot, fs, report)) {
    const json = parse(buf, file, report);
    if (!json) continue;
    const errs = validateLayer(json, 'override');
    if (errs.length) { errs.forEach((e) => report(file, e)); continue; }
    const target = profiles.find((p) => p.id === name);
    if (target) {
      const r = applyOverride(target.profile, json);
      if (r.errors.length) { r.errors.forEach((e) => report(file, e)); continue; }
    }
    overrides.set(name, json);
  }
  return { profiles, bases, overrides, errors };
}

/** Put an override on top of an effective profile. Returns { profile, errors }; on errors the profile applies without the override. */
export function applyOverride(profile, override) {
  if (!override) return { profile, errors: [] };
  const layerErrs = validateLayer(override, 'override');
  if (layerErrs.length) return { profile, errors: layerErrs };
  const { value, origin } = mergeLayers([{ name: 'profil', value: profile }, { name: 'override', value: override }]);
  const errs = validateFull(value);
  if (errs.length) return { profile, errors: errs.map((e) => withOrigin(e, origin)) };
  return { profile: value, errors: [] };
}

function withOrigin(e, origin) {
  const from = originOf(origin, e.path);
  return from ? { ...e, message: `${e.message} (from ${from})` } : e;
}

/** A file or folder that Windows would not let us read right now (locked by an editor, a virus scanner or a sync). */
const unreadable = (e) => ({ message: `could not be read (${e.message})`, unreadable: true });
/** fs.readdirSync that reports instead of throwing. */
function listDir(root, fs, report) { try { return fs.readdirSync(root); } catch (e) { report(root, unreadable(e)); return []; } }

/** Read <root>\<folder>\profile.json safely: no shortcuts/junctions, no dot folders, size and count limits. */
function* readProfileDirs(root, fs, report) {
  const realRoot = realDir(root, fs);
  if (!realRoot) return;
  const names = listDir(root, fs, report).filter((n) => !n.startsWith('.')).sort(byName);
  let count = 0;
  for (const name of names) {
    const dir = path.join(root, name);
    let st;
    try { st = fs.lstatSync(dir); } catch (e) { if (e.code !== 'ENOENT') report(dir, unreadable(e)); continue; }   // ENOENT: just removed
    if (st.isSymbolicLink()) { report(dir, { message: 'shortcuts, links and junctions are not read' }); continue; }
    if (!st.isDirectory()) continue;
    if (++count > LOAD_LIMITS.maxDirs) { report(dir, { message: `more than ${LOAD_LIMITS.maxDirs} profile folders; the rest are not read` }); return; }
    const file = path.join(dir, 'profile.json');
    const buf = readSafe(file, realRoot, LOAD_LIMITS.profileBytes, fs, report, { missingIsError: true });
    if (buf) yield { name, file, buf };
  }
}

function* readOverrideFiles(root, fs, report) {
  const realRoot = realDir(root, fs);
  if (!realRoot) return;
  const names = listDir(root, fs, report).filter((n) => !n.startsWith('.') && n.toLowerCase().endsWith('.json')).sort(byName);
  let count = 0;
  for (const n of names) {
    const file = path.join(root, n);
    const id = n.slice(0, -5);
    if (!/^[a-z0-9][a-z0-9-]{1,39}$/.test(id)) { report(file, { message: 'the file name must be the profile id + .json' }); continue; }
    if (++count > LOAD_LIMITS.maxOverrides) { report(file, { message: `more than ${LOAD_LIMITS.maxOverrides} overrides; the rest are not read` }); return; }
    const buf = readSafe(file, realRoot, LOAD_LIMITS.overrideBytes, fs, report, {});
    if (buf) yield { name: id, file, buf };
  }
}

function realDir(root, fs) {
  if (!root) return null;
  try {
    const st = fs.lstatSync(root);
    if (!st.isDirectory() || st.isSymbolicLink()) return null;
    return fs.realpathSync(root);
  } catch { return null; }
}

function readSafe(file, realRoot, maxBytes, fs, report, { missingIsError }) {
  let st;
  try { st = fs.lstatSync(file); } catch (e) {
    if (e.code !== 'ENOENT') report(file, unreadable(e));
    else if (missingIsError) report(file, { message: 'profile.json is missing; the folder is skipped' });
    return null;
  }
  if (st.isSymbolicLink() || !st.isFile()) { report(file, { message: 'must be a regular file (shortcuts and links are not read)' }); return null; }
  if (st.size > maxBytes) { report(file, { message: `the file is larger than ${maxBytes / 1024} KiB` }); return null; }
  try {
    const real = fs.realpathSync(file);
    if (!real.toLowerCase().startsWith(realRoot.toLowerCase() + path.sep)) { report(file, { message: 'the file is outside the profile folder' }); return null; }
    return fs.readFileSync(file);
  } catch (e) { report(file, unreadable(e)); return null; }
}

/** JSON.parse with line and column in the error message. A BOM is allowed. */
/**
 * Removes // and /* *\/ comments outside strings (JSON with comments, for the template and own profiles).
 * The comments are replaced with spaces, so line and column in error messages match the file.
 */
export function stripComments(s) {
  let out = '', i = 0, inStr = false;
  while (i < s.length) {
    const c = s[i];
    if (inStr) {
      out += c;
      if (c === '\\') { out += s[i + 1] ?? ''; i += 2; continue; }
      if (c === '"') inStr = false;
      i++; continue;
    }
    if (c === '"') { inStr = true; out += c; i++; continue; }
    if (c === '/' && s[i + 1] === '/') { while (i < s.length && s[i] !== '\n') { out += s[i] === '\r' ? '\r' : ' '; i++; } continue; }
    if (c === '/' && s[i + 1] === '*') {
      const end = s.indexOf('*/', i + 2), stop = end < 0 ? s.length : end + 2;
      for (; i < stop; i++) out += s[i] === '\n' || s[i] === '\r' ? s[i] : ' ';
      continue;
    }
    out += c; i++;
  }
  return out;
}

export function parse(buf, file, report) {
  const s = stripComments(buf.toString('utf8').replace(/^\uFEFF/, ''));
  try { return JSON.parse(s); } catch (e) {
    const m = /position (\d+)/.exec(e.message);
    let where = '';
    if (m) {
      const before = s.slice(0, Number(m[1]));
      const line = before.split('\n').length, col = Number(m[1]) - before.lastIndexOf('\n');
      where = `line ${line}, column ${col}: `;
    } else {
      const lc = /line (\d+) column (\d+)/.exec(e.message);
      if (lc) where = `line ${lc[1]}, column ${lc[2]}: `;
    }
    report(file, { message: `${where}invalid JSON (${e.message.replace(/ in JSON at.*| \(line.*$/s, '')})` });
    return null;
  }
}
