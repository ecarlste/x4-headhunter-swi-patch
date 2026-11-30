// Tests for the log copier (copy-log.mjs), against temp folders only: a fake profile with a fake
// debuglog.txt, and a fake process probe that plays the game's part. Run: node --test tools/logs/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { copyLog } from './copy-log.mjs';
import { world, game, noWait, read, snapshot } from './fakes.mjs';

const runs = (w) => fs.readdirSync(w.dir).sort();

test("makes one copy per launch, run1 then run2, each with its own launch's log", async () => {
    const w = world();
    const launch = (first) => [
        () => { fs.writeFileSync(w.log, `${first}\n`); return true; },
        () => { fs.appendFileSync(w.log, 'played\n'); return true; },
        () => false,
    ];
    await copyLog({ log: w.log, dir: w.dir, isRunning: game(launch('launch A')), sleep: noWait });
    await copyLog({ log: w.log, dir: w.dir, isRunning: game(launch('launch B')), sleep: noWait });
    assert.deepEqual(runs(w), ['run1-debuglog.txt', 'run2-debuglog.txt']);
    assert.equal(read(path.join(w.dir, 'run1-debuglog.txt')), 'launch A\nplayed\n');
    assert.equal(read(path.join(w.dir, 'run2-debuglog.txt')), 'launch B\nplayed\n');
});

test('a log replaced mid-copy (X4 relaunched between passes) keeps both runs', async () => {
    const w = world();
    const steps = [
        () => { fs.writeFileSync(w.log, 'launch A\nA played\n'); return true; },
        // the relaunch lands while the copier is between passes: the log is a new one
        () => { fs.writeFileSync(w.log, 'launch B\n'); return true; },
        () => { fs.appendFileSync(w.log, 'B played\n'); return true; },
        () => false,
    ];
    await copyLog({ log: w.log, dir: w.dir, isRunning: game(steps), sleep: noWait });
    assert.deepEqual(runs(w), ['run1-debuglog.txt', 'run2-debuglog.txt']);
    assert.equal(read(path.join(w.dir, 'run1-debuglog.txt')), 'launch A\nA played\n');
    assert.equal(read(path.join(w.dir, 'run2-debuglog.txt')), 'launch B\nB played\n');
});

test("started while a game runs, it continues that game's log in its run", async () => {
    const w = world();
    fs.mkdirSync(w.dir, { recursive: true });
    fs.writeFileSync(path.join(w.dir, 'run1-debuglog.txt'), 'launch A\n');
    fs.writeFileSync(path.join(w.dir, 'run2-debuglog.txt'), 'launch B\n');
    fs.writeFileSync(w.log, 'launch B\nB played\n');
    const steps = [
        () => { fs.appendFileSync(w.log, 'more\n'); return true; },
        () => false,
    ];
    await copyLog({ log: w.log, dir: w.dir, isRunning: game(steps), sleep: noWait });
    assert.deepEqual(runs(w), ['run1-debuglog.txt', 'run2-debuglog.txt']);
    assert.equal(read(path.join(w.dir, 'run1-debuglog.txt')), 'launch A\n');
    assert.equal(read(path.join(w.dir, 'run2-debuglog.txt')), 'launch B\nB played\nmore\n');
});

test('a new launch after older runs is numbered one past the highest there', async () => {
    const w = world();
    fs.mkdirSync(w.dir, { recursive: true });
    fs.writeFileSync(path.join(w.dir, 'run7-debuglog.txt'), 'launch old\n');
    const steps = [() => { fs.writeFileSync(w.log, 'launch new\n'); return true; }, () => false];
    await copyLog({ log: w.log, dir: w.dir, isRunning: game(steps), sleep: noWait });
    assert.equal(read(path.join(w.dir, 'run8-debuglog.txt')), 'launch new\n');
});

test('waits for X4 to come up, copies however long it runs, and returns when X4 exits', async () => {
    const w = world();
    fs.writeFileSync(w.log, 'last launch\n');
    let probes = 0;
    const isRunning = async () => {
        probes += 1;
        if (probes <= 3) return false; // not up yet: the old log is left alone
        if (probes === 4) fs.writeFileSync(w.log, 'launch A\n');
        if (probes <= 6000) { fs.appendFileSync(w.log, `${probes}\n`); return true; } // past any time limit
        fs.appendFileSync(w.log, 'quit\n'); // written as X4 quits, after the last pass while up
        return false;
    };
    const done = await copyLog({ log: w.log, dir: w.dir, isRunning, sleep: noWait });
    assert.equal(probes, 6001);
    assert.deepEqual(runs(w), ['run1-debuglog.txt']);
    assert.deepEqual(done, [path.join(w.dir, 'run1-debuglog.txt')]);
    const copy = read(path.join(w.dir, 'run1-debuglog.txt'));
    assert.match(copy, /^launch A\n4\n/);
    assert.match(copy, /\n6000\nquit\n$/);
});

test('never writes to the profile folder', async () => {
    const w = world();
    fs.writeFileSync(w.log, 'launch A\n');
    const before = snapshot(w.profiles);
    const steps = [() => true, () => true, () => false];
    await copyLog({ log: w.log, dir: w.dir, isRunning: game(steps), sleep: noWait });
    assert.deepEqual(snapshot(w.profiles), before);
});
