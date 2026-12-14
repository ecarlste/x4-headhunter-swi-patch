// Tests for npm run selftest:patch-off (tools/runner/patch-off.mjs, spec #60): the universe tier
// on the stub patch, then the patch-fix list judged from the run record. Against a fake runner
// that prints a hand-written run record (run-record-fixture.mjs) as `--json` does; no game, no
// install. Also the stub itself: the patch's id and dependencies, no diffs, never a mod
// candidate. Run: node --test tools/runner/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseContentXml, resolveConfig } from 'x4-modkit';
import { HELPER_DIR, JUDGED_IDS, PATCH_DIR, PATCH_OFF_DIR } from '../ids.mjs';
import { isolatedEnv } from '../isolated-env.mjs';
import { fakeRunner } from './fake-runner.mjs';
import { PATCH_FIX_IDS } from './patch-fix-list.mjs';
import { runRecord } from './run-record-fixture.mjs';

const REPO = path.resolve(import.meta.dirname, '../..');

test("the stub patch is only a content.xml with the patch's id and dependencies", () => {
    assert.deepEqual(fs.readdirSync(path.join(REPO, PATCH_OFF_DIR)), ['content.xml']);
    const read = (dir) => parseContentXml(fs.readFileSync(path.join(REPO, dir, 'content.xml')));
    const [stub, patch] = [read(PATCH_OFF_DIR), read(PATCH_DIR)];
    assert.equal(stub.id, patch.id);
    assert.deepEqual(stub.dependencies, patch.dependencies);
    assert.equal(path.basename(PATCH_OFF_DIR), patch.id);
});

// Core's discovery (resolveConfig with no X4_MOD_PATH), on a copy of every content.xml and
// tests.xml the repo has, at their paths: this checkout's own x4.env, or the main checkout's, may
// set X4_MOD_PATH and skip discovery, so the copy has no x4.env and an empty home. npm run check,
// npm run log and the MCP tools rely on it finding the patch alone as the mod and the helper as
// the one test extension (spec #60), and on never taking the stub for a mod candidate
test("core's discovery finds the patch as the mod and the helper as the test extension, never the stub", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hh-discovery-'));
    try {
        fs.mkdirSync(path.join(root, '.git'));
        // the glob skips dot-folders, so the stub is added by name
        const files = [...fs.globSync('**/{content,tests}.xml', { cwd: REPO, exclude: (name) => name === 'node_modules' }), path.join(PATCH_OFF_DIR, 'content.xml')];
        for (const file of files) {
            fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
            fs.copyFileSync(path.join(REPO, file), path.join(root, file));
        }
        const { modCandidates, testExtensions } = resolveConfig(root, { env: { HOME: root, XDG_CONFIG_HOME: root } });
        assert.deepEqual(modCandidates, [path.join(root, PATCH_DIR, 'content.xml')]);
        assert.deepEqual(testExtensions, [path.join(root, HELPER_DIR)]);
    } finally {
        fs.rmSync(root, { recursive: true, force: true });
    }
});

const command = path.join(import.meta.dirname, 'patch-off.mjs');

// npm run selftest:patch-off against a fake runner that prints record (if any) and exits with exit
function patchOff({ record, exit = 1 } = {}) {
    const fake = fakeRunner({ exits: { universe: exit }, records: record ? { universe: record } : {} });
    try {
        const r = spawnSync(process.execPath, [command], { cwd: os.tmpdir(), env: isolatedEnv(null, { X4_MOD_RUNNER_BIN: fake.bin }), encoding: 'utf8' });
        return { ...r, calls: fake.calls() };
    } finally {
        fake.remove();
    }
}

// A universe run where every patch-fix test reports FAIL, with overrides by id (undefined: no
// verdict line at all), and the other tests as given
function universe(overrides = {}, others = [['rC2', 'PASS'], ['rH1', 'FAIL']]) {
    const tests = PATCH_FIX_IDS.map((id) => [id, id in overrides ? overrides[id] : 'FAIL']).filter(([, result]) => result !== undefined);
    return runRecord({ tier: 'universe', tests: [...others, ...tests] });
}

test('it runs the universe tier through the selftest wrapper on the stub patch, asking for the run record', () => {
    const { calls } = patchOff({ record: universe() });
    assert.equal(calls.length, 1);
    assert.deepEqual(calls[0].args, ['run', '--tier', 'universe', '--json', '--judge', JUDGED_IDS.join(',')]);
    assert.equal(calls[0].modPath, path.join(REPO, PATCH_OFF_DIR));
});

test('it passes when every patch-fix test reports FAIL, whatever the other tests report', () => {
    const { status, stdout, stderr } = patchOff({ record: universe() });
    assert.equal(status, 0, stdout + stderr);
    for (const id of PATCH_FIX_IDS) assert.match(stdout, new RegExp(`^ok {2}${id}: FAIL`, 'm'));
    assert.doesNotMatch(stdout, /rC2|rH1/);
    assert.match(stdout, new RegExp(`patch-off run: all ${PATCH_FIX_IDS.length} patch-fix tests seen to fail`));
});

test('a patch-fix test that reports PASS, SKIP, never reports, or has no verdict line fails the run, by name', () => {
    const [passed, skipped, silent, missing] = PATCH_FIX_IDS;
    const { status, stdout } = patchOff({ record: universe({ [passed]: 'PASS', [skipped]: 'SKIP', [silent]: null, [missing]: undefined }) });
    assert.equal(status, 1);
    assert.match(stdout, new RegExp(`^FAIL ${passed}: PASS, not FAIL`, 'm'));
    assert.match(stdout, new RegExp(`^FAIL ${skipped}: SKIP, not FAIL`, 'm'));
    assert.match(stdout, new RegExp(`^FAIL ${silent}: no verdict \\(started and never reported a test result\\)`, 'm'));
    assert.match(stdout, new RegExp(`^FAIL ${missing}: no verdict$`, 'm'));
    assert.match(stdout, new RegExp(`patch-off run: 4 of ${PATCH_FIX_IDS.length} patch-fix tests not seen to fail`));
});

test("a run that couldn't start (no run record) exits 2", () => {
    const { status, stderr } = patchOff({ exit: 2 });
    assert.equal(status, 2);
    assert.match(stderr, /no run record/);
});

test('npm run selftest:patch-off runs this command', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(REPO, 'package.json'), 'utf8'));
    assert.equal(pkg.scripts['selftest:patch-off'], 'node tools/runner/patch-off.mjs');
});
