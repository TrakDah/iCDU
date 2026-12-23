// SPDX-License-Identifier: GPL-3.0-or-later
// The profiles in operation (Sprint 01B M3): loads official profiles (exe folder\profiles, manifest embedded) and
// the user's (<exe folder>\user), chooses a profile for the aircraft's identity and gives the rest of the app an object
// of the same shape as before (id, name, keyboard, screen, window, popoutSize, boxes, control()).
// Community profiles are only chosen by assignment on the iPad (M5, selection.json, 8.3/8.5).
import nodeFs from 'node:fs';
import path from 'node:path';
import { loadProfiles, applyOverride } from './loader.js';
import { officialManifest } from './manifest.js';
import { makeIdentity, selectProfile, matchRank } from './identity.js';
import { controlFor, pressSeq, evaluateCommands, fingerprint, commandsOf } from './commands.js';
import { emptySelection, readSelection, writeSelection, identityKey, findAssignment, setAssignment, removeAssignment } from './selection.js';
import { PMDG } from '../pmdg.js';
import { LAYOUTS, INTEGRATIONS, POPOUTS } from './registry.js';

/** The app's view of an effective profile (after inheritance and override). */
export function toRuntime(entry, profile = entry.profile) {
  const p = profile, s = p.screen ?? {};
  const holdMs = (hold) => (hold ? p.controls?.holdMs ?? 1200 : p.controls?.pressMs ?? 80);
  return {
    id: p.id, name: p.name, source: entry.source, status: entry.status, dir: entry.dir,
    keyboard: LAYOUTS[p.layout]?.keyboard ?? 'boeing',
    screen: s.source === 'video' ? 'video' : 'text',
    window: s.source === 'video' ? POPOUTS[s.popout]?.title ?? null : null,
    popout: s.source === 'video' ? POPOUTS[s.popout] ?? null : null,
    popoutSize: s.popoutSize, lskLines: s.lskLines,
    touch: !!LAYOUTS[p.layout]?.touch,   // the screen itself is tapped (POST /api/tap)
    integration: s.source === 'integration' ? s.integration : null,
    screenHint: PMDG[s.integration]?.hint ?? null,   // what to do when no screen comes (null = the sim package)
    boxes: !!INTEGRATIONS[s.integration]?.boxes,
    pressMs: p.controls?.pressMs,
    fingerprint: fingerprint(p),
    control: (k) => controlFor(p, k),
    pressSeq: (k, hold = false) => pressSeq(p, k, hold),
    /** Time a press takes incl. the pause after it (for the queue). */
    queueMs: (hold = false) => holdMs(hold) + 80,
    profile: p,
  };
}

/** Rank of an assignment on the iPad (above all automatic ones, 8.2). */
export const ASSIGNED_RANK = 5;

