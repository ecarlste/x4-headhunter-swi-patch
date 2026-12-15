// The move onto x4-modkit (spec #58, then 1.3.0 in #71) left nothing of the old checker behind:
// no file names the retired path settings or the deleted modules (lints.mjs went when core's
// layer-files check took its three rules, at-optional.mjs when core took its at-optional rule in
// 1.4.1, #95), and the dev dependencies are x4-modkit, its game-test runner x4-mod-runner (spec
// #60), plus at most one XML library, each with the reason it stays written next to it in
// package.json.
// The ADRs are a record of what was decided, so they may name what was retired. Only what git tracks
// is read (git ls-files: committed or staged, what a commit can change), so an untracked note that
// names a retired file doesn't refuse an unrelated commit (#72).
// Run: node --test tools/offline-check/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const REPO = path.resolve(import.meta.dirname, '../..');
const SELF = path.relative(REPO, import.meta.filename);

// The repo's own text files git tracks (committed or staged) under root: the tools, the docs, the
// hooks and the root files, but not the ADRs. env is the child git's: this repo's own, inherited
// from the hook when it runs in one, so a commit's index is the one read
function files(root = REPO, env = process.env) {
    const r = spawnSync('git', ['ls-files', '-z'], { cwd: root, env, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout.split('\0').filter(Boolean)
        .filter((rel) => !rel.split('/').some((part) => ['node_modules', '.scratch', '.claude', 'adr'].includes(part)))
        .filter((rel) => /\.(mjs|js|sh|md|json|xml|lua)$|^\.githooks\/pre-(commit|push)$/.test(rel) && path.basename(rel) !== 'package-lock.json')
        .filter((rel) => fs.existsSync(path.join(root, rel)));
}

test('the scan reads the files git tracks, committed or staged, and not an untracked one', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hh-retired-'));
    // git's own variables are dropped: when this test runs inside the hook, they point at this repo
    const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
    const git = (...args) => spawnSync('git', args, { cwd: dir, env: { ...env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.invalid', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.invalid' } });
    git('init', '-q');
    fs.mkdirSync(path.join(dir, 'docs'));
    fs.mkdirSync(path.join(dir, 'docs', 'adr'));
    for (const rel of ['committed.md', 'docs/staged.mjs', 'untracked.md', 'docs/adr/0001.md', 'notes.txt', 'deleted.md']) fs.writeFileSync(path.join(dir, rel), 'x\n');
    git('add', 'committed.md', 'docs/adr/0001.md', 'notes.txt', 'deleted.md');
    git('commit', '-q', '-m', 'c');
    git('add', 'docs/staged.mjs');
    fs.rmSync(path.join(dir, 'deleted.md'));
    assert.deepEqual(files(dir, env).sort(), ['committed.md', 'docs/staged.mjs']);
});

test('no file names a retired path setting or a deleted module of the old checker', () => {
    const retired = /\b(HH_PATH|SWI_PATH|X4_XSD_PATH|DEFAULT_EXTENSIONS)\b|paths\.mjs|temp-tree|known-harmless\.json|lints\.mjs|checkLoadErrorLints|at-optional\.mjs|checkAtOptional/;
    const hits = files()
        .filter((rel) => rel !== SELF)
        .flatMap((rel) => fs.readFileSync(path.join(REPO, rel), 'utf8').split('\n').map((line, i) => [rel, i + 1, line]))
        .filter(([, , line]) => retired.test(line))
        .map(([rel, n, line]) => `${rel}:${n}: ${line.trim()}`);
    assert.deepEqual(hits, []);
    for (const rel of ['tools/offline-check/paths.mjs', 'tools/offline-check/temp-tree.mjs', 'tools/offline-check/lints.mjs', 'tools/offline-check/at-optional.mjs']) assert.ok(!fs.existsSync(path.join(REPO, rel)), `${rel} is still there`);
});

// The old self-test runner (spec #42) went when the self-tests moved onto x4-mod-runner (spec #60,
// #85): its command and log tools, the three self-test extensions, the menu row that ran tests
// outside the harness, the runner's test list and its globals, and the folder list that found the
// extensions, and its tier flags. Past results in docs/verification.md name runs by their date and
// commit, not these
test('no file names the old self-test runner, its extensions or its menu row', () => {
    const retired = /hh_swi_selftest_|selftest:old|--real-timings|selftest -- --universe|copy-log|watch-log|tools\/selftest\/|tools\/logs\/|selftestDirs|Tests\.\$list|HHSWISelftest|Add_Menu_Row|Run self-tests|SETA_Waits|Keep_Player_Safe/;
    const hits = files()
        .filter((rel) => rel !== SELF)
        .flatMap((rel) => fs.readFileSync(path.join(REPO, rel), 'utf8').split('\n').map((line, i) => [rel, i + 1, line]))
        .filter(([, , line]) => retired.test(line))
        .map(([rel, n, line]) => `${rel}:${n}: ${line.trim().slice(0, 160)}`);
    assert.deepEqual(hits, []);
    for (const rel of ['tools/selftest', 'tools/logs', 'checks/hh_swi_selftest_showcase', 'checks/hh_swi_selftest_universe', 'checks/hh_swi_selftest_real_timings']) {
        assert.ok(!fs.existsSync(path.join(REPO, rel)), `${rel} is still there`);
    }
});

test('the dev dependencies are x4-modkit, x4-mod-runner plus at most one XML library, each with its reason next to it', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(REPO, 'package.json'), 'utf8'));
    const deps = Object.keys(pkg.devDependencies ?? {});
    assert.ok(deps.includes('x4-modkit'));
    assert.match(pkg['//devDependencies']?.['x4-mod-runner'] ?? '', /\w+ .*\w+ .*\w+/, "x4-mod-runner has no reason in package.json's \"//devDependencies\"");
    const xml = deps.filter((name) => name !== 'x4-modkit' && name !== 'x4-mod-runner');
    assert.ok(xml.length <= 1, `more than x4-modkit and one XML library: ${xml.join(', ')}`);
    assert.ok(xml.every((name) => ['@xmldom/xmldom', 'saxes', 'xpath'].includes(name)), `not an XML library: ${xml.join(', ')}`);
    for (const name of xml) assert.match(pkg['//devDependencies']?.[name] ?? '', /\w+ .*\w+ .*\w+/, `${name} has no reason in package.json's "//devDependencies"`);
});
