// SPDX-License-Identifier: GPL-3.0-or-later
// Builds dist/MSFS-CDU-<version>/ (version = package.json + commit, tools/version.mjs) with a standalone MSFS-CDU.exe (Node Single Executable Application:
// Node + the code in one file, no Node installation needed) and the installation package:
//   MSFS-CDU.exe, z-msfsdeck-cdu/ (the Community package), install.ps1, Install.cmd, Uninstall.cmd, README.txt, Restore-MCDU-window.cmd,
//   Start-iCDU.cmd
// Requires exactly the Node.js version in THIRD-PARTY-NOTICES.md (checked below) and vendor/ffmpeg/. Run: npm run build
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { versionString, fileVersion, gitInfo } from './version.mjs';
import { buildManifest } from '../src/profiles/manifest.js';
import { writeLayout } from './cdu-package.mjs';

const root = path.resolve(import.meta.dirname, '..');
const { version: base } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const { hash, dirty } = gitInfo(root);
const version = versionString(base, hash, dirty);
const dist = path.join(root, 'dist');
const out = path.join(dist, `MSFS-CDU-${fileVersion(version)}`);
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

// 0. The manifest of official profiles (SHA-256 per profile.json, docs/architecture.md 9.2),
//    computed on exactly the files that are copied to the package and embedded in the exe.
const profileManifest = buildManifest(path.join(root, 'profiles'));

// 1. One CommonJS file with everything (node-simconnect is pure JavaScript).
const bundle = path.join(dist, 'msfs-cdu.cjs');
const built = await build({ entryPoints: [path.join(root, 'src/main.js')], bundle: true, platform: 'node', target: 'node20', format: 'cjs', outfile: bundle, logLevel: 'warning', metafile: true, define: { __ICDU_VERSION__: JSON.stringify(version), __ICDU_PROFILE_MANIFEST__: JSON.stringify(profileManifest) } });

// License check (IC-02): every bundled npm package and the Node version must be listed in THIRD-PARTY-NOTICES.md with the right
// version; otherwise the build stops, so that the notices never go stale.
const notices = fs.readFileSync(path.join(root, 'THIRD-PARTY-NOTICES.md'), 'utf8');
const bundled = new Set(Object.keys(built.metafile.inputs).map((f) => [...f.matchAll(/node_modules[\\/]((?:@[^\\/]+[\\/])?[^\\/]+)/g)].pop()?.[1]).filter(Boolean));
for (const n of bundled) {
  const v = JSON.parse(fs.readFileSync(path.join(root, 'node_modules', n, 'package.json'), 'utf8')).version;
  if (!new RegExp(`\\|\\s*${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b[^|]*\\|\\s*${v.replace(/\./g, '\\.')}\\s*\\|`).test(notices)) throw new Error(`THIRD-PARTY-NOTICES.md is missing ${n} ${v}`);
}
if (!notices.includes(`| ${process.versions.node} |`)) throw new Error(`THIRD-PARTY-NOTICES.md is missing Node.js ${process.versions.node}`);
console.log(`License check: ${[...bundled].join(', ')} and Node ${process.versions.node} are listed in THIRD-PARTY-NOTICES.md`);

// 2. SEA blob and exe: a copy of node.exe with the code injected (postject).
const seaConfig = path.join(dist, 'sea-config.json');
const blob = path.join(dist, 'sea-prep.blob');
fs.writeFileSync(seaConfig, JSON.stringify({ main: bundle, output: blob, disableExperimentalSEAWarning: true }));
execFileSync(process.execPath, ['--experimental-sea-config', seaConfig], { stdio: 'inherit' });
const exe = path.join(out, 'MSFS-CDU.exe');
fs.copyFileSync(process.execPath, exe);
execFileSync(process.execPath, [path.join(root, 'node_modules/postject/dist/cli.js'), exe, 'NODE_SEA_BLOB', blob,
  '--sentinel-fuse', 'NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2', '--overwrite'], { stdio: 'inherit' });

// 3. No console window when the sim starts the exe: the PE header's Subsystem 3 (console) -> 2 (Windows GUI).
const buf = fs.readFileSync(exe);
const pe = buf.readUInt32LE(0x3c);
if (buf.toString('latin1', pe, pe + 4) !== 'PE\0\0') throw new Error('Not a PE file');
const subsystemAt = pe + 24 + 68;
buf.writeUInt16LE(2, subsystemAt);
fs.writeFileSync(exe, buf);

