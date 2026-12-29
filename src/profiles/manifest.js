// SPDX-License-Identifier: GPL-3.0-or-later
// The manifest of official profiles (docs/architecture.md, section 9.2): SHA-256 for every
// shipped profile.json, both profiles and base profiles in .base, plus the status per profile. The build
// (tools/build-exe.mjs) computes it from profiles/ and embeds it in the exe (__ICDU_PROFILE_MANIFEST__).
// When the code is run directly with node, it is computed from the repo's profiles/ at startup.
/* global __ICDU_PROFILE_MANIFEST__ */
import nodeFs from 'node:fs';
import path from 'node:path';
import { sha256 } from './loader.js';

/** The status is owned by the core, not by the profile. verified = tested in the sim; candidate =
 * release candidate: works in the sim, a few points left to confirm; experimental = shipped but not fully tested, or not at all. */
export const OFFICIAL_STATUS = {
  'a320-ini': 'verified', 'a321-ini': 'verified', 'a330-ini': 'verified', 'a310-ini': 'verified',
  'b737-wt': 'verified', 'b747-wt': 'verified', 'b787-wt': 'verified', 'cj4-wt': 'verified', 'fbw-a32nx': 'verified',
  'pmdg-777': 'verified',   // in the 777-200LR (2026-12-29)
  'fbw-a380x': 'candidate',
  'l1011-ini': 'experimental', 'pmdg-737': 'experimental',
};

export function buildManifest(profilesDir, fs = nodeFs) {
  const m = { schema: 'icdu-manifest/1', profiles: {}, bases: {} };
  const read = (dir) => fs.readFileSync(path.join(dir, 'profile.json'));
  for (const name of fs.readdirSync(profilesDir).sort()) {
    const dir = path.join(profilesDir, name);
    if (name === '.base') {
      for (const b of fs.readdirSync(dir).sort()) m.bases[b] = { sha256: sha256(read(path.join(dir, b))) };
      continue;
    }
    if (name.startsWith('.') || !fs.statSync(dir).isDirectory()) continue;
    const buf = read(dir);
    const { id } = JSON.parse(buf.toString('utf8'));
    if (id !== name) throw new Error(`profiles/${name}: id "${id}" must be the same as the folder name`);
    if (!OFFICIAL_STATUS[id]) throw new Error(`profiles/${name}: no status in OFFICIAL_STATUS`);
    m.profiles[id] = { sha256: sha256(buf), status: OFFICIAL_STATUS[id] };
  }
  return m;
}

/** The embedded manifest, or (development) one computed from profilesDir. */
export function officialManifest(profilesDir) {
  return typeof __ICDU_PROFILE_MANIFEST__ === 'object' ? __ICDU_PROFILE_MANIFEST__ : buildManifest(profilesDir);
}
