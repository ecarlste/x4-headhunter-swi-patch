// Tests for npm run selftest (tools/runner/selftest.mjs), the thin wrapper over x4-mod-runner's
// run command (spec #60), against a fake runner: a script that records the arguments, the
// working folder and X4_MOD_PATH it was started with, and exits with the code it is told to. No
// game, no install. Run: node --test tools/runner/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { isolatedEnv } from '../isolated-env.mjs';

const REPO = path.resolve(import.meta.dirname, '../..');
const wrapper = path.join(import.meta.dirname, 'selftest.mjs');

// A fake x4-mod-runner bin: writes what it was started with to <dir>/call.json and exits with
// FAKE_RUNNER_EXIT (0 by default)
function fakeRunner() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hh-fake-runner-'));
    const bin = path.join(dir, 'bin.mjs');
    fs.writeFileSync(bin, [
        "import fs from 'node:fs';",
        "import path from 'node:path';",
        "fs.writeFileSync(path.join(import.meta.dirname, 'call.json'), JSON.stringify({ args: process.argv.slice(2), cwd: process.cwd(), modPath: process.env.X4_MOD_PATH ?? null }));",
        "process.exit(Number(process.env.FAKE_RUNNER_EXIT ?? 0));",
    ].join('\n'));
    return { bin, call: () => JSON.parse(fs.readFileSync(path.join(dir, 'call.json'), 'utf8')) };
}

function selftest(args, env = {}) {
    const fake = fakeRunner();
    const r = spawnSync(process.execPath, [wrapper, ...args], {
        cwd: os.tmpdir(),
        env: isolatedEnv(null, { X4_MOD_RUNNER_BIN: fake.bin, ...env }),
        encoding: 'utf8',
    });
    return { ...r, call: r.status === null ? null : fake.call() };
}

test('it runs the tier through x4-mod-runner run, judging Head Hunter and the patch', () => {
    const { status, call, stderr } = selftest(['--tier', 'showcase']);
    assert.equal(status, 0, stderr);
    assert.deepEqual(call.args, ['run', '--tier', 'showcase', '--judge', 'ws_2992233767,hh_swi_patch']);
});

test('the judged ids are the shared list in tools/ids.mjs', async () => {
    const { JUDGED_IDS, HH_ID, PATCH_ID } = await import('../ids.mjs');
    assert.deepEqual(JUDGED_IDS, [HH_ID, PATCH_ID]);
});

test('--only and the other runner flags pass through unchanged, before the judged ids', () => {
    const { call } = selftest(['--tier', 'universe', '--only=rC2,rH1', '--json']);
    assert.deepEqual(call.args, ['run', '--tier', 'universe', '--only=rC2,rH1', '--json', '--judge', 'ws_2992233767,hh_swi_patch']);
});

test("the runner runs in the repo root on this checkout's patch, unless the environment names another mod", () => {
    const own = selftest(['--tier', 'showcase']).call;
    assert.equal(own.cwd, REPO);
    assert.equal(own.modPath, path.join(REPO, 'patch/hh_swi_patch'));
    const stub = selftest(['--tier', 'universe'], { X4_MOD_PATH: '/somewhere/else/hh_swi_patch' }).call;
    assert.equal(stub.modPath, '/somewhere/else/hh_swi_patch');
});

test("it exits with the runner's exit code", () => {
    for (const code of [0, 1, 2]) assert.equal(selftest(['--tier', 'real'], { FAKE_RUNNER_EXIT: String(code) }).status, code);
});

test('npm run selftest runs this wrapper', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(REPO, 'package.json'), 'utf8'));
    assert.equal(pkg.scripts.selftest, 'node tools/runner/selftest.mjs');
});