// 4. The Community package and the installation files. layout.json is written in the package's copy, never in the
//    working copy, so a build leaves git status clean (docs/REPRODUCIBILITY.md).
fs.cpSync(path.join(root, 'sim-package/z-msfsdeck-cdu'), path.join(out, 'z-msfsdeck-cdu'), { recursive: true });
console.log(`layout.json: ${writeLayout(path.join(out, 'z-msfsdeck-cdu'))} files`);
// Official aircraft profiles, byte for byte (the manifest above applies to these files).
fs.cpSync(path.join(root, 'profiles'), path.join(out, 'profiles'), { recursive: true });
// The example profile and the guide; the installer puts them in <installation folder>\user\profiles\.template.
fs.cpSync(path.join(root, 'user-template'), path.join(out, 'user-template'), { recursive: true });
for (const f of ['install.ps1', 'Install.cmd', 'Uninstall.cmd', 'README.txt', 'Restore-MCDU-window.cmd', 'Start-iCDU.cmd']) fs.copyFileSync(path.join(root, 'installer', f), path.join(out, f));
// Licenses (IC-02): the GPL text, third-party notices, the license texts and the list of global overrides.
for (const f of ['LICENSE', 'THIRD-PARTY-NOTICES.md', 'DISCLAIMER.md']) fs.copyFileSync(path.join(root, f), path.join(out, f));
fs.cpSync(path.join(root, 'licenses'), path.join(out, 'licenses'), { recursive: true });
fs.copyFileSync(path.join(root, 'docs', 'GLOBAL-OVERRIDES.md'), path.join(out, 'GLOBAL-OVERRIDES.md'));
// The bundled ffmpeg.exe (IC-05), built with tools/ffmpeg/build-ffmpeg.sh. Without it the package is not self-contained.
const ff = path.join(root, 'vendor', 'ffmpeg');
if (!fs.existsSync(path.join(ff, 'ffmpeg.exe'))) throw new Error('vendor/ffmpeg/ffmpeg.exe is missing: run tools/ffmpeg/build-ffmpeg.sh (docs/ffmpeg-build.md)');
fs.mkdirSync(path.join(out, 'ffmpeg'));
for (const f of ['ffmpeg.exe', 'BUILDINFO.txt', 'COPYING.GPLv3']) fs.copyFileSync(path.join(ff, f), path.join(out, 'ffmpeg', f));
fs.rmSync(bundle); fs.rmSync(blob); fs.rmSync(seaConfig);
// Version and checksums in the package (sprint 01, IC-05: file list with SHA-256).
fs.writeFileSync(path.join(out, 'VERSION.txt'), `MSFS-CDU ${version}\r\nNode ${process.version}\r\n`);
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const files = fs.readdirSync(out, { recursive: true }).map(String).filter((f) => fs.statSync(path.join(out, f)).isFile()).sort();
fs.writeFileSync(path.join(out, 'SHA256SUMS.txt'), files.map((f) => `${sha(path.join(out, f))}  ${f.replace(/\\/g, '/')}`).join('\r\n') + '\r\n');
// 5. A zip to hand out.
const zip = `${out}.zip`;
fs.rmSync(zip, { force: true });
execFileSync('powershell', ['-NoProfile', '-Command', `Compress-Archive -Path '${out}' -DestinationPath '${zip}'`], { stdio: 'inherit' });
// Corresponding source (GPL/LGPL): the same commit as the build, without a local src.zip. Only from a clean working copy,
// otherwise the source does not match the exe.
const srcZip = path.join(dist, `MSFS-CDU-${fileVersion(version)}-source.zip`);
fs.rmSync(srcZip, { force: true });
if (!dirty && hash) execFileSync('git', ['archive', '--format=zip', `--prefix=MSFS-CDU-${fileVersion(version)}-source/`, '-o', srcZip, 'HEAD', '--', '.', ':!src.zip'], { cwd: root, stdio: 'inherit' });
else console.warn('No source zip: the working copy has changes (the build is .dirty).');
// Corresponding source for ffmpeg.exe: the locked, unmodified FFmpeg tarball (the build script is in the source zip).
const ffSrc = fs.readdirSync(ff).find((f) => /^ffmpeg-.+\.tar\.xz$/.test(f));
if (ffSrc) fs.copyFileSync(path.join(ff, ffSrc), path.join(dist, `MSFS-CDU-${fileVersion(version)}-${ffSrc.replace('.tar.xz', '')}-source.tar.xz`));
fs.writeFileSync(`${zip}.sha256`, `${sha(zip)}  ${path.basename(zip)}\r\n`);
console.log(`Done: MSFS-CDU ${version}\n  ${out}\n  ${zip} (sha256 ${sha(zip)})`);
