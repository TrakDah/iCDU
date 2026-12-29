// SPDX-License-Identifier: GPL-3.0-or-later
// The active profile and the popout watch that follows it (docs/architecture.md 8.1). Separate from main.js so that it can be
// tested without SimConnect or PowerShell.
import { ANY_POPOUT } from './profiles/registry.js';

/**
 * @param {{ profiles: { select: (id: any) => any }, keeper: { watch: (title: string|null, size?: any, popout?: any) => void }, log: any }} o
 */
export function createProfileSwitch({ profiles, keeper, log, video = null }) {
  let current, identity = null;
  return {
    get current() { return current; },
    get identity() { return identity; },
    /** Choose the profile again for an identity (a new title, a stable AircraftLoaded, changed profiles or a new assignment). */
    apply(id) {
      identity = id;
      const p = profiles.select(id);
      // The watch is always brought in line with the profile, also when the profile is unchanged: WindowKeeper.watch does
      // nothing when it already watches that title, and starts it again if it was stopped (GH3 review, point 2).
      video?.configure({ width: p?.popout?.videoWidth, followSize: !!p?.touch });
      // Every other aircraft (text screen, or no profile): only popouts outside every screen are reported.
      if (p?.screen === 'video') keeper.watch(p.window, p.popoutSize, p.popout);
      else keeper.watch(null, undefined, ANY_POPOUT);
      if (p?.id === current?.id && p?.fingerprint === current?.fingerprint) { current = p; return; }
      const before = current;
      current = p;
      log.info(`Profile: ${p ? `${p.id} (${p.source}${p.override ? ' + override' : ''}, match ${p.rank})` : 'none'}${id?.stable ? '' : ' (identity not yet stable)'}`);
      if (before && p && before.id !== p.id && id?.stable) log.warn(`Profile changed from ${before.id} to ${p.id} once the identity became stable`);
    },
    /** The sim connection was lost (quit, close or error): no active profile and no watch until the aircraft is known again.
     * A window handle is never carried over to the next connection. */
    lost() {
      identity = null; current = undefined;
      keeper.watch(null);
    },
  };
}
