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
import { isolatedEnv } from '../isolated-env.mjs';

const REPO = path.resolve(import.meta.dirname, '../..');

const hooks = path.join(REPO, '.githooks');

// A fake install the real-install fingerprint reads (#90): vanilla's top-level files and an
// extensions folder. Every hook runs with only it configured (isolatedEnv), never the user's own
const fakeInstall = fs.mkdtempSync(path.join(os.tmpdir(), 'hh-hook-install-'));
fs.writeFileSync(path.join(fakeInstall, '01.cat'), 'vanilla\n');
fs.mkdirSync(path.join(fakeInstall, 'extensions', 'chillheadhunter'), { recursive: true });
fs.writeFileSync(path.join(fakeInstall, 'extensions', 'chillheadhunter', 'content.xml'), '<content version="208"/>\n');

// git's own variables are dropped: when this test runs inside the hook, they point at this repo; so
// are the hook's own HH_SWI_ settings, which a forced push (HH_SWI_FORCE_REAL_INSTALL) passes on
const env = Object.fromEntries(Object.entries(isolatedEnv({ path: fakeInstall })).filter(([k]) => !k.startsWith('GIT_') && !k.startsWith('HH_SWI_')));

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
            test: `node -e "const e = process.env; require('fs').writeFileSync('.env.json', JSON.stringify({ require: e.HH_SWI_REQUIRE_REAL_INSTALL, skip: e.HH_SWI_SKIP_REAL_INSTALL }));" && ${stub('test', 'STUB_TEST_FAIL')}`,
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

// The real-install skip (#90): a push whose inputs to the real-install check match its last green
// run runs npm run test:fast instead of npm test, and says so
const SKIPPED = /real-install check: inputs unchanged since the last green run, skipped/;
// Commits what the working tree has (with the hooks off), so the next push sends something
function commitChange(dir, file = 'docs.md') {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.appendFileSync(path.join(dir, file), 'more\n');
    git(dir, ['add', '-A']);
    git(dir, ['-c', 'core.hooksPath=/dev/null', 'commit', '-q', '-m', 'next']);
}

test('a second push with the real-install inputs unchanged since a green run skips the real check, says so and runs npm run test:fast', () => {
    const { dir, remote } = pushable();
    assert.equal(push(dir).code, 0);
    assert.deepEqual(ran(dir), ['test']);
    commitChange(dir);
    const r = push(dir, { STUB_TEST_FAIL: '1' });
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, SKIPPED);
    assert.deepEqual(ran(dir), ['test:fast']);
    assert.equal(pushed(remote), '2');
});

// A fake install of its own, for the tests that change one
function ownInstall() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hh-hook-install-'));
    fs.cpSync(fakeInstall, dir, { recursive: true });
    return dir;
}

// Each input class of the real-install check, and a change to it between two pushes
const INPUT_CHANGES = {
    'patch/': (dir) => commitChange(dir, 'patch/hh_swi_patch/md/x.xml'),
    'checks/': (dir) => commitChange(dir, 'checks/hh_swi_checks/md/x.xml'),
    'x4-allowlist.json': (dir) => commitChange(dir, 'x4-allowlist.json'),
    'the lockfile': (dir) => commitChange(dir, 'package-lock.json'),
    "the check's code (tools/offline-check/)": (dir) => commitChange(dir, 'tools/offline-check/cli.mjs'),
    "the check's code (tools/ids.mjs)": (dir) => commitChange(dir, 'tools/ids.mjs'),
    "the check's code (tools/runner/x4-mod-runner.mjs)": (dir) => commitChange(dir, 'tools/runner/x4-mod-runner.mjs'),
    "Head Hunter's content.xml in the install": (dir, install) => {
        fs.writeFileSync(path.join(install, 'extensions', 'chillheadhunter', 'content.xml'), '<content version="209"/>\n');
        commitChange(dir);
    },
    'a new extension in the install': (dir, install) => {
        fs.mkdirSync(path.join(install, 'extensions', 'starwarsmod_m1'));
        fs.writeFileSync(path.join(install, 'extensions', 'starwarsmod_m1', 'ext_01.cat'), 'swi\n');
        commitChange(dir);
    },
    "vanilla's loose files in the install (t/)": (dir, install) => {
        fs.mkdirSync(path.join(install, 't'), { recursive: true });
        fs.writeFileSync(path.join(install, 't', '0001-l044.xml'), '<language/>\n');
        commitChange(dir);
    },
    "vanilla's catalogs in the install": (dir, install) => {
        fs.appendFileSync(path.join(install, '01.cat'), 'patched\n');
        commitChange(dir);
    },
};
for (const [input, change] of Object.entries(INPUT_CHANGES)) {
    test(`a change to ${input} since the last green run runs the real check again`, () => {
        const { dir } = pushable();
        const install = ownInstall();
        assert.equal(push(dir, { X4_PATH: install }).code, 0);
        assert.deepEqual(ran(dir), ['test']);
        change(dir, install);
        const r = push(dir, { X4_PATH: install });
        assert.equal(r.code, 0, r.out);
        assert.doesNotMatch(r.out, SKIPPED);
        assert.deepEqual(ran(dir), ['test']);
    });
}

