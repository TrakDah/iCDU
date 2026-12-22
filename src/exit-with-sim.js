// SPDX-License-Identifier: GPL-3.0-or-later
// MSFS-CDU.exe --exit-with-sim (started from the sim's exe.xml): when iCDU ends. Separate from main.js so that it can be tested.

/**
 * Exits at once when the sim itself closes (quit). On close/error (a temporary interruption, or during the sim's startup) iCDU
 * stays and Sim reconnects; only if the sim is away for limitMs without a break does iCDU exit (exe.xml starts it again next
 * time). There is one timer: it starts with iCDU and with every interruption, and is cancelled when the sim connects.
 */
export function exitWithSim({ sim, log, quit, limitMs = 600_000, timers = { setTimeout, clearTimeout } }) {
  let timer = null;
  const cancel = () => { if (timer !== null) timers.clearTimeout(timer); timer = null; };
  const wait = () => {
    cancel();
    timer = timers.setTimeout(() => {
      timer = null;
      if (sim.connected) return;
      log.info(`No sim for ${limitMs / 60_000} min. Exiting.`); quit(0);
    }, limitMs);
    timer?.unref?.();
  };
  sim.on('connected', cancel);
  sim.on('lost', (reason) => {
    if (reason === 'quit') { cancel(); log.info('Sim closed. Exiting.'); quit(0); return; }
    log.info(`Sim connection lost (${reason}): waiting for it to come back.`);
    wait();
  });
  if (!sim.connected) wait();
}
