// SPDX-License-Identifier: GPL-3.0-or-later
// layout.json is written in the copy (dist/ or the Community folder), never in the working copy, and the tool works from a
// folder whose path has spaces (GH3 review, point 1).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const tool = fileURLToPath(new URL('../tools/cdu-package.mjs', import.meta.url));

test('cdu-package: from a path with spaces, copies to Community and writes layout.json only in the copy', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'icdu pkg '));
  try {
    const repo = path.join(tmp, 'iCDU review');
    fs.mkdirSync(path.join(repo, 'tools'), { recursive: true });
    fs.copyFileSync(tool, path.join(repo, 'tools', 'cdu-package.mjs'));
    const pkg = path.join(repo, 'sim-package', 'z-msfsdeck-cdu');
    fs.mkdirSync(path.join(pkg, 'html_ui', 'JS'), { recursive: true });
    fs.writeFileSync(path.join(pkg, 'manifest.json'), '{}');
    fs.writeFileSync(path.join(pkg, 'html_ui', 'JS', 'a.js'), 'abc');
    const tracked = '{ "content": [] }\n';
    fs.writeFileSync(path.join(pkg, 'layout.json'), tracked);
    const community = path.join(tmp, 'Community folder');
    fs.mkdirSync(community);
    execFileSync(process.execPath, [path.join(repo, 'tools', 'cdu-package.mjs'), community], { stdio: 'pipe' });
    assert.equal(fs.readFileSync(path.join(pkg, 'layout.json'), 'utf8'), tracked, 'the source layout.json is untouched');
    const layout = JSON.parse(fs.readFileSync(path.join(community, 'z-msfsdeck-cdu', 'layout.json'), 'utf8'));
    assert.deepEqual(layout.content.map((e) => [e.path, e.size]), [['html_ui/JS/a.js', 3]]);
    // Without an argument it rewrites the tracked file (explicit maintenance step).
    execFileSync(process.execPath, [path.join(repo, 'tools', 'cdu-package.mjs')], { stdio: 'pipe' });
    assert.equal(JSON.parse(fs.readFileSync(path.join(pkg, 'layout.json'), 'utf8')).content.length, 1);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('build: layout.json is generated in the package copy, not via the working copy', () => {
  const src = fs.readFileSync(fileURLToPath(new URL('../tools/build-exe.mjs', import.meta.url)), 'utf8');
  assert.match(src, /writeLayout\(path\.join\(out, 'z-msfsdeck-cdu'\)\)/);
  assert.doesNotMatch(src, /tools\/cdu-package\.mjs'\)\]/);
});
