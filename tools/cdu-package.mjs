// SPDX-License-Identifier: GPL-3.0-or-later
// Writes layout.json for the sim package sim-package/z-msfsdeck-cdu (the remote CDU, see README.md)
// and copies it to the Community folder if a path is given:
//   node tools/cdu-package.mjs ["D:\MSFS2024\Community"]
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), '..', 'sim-package', 'z-msfsdeck-cdu');
const skip = new Set(['layout.json', 'manifest.json']);
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
  e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]);
// Windows FILETIME (100 ns since 1601-01-01), like MSFS's own layout.json.
const filetime = (ms) => (BigInt(Math.round(ms)) * 10000n + 116444736000000000n).toString();

const content = walk(root)
  .filter((f) => !skip.has(path.relative(root, f)))
  .map((f) => { const st = fs.statSync(f); return { path: path.relative(root, f).split(path.sep).join('/'), size: st.size, date: Number(filetime(st.mtimeMs)) }; });
fs.writeFileSync(path.join(root, 'layout.json'), JSON.stringify({ content }, null, 2) + '\n');
console.log(`layout.json: ${content.length} files`);

const community = process.argv[2];
if (community) {
  if (!fs.existsSync(community)) { console.error(`Cannot find ${community}`); process.exit(1); }
  const dest = path.join(community, 'z-msfsdeck-cdu');
  fs.cpSync(root, dest, { recursive: true });
  console.log(`Copied to ${dest}. Restart the sim: Community packages are only loaded at startup.`);
}
