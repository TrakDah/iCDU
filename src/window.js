// SPDX-License-Identifier: GPL-3.0-or-later
// Follows the popped-out MCDU window (iniBuilds); Lock/Hide on the iPad. Only parks after Hide.
// (Original idea 2026-12-18: park the window outside the desktop like Helios virtual viewports. 2026-12-21: never touch
// windows automatically, pilots have instruments on external screens; Hide/Reveal on the iPad.) Windows Graphics
// Capture captures the window wherever it is [OK 2026-12-18], but not if it is minimised. No native module:
// a PowerShell process stays running and checks once a second.
import { spawn, spawnSync } from 'node:child_process';

// The window's outer size when it is parked. The MCDU screen is about 1.12:1 (443x396 in the sim); MSFS fills the rest
// with black if the ratio does not match; Select gives the window the MCDU's size.
export const PARK_SIZE = { w: 680, h: 640 };

/** The PowerShell script (IC-03, 2026-12-21). All iniBuilds popouts are called WASMINSTRUMENT [OK 2026-12-21,
 * A330: MCDU and PFD had the same title, class and style], so the user chooses with Lock on the iPad.
 *  - mode 'latest' (unlocked): follow the most recently popped-out candidate; if it closes, the latest remaining one is followed.
 *  - mode 'lock': only the window cur; all others are ignored. If it closes, "lost:N" is written and nothing else is captured.
 *  - no title (aircraft whose screen is text): follow nothing, only report the popouts outside every screen.
 *  - mode 'wait' (after a locked window closed): capture no existing window, only a new popout.
 * hide (only with lock): park the window off screen. Without hide no window is touched (instruments on external screens).
 * Writes "hwnd:N" (0 = none), "orig:x,y,w,h" (outer size before parking), "x,y,w,h" (the client area) and "none", and
 * "off:N,N" when the popouts that are outside every screen change (not the one iCDU itself has hidden). Any popout of the
 * simulator counts, whatever its title: FlyByWire's have a title each (A380X_MFD, SD, ...). They are only reported: MSFS may open a new popout where the hidden MCDU is, and the user can fetch it with a button on the iPad. */
