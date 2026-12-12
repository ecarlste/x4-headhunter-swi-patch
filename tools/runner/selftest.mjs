#!/usr/bin/env node
// npm run selftest: a self-test run (spec #60), a thin wrapper over x4-mod-runner's run command.
//   npm run selftest -- --tier <showcase|universe|real> [--only=<id>,<id>] [--json] ...
// Every argument passes through to `x4-mod-runner run`, and the wrapper adds
// --judge with JUDGED_IDS (tools/ids.mjs: Head Hunter and the patch), so a run judges their log
// lines without anyone naming them. The runner takes the game lock, deploys the patch, the check
// helper (the test extension, checks/hh_swi_checks/ with its tests.xml) and its harness into the
// install, runs the tier on the test profile and writes a run record; no install-patch first.
// It runs in the repo root, with X4_MOD_PATH set to this checkout's patch unless the environment
// already names a mod (the patch-off run's stub): x4.env's relative X4_MOD_PATH would otherwise
// point a worktree's run at the main checkout's patch. Exits with the runner's code: 0 passed,
// 1 tests or the log failed (a partial run never passes), 2 couldn't run.
// X4_MOD_RUNNER_BIN overrides the runner's bin (the tests use a fake one).
// Run: node tools/runner/selftest.mjs --tier <tier> [...]   (npm run selftest -- --tier <tier>)
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { JUDGED_IDS, PATCH_DIR } from '../ids.mjs';

const REPO = path.resolve(import.meta.dirname, '../..');

// x4-mod-runner's bin, from its package.json (the package exports no entry point)
function runnerBin() {
    if (process.env.X4_MOD_RUNNER_BIN) return process.env.X4_MOD_RUNNER_BIN;
    const pkgFile = fileURLToPath(import.meta.resolve('x4-mod-runner/package.json'));
    const { bin } = JSON.parse(fs.readFileSync(pkgFile, 'utf8'));
    return path.join(path.dirname(pkgFile), typeof bin === 'string' ? bin : bin['x4-mod-runner']);
}

const args = ['run', ...process.argv.slice(2), '--judge', JUDGED_IDS.join(',')];
const env = { ...process.env, X4_MOD_PATH: process.env.X4_MOD_PATH || path.join(REPO, PATCH_DIR) };
const r = spawnSync(process.execPath, [runnerBin(), ...args], { cwd: REPO, env, stdio: 'inherit' });
if (r.error) {
    console.error(`selftest: couldn't start x4-mod-runner: ${r.error.message}`);
    process.exit(2);
}
if (r.signal) process.kill(process.pid, r.signal);
process.exit(r.status ?? 2);
