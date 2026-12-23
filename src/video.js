// SPDX-License-Identifier: GPL-3.0-or-later
// Video source: captures a popped-out MCDU window with ffmpeg (gfxcapture = Windows Graphics Capture, FFmpeg 8+)
// and hands the images out as MJPEG (multipart/x-mixed-replace) to the browsers. ffmpeg only runs when someone is watching.
import { spawn } from 'node:child_process';
import path from 'node:path';

const BOUNDARY = 'msfscduframe';
/** A client whose output buffer has not drained for this long is closed (an iPad that fell asleep, half-open TCP). */
export const BLOCKED_LIMIT_MS = 10000;
const CRLF = Buffer.from('\r\n');

/** Splits a stream of concatenated JPEG images (ffmpeg -f mjpeg) into whole images. */
export class JpegSplitter {
  constructor(onFrame) { this.buf = Buffer.alloc(0); this.onFrame = onFrame; }
  push(chunk) {
    this.buf = this.buf.length ? Buffer.concat([this.buf, chunk]) : chunk;
    for (;;) {
      const start = this.buf.indexOf(Buffer.from([0xff, 0xd8]));
      // No start marker: drop the bytes, but keep a trailing 0xFF, which may be the first half of FFD8 (GH3 review).
      if (start < 0) { this.buf = this.buf[this.buf.length - 1] === 0xff ? this.buf.subarray(-1) : Buffer.alloc(0); return; }
      // In the JPEG data 0xFF is always followed by 0x00 (or a marker), so FFD9 is only the end.
      const end = this.buf.indexOf(Buffer.from([0xff, 0xd9]), start + 2);
      if (end < 0) { if (start > 0) this.buf = this.buf.subarray(start); return; }
      this.onFrame(this.buf.subarray(start, end + 2));
      this.buf = this.buf.subarray(end + 2);
    }
  }
}

/** The ffmpeg arguments. windowTitle = the window's exact title, or "hwnd:N".
 * resize_mode=scale_aspect: if the window changes while we capture, it is scaled into the start size. No automatic
 * cropping or restart when the user drags the window (a deliberate choice: a wrong size is corrected by
 * clicking Select); Select gives the window the MCDU's size and restarts once.
 * -threads 1: with several threads the MJPEG encoder holds back a few frames before it lets the first one out. Measured
 * from a change in a window to the finished image at 15 fps: 201 ms with ffmpeg's default, 49 ms with one thread. */
