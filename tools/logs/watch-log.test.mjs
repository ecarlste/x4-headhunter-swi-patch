// Tests for the log watch (watch-log.mjs), against a fake debuglog.txt in a temp profile and a
// fake process probe. Run: node --test tools/logs/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { watchLog } from './watch-log.mjs';
import { world, game, noWait, snapshot } from './fakes.mjs';

const kept = [
    '[=ERROR=] 1.00 [hh-swi-check] fast timings on',
    'Error in MD cue md.HeadHunterHunted.HuntersCreated: something',
    'Error in MD cue md.HH_SWI_Checks.Spawn: something',
    'Error in AI script headhunter on entity 0x1: something',
    'Error while parsing md/foo.xml',
    'LIB_Create_Ships: created 3',
    'Loading saved game save_003',
];
const dropped = [
    'Error in MD cue md.SomeOtherMod.Cue: something',
    'File I/O: Failed to verify the file signature for file hh_swi_checks/md/hh_swi_checks.xml',
    '[hh-swi-check] File I/O: Failed to verify the file signature',
    'just a line',
];

function lines() {
    const out = [];
    return { out, print: (line) => out.push(line) };
}

test('prints only the filtered lines of the current log', async () => {
    const w = world();
    fs.writeFileSync(w.log, [...kept, ...dropped].map((l, i) => (i % 2 ? `${l}\r\n` : `${l}\n`)).join(''));
    const p = lines();
    await watchLog({ log: w.log, isRunning: game([() => false]), sleep: noWait, print: p.print });
    assert.deepEqual(p.out, kept);
});

test('--until exits on its first match while X4 is still up, printing new lines only', async () => {
    const w = world();
    fs.writeFileSync(w.log, 'launch A\n[hh-swi-check] old line\n');
    const steps = [
        () => { fs.appendFileSync(w.log, '[hh-swi-check] test started\nnoise\n'); return true; },
        () => { fs.appendFileSync(w.log, '[hh-swi-check] test run: 3 PASS\n[hh-swi-check] after\n'); return true; },
        () => { throw new Error('probed after the match'); },
    ];
    const p = lines();
    const r = await watchLog({ log: w.log, isRunning: game(steps), sleep: noWait, print: p.print, until: /test run:/ });
    assert.equal(r.matched, true);
    assert.deepEqual(p.out, ['[hh-swi-check] test started', '[hh-swi-check] test run: 3 PASS']);
});

test('--until stops unmatched when X4 quits', async () => {
    const w = world();
    fs.writeFileSync(w.log, 'launch A\n');
    const steps = [
        () => { fs.appendFileSync(w.log, '[hh-swi-check] one\n'); return true; },
        () => false,
    ];
    const p = lines();
    const r = await watchLog({ log: w.log, isRunning: game(steps), sleep: noWait, print: p.print, until: /test run:/ });
    assert.equal(r.matched, false);
    assert.deepEqual(p.out, ['[hh-swi-check] one']);
});

test('--follow waits for X4, reads a relaunched log from its start, and exits with X4', async () => {
    const w = world();
    fs.writeFileSync(w.log, 'old launch\n[hh-swi-check] from the old run\n');
    const steps = [
        () => false, // not up yet
        () => { fs.writeFileSync(w.log, 'launch B\n[hh-swi-check] b1\n'); return true; },
        () => { fs.appendFileSync(w.log, 'Loading saved game x\n[hh-swi-'); return true; },
        () => { fs.appendFileSync(w.log, 'check] b2\n'); return true; },
        () => { fs.appendFileSync(w.log, '[hh-swi-check] at quit\n'); return false; },
        () => { throw new Error('probed after X4 quit'); },
    ];
    const p = lines();
    await watchLog({ log: w.log, isRunning: game(steps), sleep: noWait, print: p.print, follow: true });
    assert.deepEqual(p.out, ['[hh-swi-check] b1', 'Loading saved game x', '[hh-swi-check] b2', '[hh-swi-check] at quit']);
});

test('never writes to the profile folder', async () => {
    const w = world();
    fs.writeFileSync(w.log, 'launch A\n[hh-swi-check] x\n');
    const before = snapshot(w.profiles);
    const steps = [() => { fs.appendFileSync(w.log, ''); return true; }, () => false];
    await watchLog({ log: w.log, isRunning: game(steps), sleep: noWait, print: () => {}, follow: true });
    await watchLog({ log: w.log, isRunning: game([() => false]), sleep: noWait, print: () => {} });
    assert.deepEqual(snapshot(w.profiles), before);
});
