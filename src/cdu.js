// SPDX-License-Identifier: GPL-3.0-or-later
// MSFS-CDU (split out of MSFS-Deck 2026-12-18): the CDU in the browser on an iPad on the home network. No FMS logic of its own:
// the keys become the aircraft's own CDU commands (profiles: src/aircraft.js) and the screen is mirrored from the aircraft.
// Here: the text screen (sim-package/z-msfsdeck-cdu, see README.md) and the LAN filter.
// Marking: [OK] confirmed, [?] not tested in the sim.

const COLORS = ['white', 'green', 'cyan', 'blue', 'magenta', 'amber', 'yellow', 'red', 'grey', 'gray', 'disabled', 'inop'];

/** The WT renderer's classes for a cell ("green s-text") -> { color, small, inv }. */
export function cellStyle(styles, rowClass = '') {
  const all = `${rowClass} ${styles}`.split(/\s+/).filter(Boolean);
  // The cell's own colour wins over the row's.
  const own = String(styles).split(/\s+/).find((c) => COLORS.includes(c));
  const row = String(rowClass).split(/\s+/).find((c) => COLORS.includes(c));
  let color = own ?? row ?? 'white';
  if (color === 'gray' || color === 'disabled' || color === 'inop') color = 'grey';
  if (color === 'blue') color = 'cyan';
  const ownSize = String(styles).match(/\b([sd])-text\b/)?.[1];
  const rowSize = String(rowClass).match(/\b([sd])-text\b/)?.[1];
  const small = (ownSize ?? rowSize) === 's';
  const inv = all.some((c) => /^(inverse|inverted|invert|reverse)$/.test(c));
  // 787: input fields are grey boxes, marked per cell: box-s (start), box-m (middle), box-e (end) [OK 2026-12-19].
  const box = String(styles).match(/\bbox-([sme])\b/g)?.map((c) => c.slice(4)).join('');
  return box ? { color, small, inv, box } : { color, small, inv };
}

/**
 * What the sim package sends ({ side, rows: [{ cls, cells: [[text, styles], ...] }], exec, power })
 * -> what the web page draws ({ side, exec, power, rows: [[{ t, color, small, inv, box? }, ...], ...] }).
 * Tolerates junk: unknown fields are ignored, at most 16 rows x 40 cells (787: 14 x 38).
 */
export function normalizeScreen(payload) {
  if (!payload || !Array.isArray(payload.rows)) return null;
  const rows = payload.rows.slice(0, 16).map((r) => {
    const cls = typeof r?.cls === 'string' ? r.cls : '';
    const cells = Array.isArray(r?.cells) ? r.cells.slice(0, 40) : [];
    return cells.map((c) => {
      const text = Array.isArray(c) ? c[0] : c?.content;
      const styles = Array.isArray(c) ? c[1] : c?.styles;
      const t = String(text ?? ' ').slice(0, 2) || ' ';
      return { t, ...cellStyle(String(styles ?? ''), cls) };
    });
  });
  const out = { side: Number(payload.side) === 2 ? 2 : Number(payload.side) === 3 ? 3 : 1, exec: !!payload.exec, power: payload.power !== false, rows };
  const ins = normalizeIns(payload.ins);
  if (ins) out.ins = ins;
  const pms = normalizePms(payload.pms);
  if (pms) out.pms = pms;
  return out;
}

/** L-1011: the INS windows (digit windows, dots, lamps) from msfscdu_l1011.js. Unknown lamps are ignored. */
const INS_LAMPS = ['HOLD_LIGHT', 'KEY_HOLD_LIGHT', 'INSERT_LIGHT', 'TK_CHG_LIGHT', 'WARN', 'READY', 'ON_BAT', 'ALERT_INDEX', 'ALIGNMENT_STATUS',
  'PMS_CLIMB', 'PMS_CLIMB_1', 'PMS_CLIMB_2', 'PMS_CRUISE', 'PMS_DESCENT'];
/** L-1011: the PMS screen's title and six lines (left/right), as text. */
export function normalizePms(p) {
  if (!p || typeof p !== 'object') return null;
  const t = (v) => String(v ?? '').slice(0, 32);
  const six = (a) => Array.from({ length: 6 }, (_, i) => t(Array.isArray(a) ? a[i] : ''));
  return { title: t(p.title), left: six(p.left), right: six(p.right) };
}
export function normalizeIns(ins) {
  if (!ins || typeof ins !== 'object') return null;
  const str = (v, n) => String(v ?? '').slice(0, n).padEnd(n, ' ');
  const lamps = {};
  for (const k of INS_LAMPS) lamps[k] = Number(ins.lamps?.[k]) || 0;
  const dots = Array.isArray(ins.dots) ? ins.dots.slice(0, 6).map(Boolean) : [];
  const pos = (v, max) => (Number.isInteger(v) && v >= 0 && v <= max ? v : null);
  return { left: str(ins.left, 6), right: str(ins.right, 7), tk: str(ins.tk, 2), dots, lamps,
    mode: pos(ins.mode, 8), auto: pos(ins.auto, 2), wpt: pos(ins.wpt, 9) };
}

/** Only the home network may press the keys: loopback and private addresses (RFC 1918, link-local, IPv6 ULA). */
export function isLocalAddress(addr) {
  const a = String(addr ?? '').replace(/^::ffff:/i, '');
  if (a === '::1' || /^127\./.test(a)) return true;
  if (/^10\./.test(a) || /^192\.168\./.test(a) || /^169\.254\./.test(a)) return true;
  const m = /^172\.(\d+)\./.exec(a);
  if (m && +m[1] >= 16 && +m[1] <= 31) return true;
  return /^f[cd][0-9a-f]{2}:/i.test(a) || /^fe80:/i.test(a);
}
