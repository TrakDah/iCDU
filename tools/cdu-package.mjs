// SPDX-License-Identifier: GPL-3.0-or-later
// layout.json for the sim package sim-package/z-msfsdeck-cdu (the remote CDU, see README.md).
//   node tools/cdu-package.mjs                          rewrites the tracked layout.json in the source tree
//   node tools/cdu-package.mjs "D:\MSFS2024\Community"  copies the package there and writes layout.json in the copy only
// The build (tools/build-exe.mjs) calls writeLayout() on its own copy in dist/, so building never changes the working copy
// (docs/REPRODUCIBILITY.md).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const packageDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'sim-package', 'z-msfsdeck-cdu');
const skip = new Set(['layout.json', 'manifest.json']);
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
  e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]);
// Windows FILETIME (100 ns since 1601-01-01), like MSFS's own layout.json.
const filetime = (ms) => (BigInt(Math.round(ms)) * 10000n + 116444736000000000n).toString();

/** Writes <dir>/layout.json from the files in dir (path, size and modification time) and returns the number of entries. */
export function writeLayout(dir) {
  const content = walk(dir)
    .filter((f) => !skip.has(path.relative(dir, f)))
    .map((f) => { const st = fs.statSync(f); return { path: path.relative(dir, f).split(path.sep).join('/'), size: st.size, date: Number(filetime(st.mtimeMs)) }; });
  fs.writeFileSync(path.join(dir, 'layout.json'), JSON.stringify({ content }, null, 2) + '\n');
  return content.length;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const community = process.argv[2];
  if (!community) {
    console.log(`layout.json: ${writeLayout(packageDir)} files`);
  } else {
    if (!fs.existsSync(community)) { console.error(`Cannot find ${community}`); process.exit(1); }
    const dest = path.join(community, 'z-msfsdeck-cdu');
    fs.cpSync(packageDir, dest, { recursive: true });
    console.log(`layout.json: ${writeLayout(dest)} files`);
    console.log(`Copied to ${dest}. Restart the sim: Community packages are only loaded at startup.`);
  }
}
