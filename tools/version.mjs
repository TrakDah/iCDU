// SPDX-License-Identifier: GPL-3.0-or-later
// One version source (sprint 01, IC-01): package.json's version + commit, e.g. "0.2.0-dev+8d57a57" or
// "0.2.0-dev+8d57a57.dirty" if the working copy has changes. Used by the build (exe, folder names, zip, VERSION.txt).
import { execFileSync } from 'node:child_process';

/** The version string from the base version, the short commit hash and whether the working copy is changed. */
export function versionString(base, hash, dirty) {
  return `${base}+${hash || 'nogit'}${dirty ? '.dirty' : ''}`;
}

/** File-name-safe form: "+" becomes "-" (zip and folder names). */
export const fileVersion = (v) => v.replace(/\+/g, '-');

/** The Community package's package_version must be X.Y.Z: "0.2.0-dev+abc" -> "0.2.0". */
export const packageVersion = (base) => (/^(\d+\.\d+\.\d+)/.exec(base) ?? [, '0.0.0'])[1];

/** Reads git in root. A local src.zip (a private archive, not part of the repo) does not count as a change. */
export function gitInfo(root) {
  const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8' }).trim();
  try {
    const hash = git('rev-parse', '--short=7', 'HEAD');
    const dirty = git('status', '--porcelain').split('\n').filter((l) => l && !/\bsrc\.zip$/.test(l)).length > 0;
    return { hash, dirty };
  } catch { return { hash: '', dirty: false }; }
}