test("a change inside a test extension core discovers outside patch/ and checks/ runs the real check again", () => {
    const { dir } = pushable();
    commitChange(dir, 'tools/extra/content.xml');
    commitChange(dir, 'tools/extra/tests.xml');
    assert.equal(push(dir).code, 0);
    commitChange(dir, 'tools/extra/md/x.xml');
    const r = push(dir);
    assert.equal(r.code, 0, r.out);
    assert.doesNotMatch(r.out, SKIPPED);
    assert.deepEqual(ran(dir), ['test', 'test']);
});

test('another install (X4_PATH) than the last green run runs the real check again', () => {
    const { dir } = pushable();
    assert.equal(push(dir).code, 0);
    commitChange(dir);
    assert.equal(push(dir, { X4_PATH: ownInstall() }).code, 0);
    assert.deepEqual(ran(dir), ['test', 'test']);
});

test('a failed real check records nothing: the next push runs it again', () => {
    const { dir, remote } = pushable();
    assert.notEqual(push(dir, { STUB_TEST_FAIL: '1' }).code, 0);
    assert.equal(pushed(remote), '0');
    const r = push(dir);
    assert.equal(r.code, 0, r.out);
    assert.doesNotMatch(r.out, SKIPPED);
    assert.deepEqual(ran(dir), ['test', 'test']);
});

test('a failed real check on changed inputs records nothing for them: each later push runs it again', () => {
    const { dir } = pushable();
    assert.equal(push(dir).code, 0);
    commitChange(dir, 'patch/hh_swi_patch/md/x.xml');
    assert.notEqual(push(dir, { STUB_TEST_FAIL: '1' }).code, 0);
    assert.notEqual(push(dir, { STUB_TEST_FAIL: '1' }).code, 0);
    assert.deepEqual(ran(dir), ['test', 'test', 'test']);
});

test('HH_SWI_FORCE_REAL_INSTALL runs the real check even with its inputs unchanged', () => {
    const { dir } = pushable();
    assert.equal(push(dir).code, 0);
    commitChange(dir);
    const r = push(dir, { HH_SWI_FORCE_REAL_INSTALL: '1' });
    assert.equal(r.code, 0, r.out);
    assert.doesNotMatch(r.out, SKIPPED);
    assert.deepEqual(ran(dir), ['test', 'test']);
});

test('a skipped real check still refuses the push while npm run test:fast fails', () => {
    const { dir, remote } = pushable();
    assert.equal(push(dir).code, 0);
    commitChange(dir);
    const r = push(dir, { STUB_FAST_FAIL: '1' });
    assert.notEqual(r.code, 0);
    assert.match(r.out, SKIPPED);
    assert.match(r.out, /npm run test:fast failed: push refused/);
    assert.equal(pushed(remote), '1');
});
