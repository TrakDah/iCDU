// SPDX-License-Identifier: GPL-3.0-or-later
// Who may change something in iCDU (review of 9f7de02). The home network is the boundary (cdu.js isLocalAddress), but a web page
// from elsewhere, opened in a browser on that network, sends its requests from inside it. The browser tells where they come from
// (Origin, Sec-Fetch-Site) and which name it used (Host), and a page cannot change those headers. No login and no settings.
import net from 'node:net';
import os from 'node:os';

/** Calls made by the scripts in the simulator; all others that change something are made by iCDU's own pages. */
export const SIM_CALLS = new Set(['/api/screen', '/api/sync', '/api/cmd']);

/** Host is this computer: an IP address, localhost, a name without dots, or the computer's name with any ending (.local, .lan).
 * A foreign domain that has been pointed at this computer (DNS rebinding) is not. */
export function isOwnHost(host, hostname = os.hostname()) {
  const name = String(host ?? '').replace(/:\d+$/, '').replace(/\.$/, '').toLowerCase();
  if (!name) return false;
  if (net.isIP(name.replace(/^\[(.*)\]$/, '$1')) || !name.includes('.')) return true;
  return name.split('.')[0] === String(hostname).toLowerCase();
}

const fromOtherSite = (h) => ['cross-site', 'same-site'].includes(String(h['sec-fetch-site'] ?? '').toLowerCase());

/** From iCDU's own page: Origin is the address the page was opened with. Every browser sends Origin with a POST to another site. */
export function fromOwnPage(headers, hostname) {
  const { host, origin } = headers;
  if (!isOwnHost(host, hostname)) return false;
  if (origin === undefined) return !fromOtherSite(headers);
  return origin.toLowerCase() === `http://${host}`.toLowerCase();
}

/** From a script in the simulator (coui://...): never from a web page, whose Origin is http(s), or "null" with Sec-Fetch-Site. */
export function fromSimulator(headers, hostname) {
  const { host, origin } = headers;
  if (!isOwnHost(host, hostname) || /^https?:/i.test(origin ?? '')) return false;
  return (origin !== undefined && origin !== 'null') || !fromOtherSite(headers);
}
