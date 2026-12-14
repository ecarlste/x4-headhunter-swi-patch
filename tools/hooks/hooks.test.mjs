// Tests for the guardrail hooks: .githooks/pre-commit (#31, made fast in #72) and .githooks/pre-push
// (#72), run through real `git commit`s and `git push`es in a temp repo whose npm scripts are stubs
// that pass or fail on demand and write their names to a .ran file, so a test sees which ones ran.
// Run: node --test tools/hooks/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const REPO = path.resolve(import.meta.dirname, '../..');

const hooks = path.join(REPO, '.githooks');

// git's own variables are dropped: when this test runs inside the hook, they point at this repo
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));

function git(dir, args, extra = {}) {
    const r = spawnSync('git', args, {
        cwd: dir,
        encoding: 'utf8',
        env: {
            ...env,
            GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.invalid',
            GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.invalid',
            ...extra,
        },
    });
    return { code: r.status, out: r.stdout + r.stderr };
}

// A stub npm script: notes its name in .ran, then fails when the env variable `fail` names is set
const stub = (name, fail = 'STUB_NEVER_SET') => `node -e "require('fs').appendFileSync('.ran', '${name}\\n'); if (process.env.${fail}) { console.log('not ok 1 - stub ${name}'); process.exit(1) }"`;

// A temp repo with the hooks enabled the documented way, and stub test:fast, test and check scripts
function repo({ nodeModules = true } = {}) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hh-hook-'));
    git(dir, ['init', '-q']);
    git(dir, ['config', 'core.hooksPath', hooks]);
    fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({
        private: true,
        scripts: {
            'test:fast': stub('test:fast', 'STUB_FAST_FAIL'),
            test: `node -e "const e = process.env; require('fs').writeFileSync('.env.json', JSON.stringify({ require: e.HH_SWI_REQUIRE_REAL_INSTALL, skip: e.HH_SWI_SKIP_REAL_INSTALL }))" && ${stub('test', 'STUB_TEST_FAIL')}`,
            check: stub('check'),
        },
    }));
    if (nodeModules) fs.mkdirSync(path.join(dir, 'node_modules'));
    fs.writeFileSync(path.join(dir, 'file.txt'), 'x\n');
    fs.writeFileSync(path.join(dir, '.gitignore'), '.ran\n.env.json\n');
    git(dir, ['add', 'file.txt', 'package.json', '.gitignore']);
    return dir;
}

const commit = (dir, extra) => git(dir, ['commit', '-q', '-m', 'test commit'], extra);
const commits = (dir) => git(dir, ['rev-list', '--count', '--all']).out.trim();
// Which stub scripts ran since the last call, in order
function ran(dir) {
    const file = path.join(dir, '.ran');
    const names = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split('\n').filter(Boolean) : [];
    fs.rmSync(file, { force: true });
    return names;
}

// A repo with one commit (made with the hooks off) and a bare remote to push it to
function pushable(opts) {
    const dir = repo(opts);
    const remote = fs.mkdtempSync(path.join(os.tmpdir(), 'hh-hook-remote-'));
    git(remote, ['init', '-q', '--bare']);
    git(dir, ['remote', 'add', 'origin', remote]);
    git(dir, ['-c', 'core.hooksPath=/dev/null', 'commit', '-q', '-m', 'test commit']);
    return { dir, remote };
}
const push = (dir, extra) => git(dir, ['push', '-q', 'origin', 'HEAD:refs/heads/main'], extra);
const pushed = (remote) => git(remote, ['rev-list', '--count', '--all']).out.trim();

test('a clean commit goes through, running neither the full npm test nor npm run check', () => {
    const dir = repo();
    const r = commit(dir);
    assert.equal(r.code, 0, r.out);
    assert.equal(commits(dir), '1');
    assert.deepEqual(ran(dir), ['test:fast']);
});

test('a commit is refused while a test fails, and the failure is shown', () => {
    const dir = repo();
    const r = commit(dir, { STUB_FAST_FAIL: '1' });
    assert.notEqual(r.code, 0);
    assert.match(r.out, /not ok 1 - stub test:fast/);
    assert.match(r.out, /npm run test:fast failed/);
    assert.equal(commits(dir), '0');
});

test('without node_modules, the commit is refused with "run npm install"', () => {
    const dir = repo({ nodeModules: false });
    const r = commit(dir);
    assert.notEqual(r.code, 0);
    assert.match(r.out, /run npm install/);
    assert.equal(commits(dir), '0');
});

test('a push runs the full npm test, real-install check included, once, and goes through when it passes', () => {
    const { dir, remote } = pushable();
    const r = push(dir);
    assert.equal(r.code, 0, r.out);
    assert.equal(pushed(remote), '1');
    assert.deepEqual(ran(dir), ['test']);
});

test('a push requires the real-install check: npm test runs with HH_SWI_REQUIRE_REAL_INSTALL set and a stray HH_SWI_SKIP_REAL_INSTALL dropped', () => {
    const { dir } = pushable();
    const r = push(dir, { HH_SWI_SKIP_REAL_INSTALL: '1' });
    assert.equal(r.code, 0, r.out);
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, '.env.json'), 'utf8')), { require: '1' });
});

test('a push is refused while the full npm test fails, and the failure is shown', () => {
    const { dir, remote } = pushable();
    const r = push(dir, { STUB_TEST_FAIL: '1' });
    assert.notEqual(r.code, 0);
    assert.match(r.out, /not ok 1 - stub test/);
    assert.match(r.out, /npm test failed: push refused/);
    assert.equal(pushed(remote), '0');
});

// A remote with a `gone` branch already on it, pushed with the hooks off, for the delete tests
function withRemoteBranch(opts) {
    const p = pushable(opts);
    git(p.dir, ['-c', 'core.hooksPath=/dev/null', 'push', '-q', 'origin', 'HEAD:refs/heads/gone']);
    return p;
}
const branches = (remote) => git(remote, ['branch', '--format=%(refname:short)']).out.trim().split('\n').filter(Boolean);

test('a push that only deletes branches goes through without running npm test: nothing new reaches the remote', () => {
    const { dir, remote } = withRemoteBranch();
    const r = git(dir, ['push', '-q', 'origin', '--delete', 'gone'], { STUB_TEST_FAIL: '1' });
    assert.equal(r.code, 0, r.out);
    assert.deepEqual(branches(remote), []);
    assert.deepEqual(ran(dir), []);
});

test('a push that deletes one branch and sends another still runs npm test', () => {
    const { dir, remote } = withRemoteBranch();
    const r = git(dir, ['push', '-q', 'origin', ':refs/heads/gone', 'HEAD:refs/heads/main'], { STUB_TEST_FAIL: '1' });
    assert.notEqual(r.code, 0);
    assert.match(r.out, /npm test failed: push refused/);
    assert.deepEqual(branches(remote), ['gone']);
    assert.deepEqual(ran(dir), ['test']);
});

test('without node_modules, the push is refused with "run npm install"', () => {
    const { dir, remote } = pushable({ nodeModules: false });
    const r = push(dir);
    assert.notEqual(r.code, 0);
    assert.match(r.out, /run npm install/);
    assert.equal(pushed(remote), '0');
});
