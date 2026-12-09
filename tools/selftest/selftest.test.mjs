// Tests for npm run selftest (tools/selftest/cli.mjs) and its post-exit log copy
// (npm run copy-log's copier, tools/logs/copy-log.mjs), against temp folders only: a fake play.sh that writes a log into
// a fake profile, and a temp logs folder. Run: node --test tools/selftest/
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { logInstall } from '../log-reader/fixture-install.mjs';

const here = path.dirname(new URL(import.meta.url).pathname);
const cli = path.join(here, 'cli.mjs');
const fixtures = path.join(here, '../log-reader/fixtures');

// The log reader judges the copy over a fixture install, not the user's
const x4 = await logInstall();
after(() => x4[Symbol.asyncDispose]());

// A fake world: a profile root with 90000401, a logs folder, and a fake play.sh that records its
// args, copies the given fixture in as the session's debuglog.txt, and exits with PLAY_EXIT
function world(logFixture = 'selftest-pass.txt') {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hh-selftest-'));
    const profiles = path.join(root, 'X4');
    fs.mkdirSync(path.join(profiles, '90000401'), { recursive: true });
    const logs = path.join(root, 'logs');
    const play = path.join(root, 'play.sh');
    fs.writeFileSync(play, `#!/usr/bin/env bash
printf '%s\\n' "$@" > "${root}/play-args"
cp "${path.join(fixtures, logFixture)}" "${profiles}/90000401/debuglog.txt"
exit \${PLAY_EXIT:-0}
`, { mode: 0o755 });
    return { root, profiles, logs, play };
}

function run(w, args = [], env = {}) {
    const r = spawnSync(process.execPath, [cli, ...args], {
        encoding: 'utf8',
        env: { ...process.env, X4_PATH: x4.path, PLAY_SH: w.play, X4_PROFILE_ROOT: w.profiles, HH_LOGS_DIR: w.logs, ...env },
    });
    return { code: r.status, out: r.stdout, err: r.stderr };
}

const playArgs = (w) => fs.readFileSync(path.join(w.root, 'play-args'), 'utf8').trim().split('\n');

