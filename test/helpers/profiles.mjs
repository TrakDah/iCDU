// SPDX-License-Identifier: GPL-3.0-or-later
// Test helper: the repo's official profiles (profiles/) as the app sees them, chosen by title as today.
import path from 'node:path';
import { createProfileStore } from '../../src/profiles/runtime.js';

export const repoRoot = path.resolve(import.meta.dirname, '..', '..');
export const store = createProfileStore({ officialDir: repoRoot });
export const profileFor = (title, extra = {}) => store.select({ title, ...extra });
export const pressSeq = (p, key, hold = false) => p?.pressSeq(key, hold) ?? null;
