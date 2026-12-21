// SPDX-License-Identifier: GPL-3.0-or-later
// MSFS-CDU: the CDU on an iPad on the home network. Starts the SimConnect connection and the web server.
//   node src/main.js                 (development; or double-click MSFS-CDU.cmd)
//   MSFS-CDU.exe --exit-with-sim     (from the sim's exe.xml: exits when the sim closes)
import fs from 'node:fs';
import path from 'node:path';
import { Sim } from './sim.js';
import { startCduServer, CDU_PORT } from './cdu-server.js';
import { createProfileStore } from './profiles/runtime.js';
import { VideoSource, resolveFfmpeg } from './video.js';
import { WindowKeeper, restoreScript, runPowerShellSync } from './window.js';
import { VERSION } from './version.js';
import { execFileSync } from 'node:child_process';

// MSFS-CDU.exe --restore-window: bring the MCDU window back to the middle of the screen (if the program crashed
// while the window was parked). Starts nothing else.
if (process.argv.includes('--restore-window')) {
  runPowerShellSync(restoreScript({ title: 'WASMINSTRUMENT' }));
  process.exit(0);
}
const exitWithSim = process.argv.includes('--exit-with-sim');
// As MSFS-CDU.exe (Node SEA, tools/build-exe.mjs) the log is next to the exe; otherwise in the repo's logs/.
const isExe = /msfs-cdu\.exe$/i.test(process.execPath);
const baseDir = isExe ? path.dirname(process.execPath) : path.resolve(process.argv[1] ? path.dirname(process.argv[1]) : '.', '..');
const logDir = path.join(baseDir, 'logs');
fs.mkdirSync(logDir, { recursive: true });
const logPath = path.join(logDir, 'msfs-cdu.log');
// Start the log over once it has grown large (the exe starts with every sim session).
try { if (fs.statSync(logPath).size > 2_000_000) fs.renameSync(logPath, logPath + '.old'); } catch { /* no log yet */ }
// The start line and crashes are written synchronously: the sim did not start MSFS-CDU from exe.xml (2026-12-19) and the log was
// empty. With this it shows whether the exe starts but dies before the asynchronous log has been written.
const syncLine = (msg) => { try { fs.appendFileSync(logPath, `${new Date().toISOString()} ${msg}\n`); } catch { /* no disk */ } };
syncLine(`BOOT  MSFS-CDU ${VERSION}, pid ${process.pid}, parent ${process.ppid}, cwd ${process.cwd()}, args ${process.argv.slice(2).join(' ')}`);
process.on('uncaughtException', (e) => { syncLine(`CRASH ${e?.stack ?? e}`); process.exit(1); });
process.on('unhandledRejection', (e) => { syncLine(`CRASH (promise) ${e?.stack ?? e}`); process.exit(1); });
const logFile = fs.createWriteStream(logPath, { flags: 'a' });
const line = (lvl, msg) => {
  const s = `${new Date().toISOString()} ${lvl} ${msg}`;
  logFile.write(s + '\n');
  if (!isExe) console.log(s);   // the exe has no console window
};
const log = { info: (m) => line('INFO ', m), warn: (m) => line('WARN ', m), debug: () => {} };
const quit = (code) => logFile.end(() => process.exit(code));
// Exit: stop ffmpeg/PowerShell and put the MCDU window back where it was.
process.on('exit', () => { video?.stop(); keeper?.restore(); });
for (const sig of ['SIGINT', 'SIGTERM', 'SIGBREAK']) process.on(sig, () => { log.info(`${sig}: exiting`); quit(0); });