test('starts a showcase run through play.sh with the helper and --selftest, then reads the copied log', () => {
    const w = world();
    const r = run(w);
    assert.equal(r.code, 0, r.out + r.err);
    assert.deepEqual(playArgs(w), ['--checks', '--selftest']);
    const copy = path.join(w.logs, 'run1-debuglog.txt');
    assert.equal(fs.readFileSync(copy, 'utf8'), fs.readFileSync(path.join(fixtures, 'selftest-pass.txt'), 'utf8'));
    assert.match(r.err, new RegExp(`log copied to ${copy.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`));
    assert.match(r.out, new RegExp(`^reading ${copy.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'm'));
    assert.match(r.out, /^self-tests: 2 passed, 0 failed, 0 skipped$/m);
});

test('with --universe, starts the universe run', () => {
    const w = world();
    const r = run(w, ['--universe']);
    assert.equal(r.code, 0, r.out + r.err);
    assert.deepEqual(playArgs(w), ['--checks', '--selftest=universe']);
});

test('with --real-timings, the run has the timing overrides off (fast timings off) from the start', () => {
    for (const [args, want] of [
        [['--real-timings'], ['--checks', '--selftest', '--real-timings']],
        [['--universe', '--real-timings'], ['--checks', '--selftest=universe', '--real-timings']],
    ]) {
        const w = world();
        const r = run(w, args);
        assert.equal(r.code, 0, r.out + r.err);
        assert.deepEqual(playArgs(w), want);
    }
});

test("ends with the log reader's result: a failing verdict fails the command", () => {
    const w = world('selftest-fail.txt');
    const r = run(w);
    assert.equal(r.code, 1, r.out + r.err);
    assert.match(r.out, /^1 failing$/m);
});

test('a run killed past its limit still has its log copied and read, and fails', () => {
    const w = world('selftest-stalled.txt');
    const r = run(w, [], { PLAY_EXIT: '124' });
    assert.notEqual(r.code, 0);
    assert.ok(fs.existsSync(path.join(w.logs, 'run1-debuglog.txt')));
    assert.match(r.out, /no closing 'test run:' line/);
    assert.match(r.err, /play\.sh exited with 124/);
});

test('refuses an unknown argument without starting anything', () => {
    const w = world();
    const r = run(w, ['--galaxy']);
    assert.equal(r.code, 2);
    assert.match(r.err, /--galaxy/);
    assert.equal(fs.existsSync(path.join(w.root, 'play-args')), false);
});

test("a second run's log is kept as the next run, never over the first", () => {
    const w = world('selftest-pass.txt');
    assert.equal(run(w).code, 0);
    fs.writeFileSync(w.play, fs.readFileSync(w.play, 'utf8').replace('selftest-pass.txt', 'selftest-fail.txt'));
    const r = run(w);
    assert.equal(r.code, 1, r.out + r.err);
    assert.deepEqual(fs.readdirSync(w.logs).sort(), ['run1-debuglog.txt', 'run2-debuglog.txt']);
    assert.equal(fs.readFileSync(path.join(w.logs, 'run1-debuglog.txt'), 'utf8'), fs.readFileSync(path.join(fixtures, 'selftest-pass.txt'), 'utf8'));
    assert.equal(fs.readFileSync(path.join(w.logs, 'run2-debuglog.txt'), 'utf8'), fs.readFileSync(path.join(fixtures, 'selftest-fail.txt'), 'utf8'));
});

test('npm run selftest runs this script, and the logs folder is git-ignored', () => {
    const repo = path.resolve(here, '../..');
    const pkg = JSON.parse(fs.readFileSync(path.join(repo, 'package.json'), 'utf8'));
    assert.equal(pkg.scripts.selftest, 'node tools/selftest/cli.mjs');
    assert.match(fs.readFileSync(path.join(repo, '.gitignore'), 'utf8'), /^\.scratch\/$/m);
});

// --only: a partial run of the named tests (ids as in Tests.$list in hh_swi_tests.xml), in one X4
// launch; each id reaches play.sh as its own --only=<id>, in the test list's order
test('with --only, passes each named test to play.sh in test-list order, ids with spaces, commas, / and +', () => {
    const w = world();
    const r = run(w, ['--universe', '--only=11, 12,9 Classic Baddies,19+ bailed,6/10 baddie victims']);
    assert.equal(r.code, 0, r.out + r.err);
    assert.deepEqual(playArgs(w), ['--checks', '--selftest=universe',
        '--only=19+ bailed', '--only=6/10 baddie victims', '--only=9 Classic Baddies', '--only=11, 12']);
});

test('--only takes ids that contain ", " whole, and its spacing round the commas is free', () => {
    const w = world();
    const r = run(w, ['--only= 1, 4 ,hq-spike,11, 12']);
    assert.equal(r.code, 0, r.out + r.err);
    assert.deepEqual(playArgs(w), ['--checks', '--selftest', '--only=hq-spike', '--only=1, 4', '--only=11, 12']);
});

test('--only with --real-timings passes both on', () => {
    const w = world();
    const r = run(w, ['--real-timings', '--only=27']);
    assert.equal(r.code, 0, r.out + r.err);
    assert.deepEqual(playArgs(w), ['--checks', '--selftest', '--real-timings', '--only=27']);
});

test("an unknown --only id fails before X4 starts, listing the run's valid ids", () => {
    const w = world();
    const r = run(w, ['--only=27,no such test']);
    assert.equal(r.code, 2);
    assert.match(r.err, /no such test/);
    assert.match(r.err, /valid ids for the showcase run/);
    assert.match(r.err, /^ {2}hq-spike$/m);
    assert.match(r.err, /^ {2}19\+ bailed$/m);
    assert.equal(fs.existsSync(path.join(w.root, 'play-args')), false);
});

test("an id of the other run kind is not valid for this run: 28 is universe-only, hq-spike showcase-only", () => {
    for (const [args, id] of [[['--only=28'], '28'], [['--universe', '--only=hq-spike'], 'hq-spike']]) {
        const w = world();
        const r = run(w, args);
        assert.equal(r.code, 2, `${args}: ${r.err}`);
        assert.match(r.err, new RegExp(`unknown test id ${id.replace('+', '\\+')}`));
        assert.equal(fs.existsSync(path.join(w.root, 'play-args')), false);
    }
});

test('an empty --only fails before X4 starts', () => {
    for (const arg of ['--only=', '--only= , ', '--only']) {
        const w = world();
        const r = run(w, [arg]);
        assert.equal(r.code, 2, `${arg}: ${r.err}`);
        assert.equal(fs.existsSync(path.join(w.root, 'play-args')), false);
    }
});
