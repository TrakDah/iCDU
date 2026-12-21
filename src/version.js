// SPDX-License-Identifier: GPL-3.0-or-later
// The program's version. The build (tools/build-exe.mjs) replaces __ICDU_VERSION__ with e.g. "0.2.0-dev+8d57a57";
// when the code is run directly with node it is "dev".
/* global __ICDU_VERSION__ */
export const VERSION = typeof __ICDU_VERSION__ === 'string' ? __ICDU_VERSION__ : 'dev';