log.info(`MSFS-CDU starting${exitWithSim ? ' (exits with the sim)' : ''}`);
const sim = new Sim(log);
// 15 fps: 6 fps felt sluggish in testing; ffmpeg used 0.16 % of the CPU at 6 fps. MSFS_CDU_FPS changes it.
// The bundled ffmpeg.exe with an absolute path (IC-05): <exe folder>\ffmpeg\ffmpeg.exe in the package, vendor\ffmpeg\ffmpeg.exe
// in development (tools/ffmpeg/build-ffmpeg.sh). PATH is never used. MSFS_CDU_FFMPEG points to another binary.
const ffmpegCmd = resolveFfmpeg({ env: process.env.MSFS_CDU_FFMPEG, baseDir, exists: fs.existsSync });
const video = new VideoSource({ log, ffmpeg: ffmpegCmd, fps: Number(process.env.MSFS_CDU_FPS) || 15 });
// Which ffmpeg is used (path and version), so that every test can be tied to a binary (sprint 01, IC-01).
setTimeout(() => {
  let ver = 'missing: video mirroring is unavailable, text profiles still work';
  try { ver = execFileSync(ffmpegCmd, ['-hide_banner', '-version'], { encoding: 'utf8', windowsHide: true, timeout: 5000 }).split(/\r?\n/)[0]; } catch { /* missing or broken */ }
  log.info(`ffmpeg: ${ffmpegCmd} (${ver})`);
}, 0);
// Aircraft profiles as data (Sprint 01B): official ones in <exe folder>\profiles, the user's in <exe folder>\user
// (next to iCDU, where the user finds them; replaces %APPDATA%, 2026-12-21). The installer never replaces user\.
const profiles = createProfileStore({ officialDir: baseDir, userDir: path.join(baseDir, 'user'), log });
let current;
const profile = () => current;
// Aircraft with a video screen: capture the popped-out window that WindowKeeper follows (the latest popout, or the locked one).
// No window is moved without Hide on the iPad. Lock/Hide is never saved to disk (IC-03, 2026-12-21).
// The video captures the window WindowKeeper has locked onto (via the handle), so that Release popout and several popouts
// with the same title work (IC-03, 2026-12-21).
const keeper = new WindowKeeper({ log, onChange: (win) => video.setSize(win),
  onHandle: (hwnd) => video.setWindow(hwnd ? `hwnd:${hwnd}` : null), onResized: () => video.resized() });
// The profile is chosen again when the identity changes (first on the title, then on a stable AircraftLoaded, docs 8.1).
let identity = null;
function applyProfile(id) {
  identity = id;
  const p = profiles.select(id);
  if (p?.id === current?.id && p?.fingerprint === current?.fingerprint) { current = p; return; }
  const before = current;
  current = p;
  log.info(`Profile: ${p ? `${p.id} (${p.source}${p.override ? ' + override' : ''}, match ${p.rank})` : 'none'}${id?.stable ? '' : ' (identity not yet stable)'}`);
  if (before && p && before.id !== p.id && id?.stable) log.warn(`Profile changed from ${before.id} to ${p.id} once the identity became stable`);
  keeper.watch(p?.screen === 'video' ? p.window : null, p?.popoutSize, p?.popout);
}
sim.on('identity', applyProfile);
// Changed files in user\profiles or user\overrides: reload and choose again, without a restart (M5).
profiles.watch(() => applyProfile(identity));
// The profiles page (/profiles): overview, assignment, approval. Every change chooses the profile again at once.
const profileApi = {
  overview: () => profiles.overview(identity),
  assign: (b) => { const e = profiles.assign(identity, b); if (!e) applyProfile(identity); return e; },
  unassign: (b) => { const e = profiles.unassign(identity, b); if (!e) applyProfile(identity); return e; },
  experimental: (on) => { const e = profiles.setExperimental(on); if (!e) applyProfile(identity); return e; },
  reload: () => { profiles.reload(); applyProfile(identity); return null; },
};
sim.on('lost', () => { video.setWindow(null); keeper.watch(null); });
const cdu = startCduServer({ sim, log, profile, profiles: profileApi, video, popout: keeper, port: Number(process.env.MSFS_CDU_PORT) || CDU_PORT });

// Already running (port in use): exit, so that exe.xml + a manual start do not give two.
cdu.server.on('error', (e) => { if (e.code === 'EADDRINUSE') { log.warn('Port in use: another MSFS-CDU is running. Exiting.'); quit(0); } });

if (exitWithSim) {
  // Only when the sim itself closes (quit). On close/error (a temporary interruption, or during the sim's startup)
  // we stay and Sim reconnects; the 10-minute limit below exits if the sim never comes back.
  sim.on('lost', (reason) => {
    if (reason === 'quit') { log.info('Sim closed. Exiting.'); quit(0); return; }
    log.info(`Sim connection lost (${reason}): waiting for it to come back.`);
    setTimeout(() => { if (!sim.connected) { log.info('Sim did not come back in 10 min. Exiting.'); quit(0); } }, 600_000).unref();
  });
  // If the sim never started within 10 minutes: exit anyway (exe.xml starts us again next time).
  setTimeout(() => { if (!sim.connected) { log.info('No sim after 10 min. Exiting.'); quit(0); } }, 600_000).unref();
}