// owned/processes (the popout type in src/profiles/registry.js): only windows owned by another window and belonging to
// the simulator's process are captured, regardless of title (Sprint 01B M4, docs/architecture.md section 9).
export function parkScript({ className = 'AceApp', title, w = PARK_SIZE.w, h = PARK_SIZE.h, mode = 'latest', hide = false, cur = 0, owned = false, processes = [] }) {
  const q = (s) => `'${String(s).replace(/'/g, "''")}'`;
  if (!['latest', 'lock', 'wait'].includes(mode)) mode = 'latest';
  return `
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices;
public static class MsfsCduWin {
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern IntPtr FindWindowEx(IntPtr p, IntPtr a, string c, string t);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool GetClientRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int cmd);
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr a, int x, int y, int w, int hh, uint f);
  [DllImport("user32.dll")] public static extern int GetSystemMetrics(int i);
  [DllImport("user32.dll")] public static extern IntPtr GetWindow(IntPtr h, uint cmd);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint p);
  [DllImport("user32.dll")] public static extern IntPtr MonitorFromWindow(IntPtr h, uint f);
  public struct RECT { public int L, T, R, B; }
}
'@
function Out($t) { [Console]::Out.WriteLine($t); [Console]::Out.Flush() }
$owned = $${owned ? 'true' : 'false'}
$allowed = @(${processes.map(q).join(', ')})
$procOk = @{}
# $pid is reserved in PowerShell (and variable names are case-insensitive): hence $wp and $cand.
function Test-Popout($cand, $needOwner = $owned) {
  if ($needOwner -and [MsfsCduWin]::GetWindow($cand, 4) -eq [IntPtr]::Zero) { return $false }   # GW_OWNER
  if ($allowed.Count -eq 0) { return $true }
  $wp = [uint32]0; [void][MsfsCduWin]::GetWindowThreadProcessId($cand, [ref]$wp)
  if (-not $procOk.ContainsKey($wp)) { $n = (Get-Process -Id $wp -ErrorAction SilentlyContinue).ProcessName; $procOk[$wp] = ($allowed -contains $n) }
  return $procOk[$wp]
}
$mode = '${mode}'
$hide = $${hide && mode === 'lock' ? 'true' : 'false'}
$known = @(); $first = $true; $cur = [int64]${Number(cur) || 0}; $sent = -1; $last = ''; $parked = 0; $offSent = ''; $offBefore = @()
while ($true) {
  $now = @(); $p = [IntPtr]::Zero
  ${title ? `do { $p = [MsfsCduWin]::FindWindowEx([IntPtr]::Zero, $p, ${q(className)}, ${q(title)}); if ($p -ne [IntPtr]::Zero -and (Test-Popout $p)) { $now += [int64]$p } } while ($p -ne [IntPtr]::Zero)` : '# no title: nothing is followed'}
  # FindWindowEx goes from the top of the z-order down, so reversed the window opened or used last comes last, as in $known.
  # Without this the oldest popout was followed when several were already open at the start.
  [array]::Reverse($now)
  $new = if ($first) { @() } else { @($now | Where-Object { $known -notcontains $_ }) }
  $known = @($known | Where-Object { $now -contains $_ }) + @($now | Where-Object { $known -notcontains $_ })
  if ($mode -eq 'lock') {
    if ($cur -ne 0 -and $now -notcontains $cur) { Out "lost:$cur"; $cur = 0 }   # waiting state: nothing else is captured
  } elseif ($new.Count) { $cur = $new[-1] }
  elseif ($now -notcontains $cur) { $cur = if ($mode -eq 'latest' -and $known.Count) { $known[-1] } else { 0 } }
  $first = $false
  if ($cur -ne $sent) { $sent = $cur; $last = ''; Out "hwnd:$cur" }
  if ($cur -eq 0) { $s = 'none' } else {
    $hw = [IntPtr]$cur
    # Minimised = no image. Restored only for the window the user selected (lock); a followed popout is left alone (IC-03).
    if ($mode -eq 'lock' -and [MsfsCduWin]::IsIconic($hw)) { [void][MsfsCduWin]::ShowWindow($hw, 4) }
    $r = New-Object MsfsCduWin+RECT; [void][MsfsCduWin]::GetWindowRect($hw, [ref]$r)
    if ($hide) {
      # Left of all screens (SM_XVIRTUALSCREEN). The size is kept (Select has already given it the MCDU size).
      $x = [MsfsCduWin]::GetSystemMetrics(76) - ($r.R - $r.L) - 200
      if ($parked -ne $cur) { $parked = $cur; Out "orig:$($r.L),$($r.T),$($r.R - $r.L),$($r.B - $r.T)" }
      if ($r.L -ne $x -or $r.T -ne 100) { [void][MsfsCduWin]::SetWindowPos($hw, [IntPtr]::Zero, $x, 100, 0, 0, 0x15) }
    }
    $c = New-Object MsfsCduWin+RECT; [void][MsfsCduWin]::GetClientRect($hw, [ref]$c)
    [void][MsfsCduWin]::GetWindowRect($hw, [ref]$r)
    $s = "$($r.L),$($r.T),$($c.R),$($c.B)"
  }
  if ($s -ne $last) { Out $s; $last = $s }
  # Outside every screen (MONITOR_DEFAULTTONULL) twice in a row: MSFS often moves a new popout itself within a second.
  $any = @(); $p = [IntPtr]::Zero   # popouts with another title: visible, owned by the sim's window
  do { $p = [MsfsCduWin]::FindWindowEx([IntPtr]::Zero, $p, ${q(className)}, [NullString]::Value); if ($p -ne [IntPtr]::Zero -and $now -notcontains [int64]$p -and [MsfsCduWin]::IsWindowVisible($p) -and (Test-Popout $p $true)) { $any += [int64]$p } } while ($p -ne [IntPtr]::Zero)
  $off = @(@($now) + $any | Where-Object { -not ($hide -and $_ -eq $cur) -and -not [MsfsCduWin]::IsIconic([IntPtr]$_) -and [MsfsCduWin]::MonitorFromWindow([IntPtr]$_, 0) -eq [IntPtr]::Zero } | Sort-Object)
  $offNow = @($off | Where-Object { $offBefore -contains $_ }) -join ','; $offBefore = $off
  if ($offNow -ne $offSent) { $offSent = $offNow; Out "off:$offNow" }
  Start-Sleep -Milliseconds 1000
}
`;
}

const WIN_TYPE = `Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices;
public static class MsfsCduWinR {
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern IntPtr FindWindowEx(IntPtr p, IntPtr a, string c, string t);
  [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr a, int x, int y, int w, int hh, uint f);
  [DllImport("user32.dll")] public static extern int GetSystemMetrics(int i);
  [DllImport("user32.dll")] public static extern IntPtr MonitorFromWindow(IntPtr h, uint f);
  public struct RECT { public int L, T, R, B; }
}
'@`;

