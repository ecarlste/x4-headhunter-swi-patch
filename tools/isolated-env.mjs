// The environment a command test spawns a command with: only the given fixture install
// configured (none if x4 is unset), with the user's own x4-modkit config and the repo's x4.env
// out of reach (an empty home), and env's keys over it. The empty homes are removed when the
// tests end.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const temps = [];
process.on('exit', () => temps.forEach((dir) => fs.rmSync(dir, { recursive: true, force: true })));

export function isolatedEnv(x4, env = {}) {
    const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'hh-home-'));
    temps.push(empty);
    const out = { ...process.env, HOME: empty, XDG_CONFIG_HOME: empty };
    for (const key of ['X4_PATH', 'X4_MOD_PATH', 'X4_LOG', 'NODE_TEST_CONTEXT']) delete out[key];
    if (x4) out.X4_PATH = x4.path;
    return { ...out, ...env };
}
