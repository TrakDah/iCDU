// SPDX-License-Identifier: GPL-3.0-or-later
// Real windows for the live window tests (Windows only), with an own window class so that no simulator window can be touched.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const CLS = `ICDUTestWin${process.pid}`;
export const TITLE = `ICDU TEST ${process.pid}`;

/** more: further windows as [title, owned], marked visible but never drawn (layered without attributes) and never activated.
 * Creates n windows of class CLS (style: minimised if min), prints their handles, waits, then prints "iconic"/rect per window. */
export function fakeWindows(n, { min = false, wait = 8, x = -3000, y = -3000, more = [] } = {}) {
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
$ws = @(); for ($i = 0; $i -lt ${n}; $i++) { $ws += [TestWin]::CreateWindowExW(0, '${CLS}', '${TITLE}', ${min ? '0x20000000' : '0'}, ${x} - 200 * $i, ${y}, 200, 200, [IntPtr]::Zero, [IntPtr]::Zero, [IntPtr]::Zero, [IntPtr]::Zero) }
$own = [TestWin]::CreateWindowExW(0, 'Static', 'owner', 0, 0, 0, 1, 1, [IntPtr]::Zero, [IntPtr]::Zero, [IntPtr]::Zero, [IntPtr]::Zero)
${more.map(([t, owned], i) => `$ws += [TestWin]::CreateWindowExW(0x080800A0, '${CLS}', '${t}', 2415919104, ${x - 1000 - 250 * i}, ${y}, 200, 200, ${owned ? '$own' : '[IntPtr]::Zero'}, [IntPtr]::Zero, [IntPtr]::Zero, [IntPtr]::Zero)`).join('\n')}
[Console]::Out.WriteLine("hwnds:" + (($ws | ForEach-Object { [int64]$_ }) -join ',')); [Console]::Out.Flush()
$end = (Get-Date).AddSeconds(${wait}); while ((Get-Date) -lt $end) { Start-Sleep -Milliseconds 200 }
foreach ($w in $ws) { $r = New-Object TestWin+RECT; [void][TestWin]::GetWindowRect($w, [ref]$r); [Console]::Out.WriteLine("win:$([int64]$w):$([TestWin]::IsIconic($w)):$($r.L),$($r.T)") }
`;
  const p = spawn('powershell', ['-NoProfile', '-Command', script], { windowsHide: true });
  let out = '';
  p.stdout.on('data', (d) => { out += d; });
  const ready = new Promise((resolve) => { let late; const t = setInterval(() => { const m = /hwnds:([\d,]+)/.exec(out); if (m) { clearInterval(t); clearTimeout(late); resolve(m[1].split(',')); } }, 100); late = setTimeout(() => { clearInterval(t); resolve([]); }, 30000); });
  const done = new Promise((resolve) => p.on('exit', () => resolve([...out.matchAll(/win:(\d+):(True|False):(-?\d+),(-?\d+)/g)].map((m) => ({ hwnd: m[1], iconic: m[2] === 'True', x: +m[3], y: +m[4] })))));
  return { ready, done };
}

export async function runPark(script, ms) {
  const f = path.join(os.tmpdir(), `icdu-park-${process.pid}-${Date.now()}.ps1`);
  fs.writeFileSync(f, script);
  const park = spawn('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', f], { windowsHide: true });
  let out = ''; park.stdout.on('data', (d) => { out += d; });
  await sleep(ms); park.kill(); fs.rmSync(f, { force: true });
  return out;
}