/** The MCDU popout's own content size in CSS pixels (the iniBuilds FMGS instrument: 450x400 [seen in the A330 2026-12-21]).
 * Profiles can set popoutSize. */
export const MCDU_SIZE = { w: 450, h: 400 };

/** Script that gives ONE window (hwnd) a client area of w x h CSS pixels (times the window's DPI) without moving it.
 * Writes "orig:x,y,w,h" (outer size before) and then "sized:..." or "none". With restore = {w,h} the outer
 * size is set back instead (the position is kept). */
// NOTE: PowerShell variables are case-insensitive: $h (the window) and $H (height) would be the same variable.
export function sizeScript({ hwnd, w, h, restore = null }) {
  return `Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices;
public static class MsfsCduWinS {
  public struct R { public int L, T, Rt, B; }
  [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out R r);
  [DllImport("user32.dll")] public static extern bool GetClientRect(IntPtr h, out R r);
  [DllImport("user32.dll")] public static extern uint GetDpiForWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool SetProcessDpiAwarenessContext(IntPtr c);
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr a, int x, int y, int w, int hh, uint f);
}
'@
[void][MsfsCduWinS]::SetProcessDpiAwarenessContext([IntPtr](-4))
$h = [IntPtr][int64]${Number(hwnd)}
if (-not [MsfsCduWinS]::IsWindow($h)) { 'none'; exit }
$o = New-Object MsfsCduWinS+R; [void][MsfsCduWinS]::GetWindowRect($h, [ref]$o)
$c = New-Object MsfsCduWinS+R; [void][MsfsCduWinS]::GetClientRect($h, [ref]$c)
"orig:$($o.L),$($o.T),$($o.Rt - $o.L),$($o.B - $o.T)"
${restore
  ? `$nw = ${Number(restore.w)}; $nh = ${Number(restore.h)}`
  : `$s = [MsfsCduWinS]::GetDpiForWindow($h) / 96.0; if ($s -le 0) { $s = 1 }
$nw = [int][Math]::Round(${Number(w)} * $s) + ($o.Rt - $o.L) - $c.Rt; $nh = [int][Math]::Round(${Number(h)} * $s) + ($o.B - $o.T) - $c.B`}
[void][MsfsCduWinS]::SetWindowPos($h, [IntPtr]::Zero, 0, 0, $nw, $nh, 0x16)
"sized:$($o.L),$($o.T),$nw,$nh"
`;
}

/** Script that puts the window back: at the saved position (rect = {x,y,w,h} outer size, or {x,y} to keep its size), otherwise in
 * the middle of the main screen.
 * A saved position outside all screens counts as unknown: MSFS opens a new popout where the previous one was,
 * so a popout can be born at our parking position [seen 2026-12-21] and Reveal would then put it back there.
 * hwnd = exactly that window (Reveal/Unlock). Without hwnd (MSFS-CDU.exe --restore-window after a crash) only if exactly one
 * window has the title: with several, nothing is moved ('ambiguous'), since iCDU cannot know which one it had parked. */
export function restoreScript({ className = 'AceApp', title, hwnd = 0, rect = null, w = PARK_SIZE.w, h = PARK_SIZE.h }) {
  const q = (s) => `'${String(s).replace(/'/g, "''")}'`;
  const center = `[int](([MsfsCduWinR]::GetSystemMetrics(0) - ${w}) / 2), [int](([MsfsCduWinR]::GetSystemMetrics(1) - ${h}) / 2), ${w}, ${h}`;
  const rw = rect?.w ?? '$rw', rh = rect?.h ?? '$rh';
  const pos = rect
    ? `${rect.w ? '' : `$cr = New-Object MsfsCduWinR+RECT; [void][MsfsCduWinR]::GetWindowRect($h, [ref]$cr); $rw = $cr.R - $cr.L; $rh = $cr.B - $cr.T
`}$vx = [MsfsCduWinR]::GetSystemMetrics(76); $vy = [MsfsCduWinR]::GetSystemMetrics(77); $vw = [MsfsCduWinR]::GetSystemMetrics(78); $vh = [MsfsCduWinR]::GetSystemMetrics(79)
$on = (${rect.x} + ${rw}) -gt ($vx + 50) -and ${rect.x} -lt ($vx + $vw - 50) -and (${rect.y} + ${rh}) -gt ($vy + 50) -and ${rect.y} -lt ($vy + $vh - 50)
$pos = if ($on) { @(${rect.x}, ${rect.y}, ${rw}, ${rh}) } else { @(${center}) }`
    : `$pos = @(${center})`;
  return `${WIN_TYPE}
${hwnd ? `$h = [IntPtr][int64]${Number(hwnd)}; if (-not [MsfsCduWinR]::IsWindow($h)) { $h = [IntPtr]::Zero }` : `$all = @(); $p = [IntPtr]::Zero
do { $p = [MsfsCduWinR]::FindWindowEx([IntPtr]::Zero, $p, ${q(className)}, ${q(title)}); if ($p -ne [IntPtr]::Zero) { $all += $p } } while ($p -ne [IntPtr]::Zero)
if ($all.Count -gt 1) { 'ambiguous'; exit }
$h = if ($all.Count) { $all[0] } else { [IntPtr]::Zero }`}
${pos}
if ($h -eq [IntPtr]::Zero) { 'none' } elseif ([MsfsCduWinR]::SetWindowPos($h, [IntPtr]::Zero, $pos[0], $pos[1], $pos[2], $pos[3], 0x14)) { 'restored' } else { 'failed' }
`;
}

