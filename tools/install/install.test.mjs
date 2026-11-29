// Tests for tools/install/install.sh, run against a temp install only: it copies this repo's real
// patch/hh_swi_patch/ and checks/hh_swi_checks/ (reading them, never writing). Run: node --test tools/install/
import { test as nodeTest } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const here = path.dirname(new URL(import.meta.url).pathname);
const repo = path.resolve(here, '../..');
const script = path.join(here, 'install.sh');

// The same game lock and skip as tools/play/play.test.mjs
const gameLockSh = process.env.GAME_LOCK_SH || path.join(os.homedir(), 'workspace/x4-pirates-life-mod/tools/game-lock.sh');
const skip = !fs.existsSync(gameLockSh) &&
    `A Pirate's Life's game-lock script not found at ${gameLockSh}: clone that repo there or set GAME_LOCK_SH (see docs/play-setup.md)`;
const test = (name, fn) => nodeTest(name, { skip }, fn);

const PAIRS = [
    ['patch/hh_swi_patch', 'hh_swi_patch'],
    ['checks/hh_swi_checks', 'hh_swi_checks'],
    ['checks/hh_swi_selftest_showcase', 'hh_swi_selftest_showcase'],
    ['checks/hh_swi_selftest_universe', 'hh_swi_selftest_universe'],
    ['checks/hh_swi_selftest_real_timings', 'hh_swi_selftest_real_timings'],
];

// A fake install with Head Hunter and, optionally, an old copy of the patch and helper
function install({ old = true } = {}) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hh-install-'));
    const x4 = path.join(root, 'X4 Foundations - 8.00');
    const hh = path.join(x4, 'extensions', 'chillheadhunter');
    fs.mkdirSync(hh, { recursive: true });
    fs.writeFileSync(path.join(hh, 'content.xml'), '<content id="ws_2992233767" enabled="0">\n</content>\n');
    if (old) {
        for (const [, name] of PAIRS) {
            const dir = path.join(x4, 'extensions', name, 'md');
            fs.mkdirSync(dir, { recursive: true });
            fs.writeFileSync(path.join(dir, 'removed-since.xml'), '<old/>\n');
            fs.writeFileSync(path.join(x4, 'extensions', name, 'content.xml'), '<old/>\n');
        }
    }
    return { root, x4 };
}

function run(w, args = [], env = {}) {
    const r = spawnSync('bash', [script, ...args], {
        encoding: 'utf8',
        env: { ...process.env, X4_PATH: w.x4, X4_GAME_LOCK_WAIT: '0', ...env },
    });
    return { code: r.status, out: r.stdout, err: r.stderr };
}

// Every file under dir, relative, with its bytes
function tree(dir) {
    const out = {};
    for (const entry of fs.readdirSync(dir, { recursive: true, withFileTypes: true })) {
        if (!entry.isFile()) continue;
        const full = path.join(entry.parentPath, entry.name);
        out[path.relative(dir, full)] = fs.readFileSync(full, 'utf8');
    }
    return out;
}

function assertInstalled(w) {
    for (const [src, name] of PAIRS) {
        assert.deepEqual(tree(path.join(w.x4, 'extensions', name)), tree(path.join(repo, src)), name);
    }
}

test("replaces the installed patch and helper with the repo's, whole: files removed since are gone", () => {
    const w = install();
    const r = run(w);
    assert.equal(r.code, 0, r.err);
    assertInstalled(w);
    assert.match(r.err, /extensions\/hh_swi_patch replaced from patch\/hh_swi_patch/);
    assert.match(r.err, /extensions\/hh_swi_checks replaced from checks\/hh_swi_checks/);
});

test('installs both when neither is there yet', () => {
    const w = install({ old: false });
    const r = run(w);
    assert.equal(r.code, 0, r.err);
    assertInstalled(w);
});

test('leaves the other extensions alone, and leaves nothing else behind in the install', () => {
    const w = install();
    const before = fs.readFileSync(path.join(w.x4, 'extensions/chillheadhunter/content.xml'), 'utf8');
    assert.equal(run(w).code, 0);
    assert.equal(fs.readFileSync(path.join(w.x4, 'extensions/chillheadhunter/content.xml'), 'utf8'), before);
    assert.deepEqual(fs.readdirSync(path.join(w.x4, 'extensions')).sort(), ['chillheadhunter', 'hh_swi_checks', 'hh_swi_patch', 'hh_swi_selftest_real_timings', 'hh_swi_selftest_showcase', 'hh_swi_selftest_universe']);
    // game.queue is the game lock's own line folder, kept between runs
    assert.deepEqual(fs.readdirSync(w.x4).filter((f) => f !== 'game.queue'), ['extensions']);
});

test('releases the game lock when it is done', () => {
    const w = install();
    const r = run(w);
    assert.equal(r.code, 0, r.err);
    assert.equal(fs.existsSync(path.join(w.x4, 'game.lock')), false);
});

test('waits its turn: with the lock held elsewhere it touches nothing', () => {
    const w = install();
    const held = `token=someone-else\nwhat=play 90000401\nrepo=x4-headhunter-swi-patch\nbranch=main\npid=1\nhost=wsl\nstarted=2026-11-23T09:00:00Z\nheartbeat=0 2026-11-23T09:00:00Z\n`;
    fs.writeFileSync(path.join(w.x4, 'game.lock'), held);
    const r = run(w);
    assert.notEqual(r.code, 0);
    assert.match(r.err, /game lock|line|held/i);
    assert.equal(fs.readFileSync(path.join(w.x4, 'game.lock'), 'utf8'), held);
    assert.equal(fs.readFileSync(path.join(w.x4, 'extensions/hh_swi_patch/content.xml'), 'utf8'), '<old/>\n');
});

test('refuses when the install has no extensions folder', () => {
    const w = install();
    const r = run(w, [], { X4_PATH: path.join(w.root, 'nowhere') });
    assert.notEqual(r.code, 0);
    assert.match(r.err, /extensions not found/);
    assert.equal(fs.existsSync(path.join(w.root, 'nowhere')), false);
});

test('refuses an argument without touching anything', () => {
    const w = install();
    const r = run(w, ['--checks']);
    assert.notEqual(r.code, 0);
    assert.match(r.err, /--checks/);
    assert.equal(fs.readFileSync(path.join(w.x4, 'extensions/hh_swi_patch/content.xml'), 'utf8'), '<old/>\n');
});