export function createProfileStore({ officialDir, userDir, log = { info() {}, warn() {} }, manifest, fs = nodeFs } = {}) {
  const selectionFile = userDir ? path.join(userDir, 'selection.json') : null;
  const store = {
    entries: [], overrides: new Map(), errors: [], selection: emptySelection(), selectionErrors: [], unreadable: false,
    /** Reads everything again. If that fails altogether the previous profiles stay in use. keepIfUnreadable: also if a single
     * file could not be read right now; store.unreadable then tells the caller to try again. */
    reload({ keepIfUnreadable = false } = {}) {
      let r;
      try {
        const m = manifest ?? officialManifest(path.join(officialDir, 'profiles'));
        r = loadProfiles({ officialDir, userDir, manifest: m, fs });
      } catch (e) {
        log.warn(`Profiles: could not be read, the previous ones stay in use: ${e.message}`);
        store.unreadable = true;
        store.errors = [{ file: officialDir, path: '', message: `the profiles could not be read, the previous ones stay in use (${e.message})` }];
        return store;
      }
      store.unreadable = r.errors.some((e) => e.unreadable);
      if (store.unreadable && keepIfUnreadable) return store;
      // Absolute blocks (9.1): a profile with blocked commands is not loaded.
      const ok = [];
      for (const e of r.profiles) {
        const ev = evaluateCommands(e.profile);
        if (ev.violations.length) { for (const v of ev.violations) r.errors.push({ file: e.file, path: 'controls', message: v }); continue; }
        e.experimental = ev.experimental;
        ok.push(e);
      }
      store.entries = ok; store.overrides = r.overrides; store.errors = r.errors;
      for (const e of ok) e.fingerprint = fingerprint(e.profile);
      if (selectionFile) {
        const s = readSelection(selectionFile, fs);
        store.selection = s.selection; store.selectionErrors = s.errors;
        for (const m of s.errors) log.warn(`Selection: ${m}`);
      }
      const n = (src) => ok.filter((e) => e.source === src).length;
      log.info(`Profiles: ${n('official')} official, ${n('community')} community, ${r.overrides.size} overrides, ${r.errors.length} errors`);
      for (const e of r.errors) log.warn(`Profile error: ${e.file}${e.path ? ` ${e.path}` : ''}: ${e.message}`);
      return store;
    },
    /** The profile for an identity from sim.js ({ aircraftLoaded, atcModel, title }), or undefined. */
    select(identity) {
      if (!identity?.title) return undefined;
      const id = makeIdentity(identity);
      const a = store.assignmentState(id);
      if (a && a.state !== 'active') log.warn(`Selection: ${a.profile} is assigned to this aircraft but not used (${a.state}); choose or approve it on the iPad`);
      let entry, rank;
      if (a?.state === 'active') { entry = a.entry; rank = ASSIGNED_RANK; }
      else {
        const sel = selectProfile(store.entries, id);
        if (sel.suggestions.length) log.info(`Profiles: community profiles match this aircraft (choose on the iPad): ${sel.suggestions.join(', ')}`);
        entry = sel.entry; rank = sel.rank;
      }
      if (!entry) return undefined;
      const ov = store.overrides.get(entry.id);
      const eff = applyOverride(entry.profile, ov);
      for (const e of eff.errors) log.warn(`Override ${entry.id}: ${e.path}: ${e.message}`);
      const rt = toRuntime(entry, eff.profile);
      rt.identity = id; rt.rank = rank; rt.override = !!ov && !eff.errors.length;
      rt.assignment = a ? { profile: a.profile, state: a.state } : null;
      return rt;
    },

    /**
     * The assignment for the identity and whether it can be used: state = 'active' | 'missing' (the profile does not exist)
     * | 'changed' (the community profile's function changed since the approval) | 'experimental-off' | 'unapproved'.
     */
    assignmentState(id) {
      const a = findAssignment(store.selection, id);
      if (!a) return null;
      const entry = store.entries.find((e) => e.id === a.profile);
      let state = 'active';
      if (!entry) state = 'missing';
      else if (entry.source !== 'official' && !a.fingerprint) state = 'unapproved';
      else if (entry.source !== 'official' && a.fingerprint !== entry.fingerprint) state = 'changed';
      else if (entry.experimental && !store.selection.allowExperimental) state = 'experimental-off';
      return { ...a, state, entry };
    },

    /** The profiles page's view: all profiles, errors, the identity and its assignment. */
    overview(identity) {
      const id = identity?.title ? makeIdentity(identity) : null;
      const a = id ? store.assignmentState(id) : null;
      const auto = id ? selectProfile(store.entries, id) : null;
      const profiles = store.entries.map((e) => {
        const ev = evaluateCommands(e.profile);
        const r = id ? matchRank(e.profile.match, id) : null;
        return {
          id: e.id, name: e.profile.name, source: e.source, status: e.status, dir: e.dir, base: e.base ?? null,
          modifiedOfficial: !!e.modifiedOfficial, experimental: !!e.experimental, namespace: e.profile.controls?.namespace ?? null,
          knownNamespace: ev.known, warnings: ev.warnings ?? [], fingerprint: e.fingerprint,
          commands: commandsOf(e.profile), override: store.overrides.has(e.id), matches: r ? r.rank : 0,
        };
      });
      return {
        identity: id, keys: id ? { aircraft: identityKey(id, 'aircraft'), livery: identityKey(id, 'livery') } : null,
        assignment: a ? { identity: a.identity, profile: a.profile, state: a.state, approvedAt: a.approvedAt ?? null } : null,
        automatic: auto?.entry?.id ?? null, suggestions: auto?.suggestions ?? [],
        allowExperimental: !!store.selection.allowExperimental,
        profiles, errors: [...store.errors, ...store.selectionErrors.map((m) => ({ file: 'selection.json', path: '', message: m }))],
        userDir: userDir ?? null,
      };
    },

    /**
     * Assign (and for a community profile approve) a profile for the identity. fingerprint is what the page showed:
     * if it does not match the profile now, the profile has changed in the meantime, and nothing is saved.
     */
    assign(identity, { profile, scope = 'aircraft', fingerprint: fp } = {}) {
      if (!selectionFile) return 'no user folder';
      const id = identity?.title ? makeIdentity(identity) : null;
      if (!id) return 'no aircraft';
      const entry = store.entries.find((e) => e.id === profile);
      if (!entry) return 'unknown profile';
      if (entry.experimental && !store.selection.allowExperimental) return 'experimental profiles are off';
      if (entry.source !== 'official' && fp !== entry.fingerprint) return 'profile changed: review it again';
      const key = identityKey(id, scope);
      if (!key) return 'no identity';
      setAssignment(store.selection, key, entry.source === 'official' ? { profile } : { profile, fingerprint: entry.fingerprint, approvedAt: new Date().toISOString() });
      writeSelection(selectionFile, store.selection, fs);
      log.info(`Selection: ${JSON.stringify(key)} -> ${profile}${entry.source === 'official' ? '' : ` (approved ${entry.fingerprint.slice(0, 19)}…)`}`);
      return null;
    },
    unassign(identity, { scope = 'aircraft' } = {}) {
      if (!selectionFile) return 'no user folder';
      const id = identity?.title ? makeIdentity(identity) : null;
      const key = id && identityKey(id, scope);
      if (!key) return 'no aircraft';
      if (removeAssignment(store.selection, key)) { writeSelection(selectionFile, store.selection, fs); log.info(`Selection: ${JSON.stringify(key)} -> automatic`); }
      return null;
    },
    setExperimental(on) {
      if (!selectionFile) return 'no user folder';
      store.selection.allowExperimental = !!on;
      writeSelection(selectionFile, store.selection, fs);
      log.info(`Selection: experimental profiles ${on ? 'allowed' : 'off'}`);
      return null;
    },

    /** Reloads when something changes in the user folder (profiles\, overrides\); onChange after the reload. A file that is
     * locked just then is tried again (5 times) with the previous profiles still in use; after that it is reported. */
    watch(onChange, { retryMs = 2000 } = {}) {
      if (!userDir || !fs.existsSync(userDir)) return () => {};
      let t = null;
      const later = (why, ms, tries) => {
        clearTimeout(t);
        t = setTimeout(() => {
          log.info(`Profiles: ${why}, reloading`);
          store.reload({ keepIfUnreadable: tries > 0 });
          if (store.unreadable && tries > 0) { later('a file could not be read', retryMs, tries - 1); return; }
          onChange?.();
        }, ms);
      };
      if (store.unreadable) later('a file could not be read at startup', retryMs, 5);
      const w = fs.watch(userDir, { recursive: true }, (ev, name) => {
        const n = String(name ?? '');
        if (/^selection\.json(\.tmp)?$/i.test(n)) return;   // iCDU's own file
        if (!/^(profiles|overrides)([\\/]|$)/i.test(n)) return;
        later(`change in ${n}`, 500, 5);
      });
      w.on('error', (e) => log.warn(`Profiles: watching ${userDir} failed: ${e.message}`));
      return () => { clearTimeout(t); w.close(); };
    },
  };
  return store.reload();
}