/** Script that puts the given windows in the middle of the main screen, a step apart, with their size kept. Only windows that
 * still have the class and are still outside every screen. Writes "shown:N,N". */
export function showScript({ className = 'AceApp', hwnds }) {
  const q = (s) => `'${String(s).replace(/'/g, "''")}'`;
  return `${WIN_TYPE}
$want = @(${hwnds.map(Number).join(', ')}); $shown = @(); $p = [IntPtr]::Zero; $all = @()
do { $p = [MsfsCduWinR]::FindWindowEx([IntPtr]::Zero, $p, ${q(className)}, [NullString]::Value); if ($p -ne [IntPtr]::Zero) { $all += [int64]$p } } while ($p -ne [IntPtr]::Zero)
foreach ($n in $want) {
  $h = [IntPtr][int64]$n
  if ($all -notcontains $n -or [MsfsCduWinR]::MonitorFromWindow($h, 0) -ne [IntPtr]::Zero) { continue }
  $r = New-Object MsfsCduWinR+RECT; [void][MsfsCduWinR]::GetWindowRect($h, [ref]$r)
  $x = [Math]::Max(0, [int](([MsfsCduWinR]::GetSystemMetrics(0) - ($r.R - $r.L)) / 2) + 40 * $shown.Count)
  $y = [Math]::Max(0, [int](([MsfsCduWinR]::GetSystemMetrics(1) - ($r.B - $r.T)) / 2) + 40 * $shown.Count)
  if ([MsfsCduWinR]::SetWindowPos($h, [IntPtr]::Zero, $x, $y, 0, 0, 0x15)) { $shown += $n }
}
"shown:$($shown -join ',')"
`;
}

/** Runs a PowerShell script synchronously (on exit, and for MSFS-CDU.exe --restore-window). Returns its output, or
 * "error: ..." if PowerShell could not start, timed out or failed. */
export function runPowerShellSync(script, spawn = spawnSync) {
  const enc = Buffer.from(script, 'utf16le').toString('base64');
  const r = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', enc], { windowsHide: true, encoding: 'utf8', timeout: 15000 });
  if (r.error) return `error: ${r.error.code ?? r.error.message}`;
  if (r.status !== 0) return `error: exit ${r.status ?? r.signal}`;
  return (r.stdout ?? '').trim();
}

/** MSFS-CDU.exe --restore-window: the exit code for Restore-MCDU-window.cmd. 0 = restored, 3 = no window,
 * 4 = several windows with the title (nothing moved), 2 = it failed (PowerShell did not start, timed out or failed,
 * Windows refused the move, or an unexpected answer). Never chooses between several windows. */
export function restoreWindowCli(run = runPowerShellSync) {
  // The A380X's MFD has another title; it is only looked for when there is no MCDU window.
  for (const title of ['WASMINSTRUMENT', 'A380X_MFD']) {
    let out;
    try { out = String(run(restoreScript({ title })) ?? '').trim(); } catch { return 2; }
    if (out !== 'none') return { restored: 0, ambiguous: 4 }[out] ?? 2;
  }
  return 3;
}

/** Parses a line from the script. */
export function parseWindowLine(line) {
  const m = /^(-?\d+),(-?\d+),(\d+),(\d+)$/.exec(String(line).trim());
  return m ? { x: +m[1], y: +m[2], w: +m[3], h: +m[4] } : null;
}

