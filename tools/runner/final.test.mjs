// Tests for npm run selftest:final (tools/runner/final.mjs, spec #60): the showcase, universe and
// real tiers in turn through the selftest wrapper, stopping at the first that fails. Against a
// fake runner told each tier's exit code; no game, no install. Run: node --test tools/runner/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { JUDGED_IDS, PATCH_DIR } from '../ids.mjs';
import { isolatedEnv } from '../isolated-env.mjs';
import { fakeRunner } from './fake-runner.mjs';

const REPO = path.resolve(import.meta.dirname, '../..');
const command = path.join(import.meta.dirname, 'final.mjs');

function final(exits = {}, args = []) {
    const fake = fakeRunner({ exits });
    try {
        const r = spawnSync(process.execPath, [command, ...args], { cwd: os.tmpdir(), env: isolatedEnv(null, { X4_MOD_RUNNER_BIN: fake.bin }), encoding: 'utf8' });
        const calls = fake.calls();
        return { ...r, calls, tiers: calls.map((c) => c.args[c.args.indexOf('--tier') + 1]) };
    } finally {
        fake.remove();
    }
}

test('it runs showcase, universe, then real through the selftest wrapper, on the patch, and passes when all three pass', () => {
    const { status, calls, tiers, stderr } = final();
    assert.equal(status, 0, stderr);
    assert.deepEqual(tiers, ['showcase', 'universe', 'real']);
    for (const c of calls) {
        assert.deepEqual(c.args, ['run', '--tier', c.args[2], '--judge', JUDGED_IDS.join(',')]);
        assert.equal(c.modPath, path.join(REPO, PATCH_DIR));
    }
});

test("it stops at the first tier that fails, exiting with that tier's code", () => {
    const cases = [
        [{ showcase: 1 }, ['showcase'], 1],
        [{ showcase: 2 }, ['showcase'], 2],
        [{ universe: 1 }, ['showcase', 'universe'], 1],
        [{ real: 1 }, ['showcase', 'universe', 'real'], 1],
        [{ universe: 2, real: 1 }, ['showcase', 'universe'], 2],
    ];
    for (const [exits, ran, code] of cases) {
        const { status, tiers, stderr } = final(exits);
        assert.equal(status, code, JSON.stringify(exits));
        assert.deepEqual(tiers, ran, JSON.stringify(exits));
        assert.match(stderr, new RegExp(`selftest:final: the ${ran.at(-1)} tier failed \\(exit ${code}\\)`));
    }
});

test('other runner flags pass through to every tier', () => {
    const { calls } = final({}, ['--json']);
    assert.equal(calls.length, 3);
    for (const c of calls) assert.deepEqual(c.args, ['run', '--tier', c.args[2], '--json', '--judge', JUDGED_IDS.join(',')]);
});

test('it refuses --tier and --only, which would make it something other than the three whole tiers', () => {
    for (const args of [['--tier', 'real'], ['--only=rC2'], ['--only', 'rC2']]) {
        const { status, calls, stderr } = final({}, args);
        assert.equal(status, 2, args.join(' '));
        assert.deepEqual(calls, []);
        assert.match(stderr, /selftest:final runs the three whole tiers/);
    }
});

test('npm run selftest:final runs this command', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(REPO, 'package.json'), 'utf8'));
    assert.equal(pkg.scripts['selftest:final'], 'node tools/runner/final.mjs');
});
