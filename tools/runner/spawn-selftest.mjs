// Starting the selftest wrapper (tools/runner/selftest.mjs) from another runner command
// (selftest:final, selftest:patch-off; spec #60). Waits for it and returns spawnSync's result;
// when a signal ended the wrapper, the caller is ended by the same signal, so a Ctrl-C stops
// every tier rather than only the current one.
//   const r = spawnSelftest(['--tier', 'universe'], { stdio: 'inherit' });
import { spawnSync } from 'node:child_process';
import path from 'node:path';

export function spawnSelftest(args, options = {}) {
    const r = spawnSync(process.execPath, [path.join(import.meta.dirname, 'selftest.mjs'), ...args], options);
    if (r.signal) process.kill(process.pid, r.signal);
    return r;
}