export class WindowKeeper {
  /** Lock/Hide (IC-03, 2026-12-21). The state lives only here in the server (survives a reload of the iPad)
   * and is never saved to disk: an HWND is only valid for that sim session, and a saved Hide must never move a
   * new, unconfirmed window.
   * @param {{ log: any, onChange: (win: {x,y,w,h}|null) => void, onHandle?: (hwnd: number|null) => void }} o */
  constructor({ log, onChange, onHandle = () => {}, onResized = () => {} }) {
    this.log = log; this.onChange = onChange; this.onHandle = onHandle; this.onResized = onResized;
    this.proc = null; this.title = null; this.hwnd = null;
    this.reportOnly = false;   // no window is followed, but popouts outside every screen are still reported
    // Where the user has the window ({x,y} from the watcher, {x,y,w,h} once parked); never the parked position.
    this.home = null; this.restarted = false;
    this.mode = 'latest'; this.locked = false; this.hide = false;
    this.size = MCDU_SIZE; this.preSelect = null;
    this.offscreen = [];   // popouts outside every screen (handles), except the one that is hidden with Hide
  }

  /** Window title to watch (exact), or null to stop. New aircraft or new session: everything is reset. */
  /** popout: the popout type from the profile ({ className, owned, processes }); without it all windows with the title are captured.
   * title null with a popout type: no window is followed, only those outside every screen are reported. */
  watch(title, size = MCDU_SIZE, popout = null) {
    this.size = size || MCDU_SIZE;
    this.popout = popout;
    const reportOnly = !title && !!popout;
    if (title === this.title && reportOnly === this.reportOnly) return;
    this.stop(); this.restoreHidden(); this.restoreSize();
    this.title = title; this.reportOnly = reportOnly; this.setHandle(null); this.home = null; this.preSelect = null;
    this.mode = 'latest'; this.locked = false; this.hide = false;
    if (this.watching) this.start();
  }

  get watching() { return !!this.title || this.reportOnly; }

