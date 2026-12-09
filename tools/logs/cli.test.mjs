// Tests for npm run copy-log and npm run watch-log as commands: the log under X4_PROFILE_ROOT, the
// runs in HH_LOGS_DIR, and X4_PROBE a stub probe that says X4 is up for its first few calls.
// Temp folders only. Run: node --test tools/logs/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { world, read } from './fakes.mjs';

const REPO = path.resolve(import.meta.dirname, '../..');

const here = path.dirname(new URL(import.meta.url).pathname);

// A probe that's up for `upFor` calls, then down; each up call appends a line to the log
function stubProbe(w, upFor) {
    const probe = path.join(w.root, 'probe.sh');
    fs.writeFileSync(probe, `#!/usr/bin/env bash
n=$(( $(cat "${w.root}/probes" 2>/dev/null || echo 0) + 1 )); echo $n > "${w.root}/probes"
[ $n -le ${upFor} ] || exit 1
echo "[hh-swi-check] tick $n" >> "${w.log}"
`, { mode: 0o755 });
    return probe;
}

function run(cli, w, probe, args = []) {
    const r = spawnSync(process.execPath, [path.join(here, cli), ...args], {
        encoding: 'utf8',
        env: { ...process.env, X4_PROFILE_ROOT: w.profiles, HH_LOGS_DIR: w.dir, X4_PROBE: probe, HH_LOG_POLL_MS: '0' },
    });
    return { code: r.status, out: r.stdout, err: r.stderr };
}

test("copy-log copies profile 90000401's log to HH_LOGS_DIR until X4 exits, writing nothing in the profile", () => {
    const w = world();
    fs.writeFileSync(w.log, 'launch A\n');
    const r = run('copy-log-cli.mjs', w, stubProbe(w, 2));
    assert.equal(r.code, 0, r.out + r.err);
    const log = 'launch A\n[hh-swi-check] tick 1\n[hh-swi-check] tick 2\n';
    assert.equal(read(path.join(w.dir, 'run1-debuglog.txt')), log);
    assert.match(r.out, /log 1: launch A/);
    assert.match(r.out, /X4 down: run1-debuglog\.txt kept/);
    // only the stub game wrote there: the log as it left it, and nothing else
    assert.deepEqual(fs.readdirSync(w.profiles, { recursive: true }), ['90000401', path.join('90000401', 'debuglog.txt')]);
    assert.equal(read(w.log), log);
});

test('watch-log --until exits 0 on its match and 1 when X4 quits first', () => {
    const w = world();
    fs.writeFileSync(w.log, 'launch A\n');
    const hit = run('watch-log-cli.mjs', w, stubProbe(w, 5), ['--until', 'tick 2']);
    assert.equal(hit.code, 0, hit.out + hit.err);
    assert.equal(hit.out, '[hh-swi-check] tick 1\n[hh-swi-check] tick 2\n');
    const w2 = world();
    fs.writeFileSync(w2.log, 'launch A\n');
    const miss = run('watch-log-cli.mjs', w2, stubProbe(w2, 1), ['--until', 'test run:']);
    assert.equal(miss.code, 1, miss.out + miss.err);
    assert.match(miss.err, /X4 quit before a line matched/);
});

test('watch-log --follow prints until X4 quits; with no flag it prints the current log', () => {
    const w = world();
    fs.writeFileSync(w.log, 'launch A\n');
    const f = run('watch-log-cli.mjs', w, stubProbe(w, 2), ['--follow']);
    assert.equal(f.code, 0, f.out + f.err);
    assert.equal(f.out, '[hh-swi-check] tick 1\n[hh-swi-check] tick 2\n');
    const once = run('watch-log-cli.mjs', w, stubProbe(w, 0));
    assert.equal(once.code, 0, once.out + once.err);
    assert.equal(once.out, '[hh-swi-check] tick 1\n[hh-swi-check] tick 2\n');
});

test('npm run copy-log and watch-log run the scripts, and the runs folder is git-ignored', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(REPO, 'package.json'), 'utf8'));
    assert.equal(pkg.scripts['copy-log'], 'node tools/logs/copy-log-cli.mjs');
    assert.equal(pkg.scripts['watch-log'], 'node tools/logs/watch-log-cli.mjs');
    assert.match(fs.readFileSync(path.join(REPO, '.gitignore'), 'utf8'), /^\/?\.scratch\/$/m);
});
