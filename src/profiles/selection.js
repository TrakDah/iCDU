// SPDX-License-Identifier: GPL-3.0-or-later
// The user's choices on the iPad (docs/architecture.md 8.3 and 8.5): <exe folder>\user\selection.json.
// Written only by iCDU. An assignment ties an identity (normally simObject, "all liveries"; or simObject +
// title, "this livery only") to a profile. A community profile requires approval: the fingerprint of the
// functional configuration is saved, and if it changes the profile is not used until it has been approved again.
import nodeFs from 'node:fs';
import path from 'node:path';

export const SELECTION_SCHEMA = 'icdu-selection/1';
const MAX_ASSIGNMENTS = 200;
const ID = /^[a-z0-9][a-z0-9-]{1,39}$/;   // as schema.js
const FP = /^sha256:[0-9a-f]{64}$/;
const IDENT_FIELDS = ['simObject', 'atcModel', 'title'];

export const emptySelection = () => ({ schema: SELECTION_SCHEMA, assignments: [], allowExperimental: false });

/** Reads and validates the file. An error in an assignment skips it; an error in the file gives an empty selection. */
export function readSelection(file, fs = nodeFs) {
  const errors = [];
  let raw;
  try { raw = fs.readFileSync(file, 'utf8'); } catch (e) { return { selection: emptySelection(), errors: e.code === 'ENOENT' ? [] : [e.message] }; }
  if (raw.length > 256 * 1024) return { selection: emptySelection(), errors: ['selection.json is larger than 256 KiB'] };
  let j;
  try { j = JSON.parse(raw.replace(/^\uFEFF/, '')); } catch (e) { return { selection: emptySelection(), errors: [`selection.json: ${e.message}`] }; }
  if (!j || typeof j !== 'object' || j.schema !== SELECTION_SCHEMA) return { selection: emptySelection(), errors: [`selection.json: schema must be ${SELECTION_SCHEMA}`] };
  const sel = emptySelection();
  sel.allowExperimental = j.allowExperimental === true;
  for (const [i, a] of (Array.isArray(j.assignments) ? j.assignments : []).entries()) {
    if (sel.assignments.length >= MAX_ASSIGNMENTS) { errors.push(`selection.json: more than ${MAX_ASSIGNMENTS} assignments`); break; }
    const err = checkAssignment(a);
    if (err) { errors.push(`selection.json assignments[${i}]: ${err}`); continue; }
    sel.assignments.push(a);
  }
  return { selection: sel, errors };
}

function checkAssignment(a) {
  if (!a || typeof a !== 'object') return 'not an object';
  for (const k of Object.keys(a)) if (!['identity', 'profile', 'fingerprint', 'approvedAt'].includes(k)) return `unknown field ${k}`;
  if (!ID.test(String(a.profile))) return 'profile must be a profile id';
  if (a.fingerprint !== undefined && !FP.test(String(a.fingerprint))) return 'fingerprint must be sha256:<64 hex>';
  if (a.approvedAt !== undefined && typeof a.approvedAt !== 'string') return 'approvedAt must be a string';
  const id = a.identity;
  if (!id || typeof id !== 'object') return 'identity missing';
  const keys = Object.keys(id);
  if (!keys.length || keys.some((k) => !IDENT_FIELDS.includes(k) || typeof id[k] !== 'string' || !id[k] || id[k].length > 200)) return 'identity must have simObject, atcModel or title (strings)';
  return null;
}

/** Writes atomically (temporary file + rename). */
export function writeSelection(file, sel, fs = nodeFs) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify({ schema: SELECTION_SCHEMA, assignments: sel.assignments, allowExperimental: !!sel.allowExperimental }, null, 2) + '\n');
  fs.renameSync(tmp, file);
}

/** The key an assignment is saved under: scope 'aircraft' (all liveries) or 'livery'. */
export function identityKey(id, scope = 'aircraft') {
  if (id.simObject) return scope === 'livery' && id.title ? { simObject: id.simObject, title: id.title } : { simObject: id.simObject };
  if (id.atcModel && scope !== 'livery') return { atcModel: id.atcModel };
  return id.title ? { title: id.title } : null;
}

const eq = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
const sameKey = (a, b) => IDENT_FIELDS.every((k) => (a[k] === undefined) === (b[k] === undefined) && (a[k] === undefined || eq(a[k], b[k])));
const covers = (key, id) => Object.keys(key).every((k) => id[k] && eq(key[k], id[k]));

/** The assignment for an identity: the most specific one (most fields, e.g. simObject + title before simObject). */
export function findAssignment(sel, id) {
  let best = null;
  for (const a of sel.assignments) {
    if (!covers(a.identity, id)) continue;
    if (!best || Object.keys(a.identity).length > Object.keys(best.identity).length) best = a;
  }
  return best;
}

export function setAssignment(sel, key, a) {
  sel.assignments = sel.assignments.filter((x) => !sameKey(x.identity, key));
  sel.assignments.push({ identity: key, ...a });
}
export function removeAssignment(sel, key) {
  const n = sel.assignments.length;
  sel.assignments = sel.assignments.filter((x) => !sameKey(x.identity, key));
  return sel.assignments.length !== n;
}