  start() {
    const pt = this.popout ?? {};
    const script = parkScript({ title: this.title, mode: this.mode, hide: this.hide, cur: this.hwnd ?? 0,
      className: pt.className ?? 'AceApp', owned: !!pt.owned, processes: pt.processes ?? [] });
    const enc = Buffer.from(script, 'utf16le').toString('base64');
    let proc;
    try { proc = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', enc], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }); }
    catch (e) { this.log.warn(`Window: ${e.message}`); return; }
    this.proc = proc;
    let buf = '';
    proc.stdout.on('data', (c) => {
      if (this.proc !== proc) return;
      buf += c; let i;
      while (this.proc === proc && (i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
        this.line(line);
      }
    });
    let err = '';
    proc.stderr.on('data', (c) => { err = (err + c).slice(-1000); });
    proc.on('error', (e) => this.log.warn(`Window: ${e.message}`));
    proc.on('exit', (code) => {
      if (this.proc !== proc) return;
      this.proc = null;
      this.log.warn(`Window: watcher exited (${code}) ${err.trim().split('\n').pop() ?? ''}`);
      this.watcherRestarted();
      this.retry = setTimeout(() => { if (!this.proc && this.watching) this.start(); }, 10000);
    });
  }

  /** One line from the watcher (see parkScript). */
  line(line) {
    if (line.startsWith('hwnd:')) { const h = Number(line.slice(5)) || null; if (h !== this.hwnd) this.home = null; this.setHandle(h); return; }
    if (line.startsWith('lost:')) { this.log.info(`Window: locked window ${line.slice(5)} closed, waiting for a new popout`); this.lost(); return; }
    if (line.startsWith('off:')) {
      this.offscreen = line.slice(4).split(',').map(Number).filter(Boolean);
      this.log.info(`Window: outside the screens: ${this.offscreen.join(', ') || 'none'}`);
      return;
    }
    if (line.startsWith('orig:')) {
      this.log.info(`Window: ${line}`);
      // A watcher that was restarted while the window was parked reports the parked position: keep the one we have.
      if (!(this.restarted && this.home)) this.home = parseWindowLine(line.slice(5));
      return;
    }
    const win = parseWindowLine(line);
    if (win && !this.hide) this.home = { x: win.x, y: win.y };   // known before Hide, so that Show right after Hide finds it
    if (win || line === 'none') { this.log.info(`Window: ${line}`); this.onChange(win); }
  }

  /** The watcher ended by itself and will be started again: what it says about the original position is no longer reliable. */
  watcherRestarted() { this.restarted = true; }

  stop() { clearTimeout(this.retry); this.offscreen = []; const p = this.proc; this.proc = null; if (p) p.kill(); }

  restart() { this.stop(); if (this.watching) this.start(); }

  setHandle(hwnd) {
    if (hwnd === this.hwnd) return;
    this.hwnd = hwnd; this.log.info(`Window: ${hwnd ? `following ${hwnd}` : 'no window'}`); this.onHandle(hwnd);
  }

  /** Select: bind the capture to the current window and give it the MCDU's own size (the position is kept), so that the image
   * has no black borders. Unselect: put a parked window back, give it the size it had
   * before Select and follow the latest popout. Only the selected window is changed, and only on a press. */
  setLock(on) {
    on = !!on;
    if (on === this.locked) return true;
    if (on) {
      if (!this.hwnd) return false;
      this.locked = true; this.mode = 'lock';
      this.selectSize();
    } else {
      this.stop(); this.restoreHidden(); this.restoreSize();
      this.locked = false; this.hide = false; this.mode = 'latest';
    }
    this.log.info(`Window: ${on ? `select ${this.hwnd}` : 'unselect'}`);
    this.restart();
    return true;
  }

  /** Hide: park the current window off screen (locks it automatically). Reveal: put it back where it
   * was; the lock is kept. Never closes a window. */
  setHide(on) {
    on = !!on;
    if (on === this.hide) return true;
    if (on) {
      if (!this.hwnd) return false;
      if (!this.locked) this.selectSize();
      this.locked = true; this.mode = 'lock'; this.hide = true; this.restarted = false;
    } else {
      this.stop(); this.restoreHidden(); this.hide = false;
    }
    this.log.info(`Window: ${on ? `hide ${this.hwnd}` : `reveal ${this.hwnd}`}`);
    this.restart();
    return true;
  }

  /** The locked window closed: waiting state. No existing window is captured, only a new popout. */
  lost() {
    this.locked = false; this.hide = false; this.home = null; this.preSelect = null; this.mode = 'wait';
    this.setHandle(null);
    this.restart();
  }

  /** Put a parked window back (where it was, otherwise in the middle of the main screen). Synchronous. */
  restoreHidden() {
    const hwnd = this.hwnd;
    if (!this.hide || !hwnd || !this.title) return;
    try { this.log.info(`Window: restore ${hwnd} ${runPowerShellSync(restoreScript({ title: this.title, hwnd, rect: this.home }))}`); } catch { /* the sim is gone */ }
  }

  /** Give the selected window the MCDU's size; remember the size before. Synchronous. */
  selectSize() {
    const hwnd = this.hwnd;
    if (!hwnd) return;
    try {
      const out = runPowerShellSync(sizeScript({ hwnd, ...this.size }));
      const orig = /orig:(\S+)/.exec(out), sized = /sized:(\S+)/.exec(out);
      if (orig) this.preSelect = parseWindowLine(orig[1]);
      if (sized) this.onResized();
      this.log.info(`Window: size ${hwnd} ${orig?.[1] ?? '?'} -> ${sized?.[1] ?? 'none'}`);
    } catch { /* the sim is gone */ }
  }

  /** Give the selected window back its size from before Select (the position is kept). Synchronous. */
  restoreSize() {
    const hwnd = this.hwnd, pre = this.preSelect;
    this.preSelect = null;
    if (!hwnd || !pre) return;
    try {
      const sized = /sized:(\S+)/.exec(runPowerShellSync(sizeScript({ hwnd, restore: pre })));
      if (sized) this.onResized();
      this.log.info(`Window: unsize ${hwnd} ${sized?.[1] ?? 'none'}`);
    } catch { /* the sim is gone */ }
  }

  /** The button on the iPad: put the popouts that are outside every screen on the main screen. Only on a press, and never the
   * window that is hidden with Hide. */
  showOffscreen() {
    const hwnds = this.offscreen.filter((h) => !(this.hide && h === this.hwnd));
    if (!hwnds.length || !this.watching) return false;
    const out = runPowerShellSync(showScript({ className: this.popout?.className, hwnds }));
    this.offscreen = [];   // the watcher reports again if any of them is still outside
    this.log.info(`Window: show on computer ${hwnds.join(', ')} -> ${out}`);
    return /^shown:\d/.test(out);
  }

  /** Exit: put a parked window and its size back. */
  restore() { this.stop(); this.restoreHidden(); this.restoreSize(); }
}
