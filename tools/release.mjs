// SPDX-License-Identifier: GPL-3.0-or-later
// Collects a clean build (npm run build) in release/iCDU <version>/: the package unpacked and as a zip, the source zip,
// the FFmpeg source, RELEASE-NOTES.md and SHA256SUMS.txt over everything. First checks that the build is clean (no
// .dirty), that all parts exist and that the version matches in every artifact. Changes nothing outside release/.
// Run: npm run release (builds first).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { versionString, fileVersion, packageVersion, gitInfo } from './version.mjs';

const root = path.resolve(import.meta.dirname, '..');
const { version: base } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const { hash, dirty } = gitInfo(root);
const fail = (m) => { console.error(`release: ${m}`); process.exit(1); };
if (dirty || !hash) fail('the working copy has changes: commit and rebuild (a release is only made from a clean commit)');
const version = versionString(base, hash, false), fv = fileVersion(version);
const dist = path.join(root, 'dist');
const pkg = `MSFS-CDU-${fv}`;
const parts = [pkg, `${pkg}.zip`, `${pkg}-source.zip`];
const ffSrc = fs.readdirSync(dist).find((f) => f.startsWith(`${pkg}-ffmpeg-`) && f.endsWith('-source.tar.xz'));
if (ffSrc) parts.push(ffSrc); else fail(`The FFmpeg source is missing in dist (${pkg}-ffmpeg-*-source.tar.xz)`);
for (const p of parts) if (!fs.existsSync(path.join(dist, p))) fail(`${p} is missing in dist: run npm run build`);

// The version in every artifact.
const check = (ok, what) => { if (!ok) fail(`the version does not match: ${what}`); console.log(`  ok  ${what}`); };
const verTxt = fs.readFileSync(path.join(dist, pkg, 'VERSION.txt'), 'utf8');
check(verTxt.startsWith(`MSFS-CDU ${version}\r\n`), `VERSION.txt = ${version}`);
const mf = JSON.parse(fs.readFileSync(path.join(dist, pkg, 'z-msfsdeck-cdu', 'manifest.json'), 'utf8'));
check(mf.package_version === packageVersion(base), `the Community package's package_version = ${packageVersion(base)}`);
check(fs.readFileSync(path.join(dist, pkg, 'MSFS-CDU.exe')).includes(Buffer.from(JSON.stringify(version))), `MSFS-CDU.exe contains ${version}`);
const zipList = execFileSync('powershell', ['-NoProfile', '-Command',
  `Add-Type -AssemblyName System.IO.Compression.FileSystem; [IO.Compression.ZipFile]::OpenRead('${path.join(dist, `${pkg}.zip`)}').Entries | ForEach-Object FullName`], { encoding: 'utf8' });
check(zipList.split(/\r?\n/).filter(Boolean).every((e) => e.replace(/\\/g, '/').startsWith(`${pkg}/`)), `the zip file only contains ${pkg}/`);
const srcList = execFileSync('git', ['archive', '--format=tar', 'HEAD', '--', 'package.json'], { cwd: root });
check(srcList.includes(Buffer.from(`"version": "${base}"`)), `the source's package.json (commit ${hash}) = ${base}`);
const sums = fs.readFileSync(path.join(dist, pkg, 'SHA256SUMS.txt'), 'utf8').split(/\r?\n/).filter(Boolean);
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
check(sums.every((l) => { const [h, f] = l.split(/\s+/, 2); return sha(path.join(dist, pkg, f)) === h; }), `the package's SHA256SUMS.txt (${sums.length} files)`);

// Collect.
const out = path.join(root, 'release', `iCDU ${base}`);
if (fs.existsSync(out)) fail(`${out} already exists: a release is never overwritten (change the version or remove the folder yourself)`);
fs.mkdirSync(out, { recursive: true });
for (const p of parts) fs.cpSync(path.join(dist, p), path.join(out, p), { recursive: true });
fs.copyFileSync(path.join(root, 'RELEASE-NOTES.md'), path.join(out, 'RELEASE-NOTES.md'));
const files = fs.readdirSync(out).filter((f) => fs.statSync(path.join(out, f)).isFile()).sort();
fs.writeFileSync(path.join(out, 'SHA256SUMS.txt'), files.map((f) => `${sha(path.join(out, f))}  ${f}`).join('\r\n') + '\r\n');
console.log(`Release: ${out}\n${files.map((f) => `  ${f}`).join('\n')}\n  ${pkg}\\ (unpacked)`);
