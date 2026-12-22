// SPDX-License-Identifier: GPL-3.0-or-later
// Real windows (Windows only), with an own window class so that no simulator window can be touched (GH3 review, IC-03):
// a minimised popout that iCDU only follows stays minimised, and restoring without a handle never guesses between two
// windows with the same title.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { parkScript, restoreScript, runPowerShellSync, restoreWindowCli } from '../src/window.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const CLS = `ICDUTestWin${process.pid}`, TITLE = `ICDU TEST ${process.pid}`;

/** Creates n windows of class CLS (style: minimised if min), prints their handles, waits, then prints "iconic"/rect per window. */
function fakeWindows(n, { min = false, wait = 8 } = {}) {
  const script = `
Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices;
public static class TestWin {
  public delegate IntPtr WndProc(IntPtr h, uint m, IntPtr w, IntPtr l);
  [StructLayout(LayoutKind.Sequential, CharSet=CharSet.Unicode)] public struct WNDCLASS { public uint style; public WndProc proc; public int c1, c2; public IntPtr inst, icon, cursor, bg; public string menu, cls; }
  public struct RECT { public int L, T, R, B; }
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern ushort RegisterClassW(ref WNDCLASS c);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern IntPtr CreateWindowExW(uint ex, string cls, string title, uint style, int x, int y, int w, int h, IntPtr p, IntPtr m, IntPtr i, IntPtr a);
  [DllImport("user32.dll")] public static extern IntPtr DefWindowProcW(IntPtr h, uint m, IntPtr w, IntPtr l);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  public static WndProc Keep = DefWindowProcW;
  public static void Register() { var c = new WNDCLASS(); c.proc = Keep; c.cls = "${CLS}"; RegisterClassW(ref c); }
}
'@
[TestWin]::Register()
$ws = @(); for ($i = 0; $i -lt ${n}; $i++) { $ws += [TestWin]::CreateWindowExW(0, '${CLS}', '${TITLE}', ${min ? '0x20000000' : '0'}, -3000 - 200 * $i, -3000, 100, 100, [IntPtr]::Zero, [IntPtr]::Zero, [IntPtr]::Zero, [IntPtr]::Zero) }
[Console]::Out.WriteLine("hwnds:" + (($ws | ForEach-Object { [int64]$_ }) -join ',')); [Console]::Out.Flush()
$end = (Get-Date).AddSeconds(${wait}); while ((Get-Date) -lt $end) { Start-Sleep -Milliseconds 200 }
foreach ($w in $ws) { $r = New-Object TestWin+RECT; [void][TestWin]::GetWindowRect($w, [ref]$r); [Console]::Out.WriteLine("win:$([int64]$w):$([TestWin]::IsIconic($w)):$($r.L),$($r.T)") }
`;
  const p = spawn('powershell', ['-NoProfile', '-Command', script], { windowsHide: true });
  let out = '';
  p.stdout.on('data', (d) => { out += d; });
  const ready = new Promise((resolve) => { const t = setInterval(() => { const m = /hwnds:([\d,]+)/.exec(out); if (m) { clearInterval(t); resolve(m[1].split(',')); } }, 100); setTimeout(() => { clearInterval(t); resolve([]); }, 30000); });
  const done = new Promise((resolve) => p.on('exit', () => resolve([...out.matchAll(/win:(\d+):(True|False):(-?\d+),(-?\d+)/g)].map((m) => ({ hwnd: m[1], iconic: m[2] === 'True', x: +m[3], y: +m[4] })))));
  return { ready, done };
}

async function runPark(script, ms) {
  const f = path.join(os.tmpdir(), `icdu-park-${process.pid}-${Date.now()}.ps1`);
  fs.writeFileSync(f, script);
  const park = spawn('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', f], { windowsHide: true });
  let out = ''; park.stdout.on('data', (d) => { out += d; });
  await sleep(ms); park.kill(); fs.rmSync(f, { force: true });
  return out;
}

const win32 = { skip: process.platform !== 'win32', timeout: 120000 };

test('Window live: a minimised popout that is only followed stays minimised; a selected one is restored', win32, async () => {
  const follow = fakeWindows(1, { min: true, wait: 10 });
  const [h1] = await follow.ready;
  assert.ok(h1, 'test window created');
  const out = await runPark(parkScript({ title: TITLE, className: CLS, mode: 'latest' }), 5000);
  assert.match(out, new RegExp(`hwnd:${h1}\\b`), `the watcher follows the window: ${out}`);
  assert.equal((await follow.done)[0]?.iconic, true, 'still minimised');

  const lock = fakeWindows(1, { min: true, wait: 10 });
  const [h2] = await lock.ready;
  await runPark(parkScript({ title: TITLE, className: CLS, mode: 'lock', cur: h2 }), 5000);
  assert.equal((await lock.done)[0]?.iconic, false, 'the selected window is restored');
});

test('Window live: restore without a handle does nothing when two windows share the title', win32, async () => {
  const two = fakeWindows(2, { wait: 6 });
  assert.equal((await two.ready).length, 2);
  assert.equal(runPowerShellSync(restoreScript({ className: CLS, title: TITLE })), 'ambiguous');
  const after = await two.done;
  assert.deepEqual(after.map((w) => [w.x, w.y]), [[-3000, -3000], [-3200, -3000]], 'neither window moved');

  const one = fakeWindows(1, { wait: 6 });
  await one.ready;
  assert.equal(runPowerShellSync(restoreScript({ className: CLS, title: TITLE })), 'restored');
  assert.notDeepEqual((await one.done).map((w) => [w.x, w.y]), [[-3000, -3000]], 'a single window is restored');
});

test('Restore helper: exit codes from the restore result, failures kept apart from "no window"', () => {
  const ok = (out) => () => out;
  assert.equal(restoreWindowCli(ok('restored')), 0);
  assert.equal(restoreWindowCli(ok('none')), 3);
  assert.equal(restoreWindowCli(ok('ambiguous')), 4);
  for (const out of ['failed', 'error: exit 1', 'error: ETIMEDOUT', '', 'restored\nnone', undefined]) assert.equal(restoreWindowCli(ok(out)), 2, String(out));
  assert.equal(restoreWindowCli(() => { throw new Error('spawn failed'); }), 2);
  // runPowerShellSync reports start failures, timeouts and exit codes instead of returning empty output.
  assert.equal(runPowerShellSync('x', () => ({ error: Object.assign(new Error('t'), { code: 'ETIMEDOUT' }) })), 'error: ETIMEDOUT');
  assert.equal(runPowerShellSync('x', () => ({ status: 1, stdout: 'restored' })), 'error: exit 1');
  assert.equal(runPowerShellSync('x', () => ({ status: 0, stdout: 'restored\r\n' })), 'restored');
  assert.match(restoreScript({ title: 'W' }), /elseif \(\[MsfsCduWinR\]::SetWindowPos\([^)]*\)\) \{ 'restored' \} else \{ 'failed' \}/);
  const main = fs.readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.match(main, /process\.exit\(restoreWindowCli\(\)\)/);
  const cmd = fs.readFileSync(new URL('../installer/Restore-MCDU-window.cmd', import.meta.url), 'utf8');
  for (const code of [0, 2, 3, 4]) assert.match(cmd, new RegExp(`if %ERRORLEVEL%==${code} echo `));
});