export function ffmpegArgs({ windowTitle, fps = 8, quality = 5, width = 0 }) {
  const esc = (s) => String(s).replace(/[\\:',]/g, (c) => '\\' + c);
  const re = '^' + String(windowTitle).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$';
  // "hwnd:N" = exactly that window (src/window.js locks onto one of several with the same title), otherwise the title.
  const hwnd = /^hwnd:(\d+)$/.exec(String(windowTitle));
  const target = hwnd ? `hwnd=${hwnd[1]}` : `window_title=${esc(re)}`;
  const src = `gfxcapture=${target}:max_framerate=${fps}:capture_cursor=0:resize_mode=scale_aspect`;
  const scale = width ? `,scale=${width}:-2` : '';
  return ['-hide_banner', '-nostats', '-loglevel', 'info', '-f', 'lavfi', '-i',
    `${src},hwdownload,format=bgra${scale}`,
    '-r', String(fps), '-pix_fmt', 'yuvj420p', '-q:v', String(quality), '-threads', '1', '-f', 'mjpeg', 'pipe:1'];
}

/** Which ffmpeg.exe is used, always as an absolute path (never PATH): MSFS_CDU_FFMPEG, otherwise the package's
 * <baseDir>\ffmpeg\ffmpeg.exe, otherwise the repo's vendor\ffmpeg\ffmpeg.exe (development). If none exists: the package's path,
 * so that the error in the log and on the iPad points to where it should be. */
export function resolveFfmpeg({ env, baseDir, exists }) {
  if (env) return env;
  const candidates = [path.join(baseDir, 'ffmpeg', 'ffmpeg.exe'), path.join(baseDir, 'vendor', 'ffmpeg', 'ffmpeg.exe')];
  return candidates.find((p) => exists(p)) ?? candidates[0];
}

export class VideoSource {
  /** @param {{ log: any, ffmpeg?: string, fps?: number, width?: number }} o  (default 6 fps, 512 px wide) */
  constructor({ log, ffmpeg = 'ffmpeg', fps = 6, width = 512 }) {
    this.log = log; this.ffmpeg = ffmpeg; this.fps = fps; this.width = width;
    this.clients = new Set();
    this.state = new Map();   // res -> { addr, opened, sent, skipped, blocked, timer, reason }
    this.proc = null; this.windowTitle = null; this.size = null; this.resync = false;
    this.lastFrame = null; this.lastFrameAt = 0;
    this.error = null;
    this.followSize = false;   // restart on every new window size (touch: a tap must match the image exactly)
  }

  /** The image's width and whether it follows the window's size; from the popout type, set before the window is chosen. */
  configure({ width = 512, followSize = false } = {}) { this.width = width; this.followSize = followSize; }

  /** Which window to capture (null = none). A change restarts ffmpeg. */
  setWindow(title) {
    if (title === this.windowTitle) return;
    this.windowTitle = title; this.size = null; this.resync = false;
    // No start here: the window's size comes shortly (setSize) and starts ffmpeg once (otherwise every new
    // popout started ffmpeg twice).
    this.stop();
    this.clearFrame();   // a frame from the previous window is never shown for the new one
  }

  /** Forget the cached frame (a new client and /video.jpg then wait for the next real frame). */
  clearFrame() { this.lastFrame = null; this.lastFrameAt = 0; }

  /** The window's client area (src/window.js). The first size starts ffmpeg. Later changes (the user drags)
   * do not restart: gfxcapture scales the window into the start size. Only after resized() (Select/Unselect changed
   * the size) is it restarted once, so that the image gets the new size. null = the window is gone. */
  setSize(size) {
    const key = size ? `${size.w}x${size.h}` : null;
    if (key === this.size) return;
    const first = !this.size, resync = this.resync;
    this.size = key;
    if (!key) { this.clearFrame(); return; }   // the window is gone
    if (first || resync || this.followSize) { this.resync = false; this.restart(); }
  }

  /** iCDU itself changed the window's size (Select/Unselect): the next new size restarts ffmpeg. */
  resized() { this.resync = true; }

  restart() { this.stop(); if (this.ready) this.start(); }

  /** Start only when someone is watching and the window with its size is known. */
  get ready() { return !!(this.windowTitle && this.size && this.clients.size); }

  get live() { return Date.now() - this.lastFrameAt < 3000; }

  /** A browser that wants the stream. Backpressure per client: a frame is written in a single
   * write(); if that returns false the client is blocked, and the following whole frames are skipped until 'drain'.
   * If it stays blocked for BLOCKED_LIMIT_MS it is closed. Other clients are never affected, and the memory per client is
   * at most one frame beyond the socket's buffer. */
  addClient(res, addr = '?', page = '') {
    // At most one stream per page (the page id from the page's URL): a new stream from the same page closes the older one at once.
    if (page) for (const [r, old] of this.state) if (old.page === page) { old.reason = 'replaced by a newer stream from the same page'; this.dropClient(r); r.destroy(); }
    res.writeHead(200, { 'Content-Type': `multipart/x-mixed-replace; boundary=${BOUNDARY}`, 'Cache-Control': 'no-store', Connection: 'close' });
    res.socket?.setKeepAlive?.(true, 5000);
    const c = { addr, page, opened: Date.now(), sent: 0, skipped: 0, blocked: false, timer: null, reason: '' };
    this.state.set(res, c);
    this.clients.add(res);
    this.log.info(`Video: client opened ${addr} (${this.clients.size} active)`);
    res.on('drain', () => { c.blocked = false; clearTimeout(c.timer); c.timer = null; });
    res.on('error', (e) => { c.reason ||= `error ${e.code ?? e.message}`; });
    res.on('close', () => this.dropClient(res));
    if (this.lastFrame) this.write(res, this.lastFrame);
    clearTimeout(this.stopTimer);
    if (!this.proc && this.ready) this.start();
  }

  dropClient(res) {
    if (!this.clients.delete(res)) return;
    const c = this.state.get(res);
    this.state.delete(res);
    if (c) {
      clearTimeout(c.timer);
      const secs = Math.round((Date.now() - c.opened) / 1000);
      this.log.info(`Video: client closed ${c.addr} after ${secs} s (${c.reason || 'closed by the browser'}; ${c.sent} frames sent, ${c.skipped} skipped; ${this.clients.size} active)`);
    }
    if (!this.clients.size) this.stopSoon();
  }

  write(res, jpg) {
    const c = this.state.get(res);
    if (c?.blocked) { c.skipped++; return; }
    const ok = res.write(Buffer.concat([Buffer.from(`--${BOUNDARY}\r\nContent-Type: image/jpeg\r\nContent-Length: ${jpg.length}\r\n\r\n`), jpg, CRLF]));
    if (!c) return;
    c.sent++;
    if (ok) return;
    c.blocked = true;
    c.timer = setTimeout(() => {
      if (!c.blocked || !this.clients.has(res)) return;
      c.reason = `blocked for ${BLOCKED_LIMIT_MS / 1000} s`;
      res.destroy();
    }, BLOCKED_LIMIT_MS);
  }

  start() {
    const args = ffmpegArgs({ windowTitle: this.windowTitle, fps: this.fps, width: this.width });
    this.log.info(`Video: ffmpeg ${args.join(' ')}`);
    let proc;
    try { proc = spawn(this.ffmpeg, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }); } catch (e) { this.error = e.message; return; }
    this.proc = proc;
    this.error = null;
    const split = new JpegSplitter((jpg) => this.frame(proc, jpg));
    proc.stdout.on('data', (c) => split.push(c));
    let err = '';
    proc.stderr.on('data', (c) => {
      err = (err + c).slice(-2000);
    });
    proc.on('error', (e) => { this.error = `ffmpeg: ${e.message}`; this.log.warn(`Video: ${this.error}`); });
    proc.on('exit', (code) => {
      if (this.proc !== proc) return;
      this.proc = null;
      if (code) {
        this.error = err.trim().split('\n').pop() || `ffmpeg exit ${code}`;
        this.log.warn(`Video: ${this.error}`);
      }
      // The window may have closed or not exist yet: try again if someone is watching.
      if (this.ready) this.retry = setTimeout(() => { if (!this.proc && this.ready) this.start(); }, 3000);
    });
  }

  /** A frame from an ffmpeg process. Late frames from a process that has been stopped or replaced are ignored. */
  frame(proc, jpg) {
    if (this.proc !== proc) return;
    this.lastFrame = Buffer.from(jpg); this.lastFrameAt = Date.now();
    for (const res of this.clients) this.write(res, this.lastFrame);
  }

  /** The last client left: stop after 5 s (a short app switch keeps ffmpeg and the cached frame), then forget the frame. */
  stopSoon() { clearTimeout(this.stopTimer); this.stopTimer = setTimeout(() => { if (!this.clients.size) { this.stop(); this.clearFrame(); } }, 5000); }

  stop() {
    clearTimeout(this.retry);
    const p = this.proc; this.proc = null;
    if (p) p.kill();
  }
}
