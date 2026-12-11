// Tests for the log reader (npm run log, the checklist's failure rule), spawned as a user runs it
// on hand-written fixture logs, with the repo's x4-allowlist.json and its patch and check helper
// over a fixture install (fixture-install.mjs). Core's own log check is pinned by core's tests;
// these prove the command wires it: the judged layers, the known-harmless list, the self-test verdicts.
// The reader only reads: the logs here are fixtures in this folder.
// Run: node --test tools/log-reader/
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { isolatedEnv } from '../isolated-env.mjs';
import { logInstall } from './fixture-install.mjs';

const here = path.dirname(new URL(import.meta.url).pathname);
const cli = path.join(here, 'cli.mjs');
const fixture = (name) => path.join(here, 'fixtures', name);

const x4 = await logInstall();
after(() => x4[Symbol.asyncDispose]());

const run = (args, env = {}, install = x4) => {
    const r = spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8', env: isolatedEnv(install, env) });
    return { code: r.status, out: r.stdout, err: r.stderr };
};

test('a clean log passes and prints its [hh-swi-check] lines in order', () => {
    const r = run([fixture('clean.txt')]);
    assert.equal(r.code, 0, r.out + r.err);
    const checks = r.out.split('\n').filter((l) => l.includes('[hh-swi-check]'));
    assert.deepEqual(checks.map((l) => /\[hh-swi-check\] ([^:]+):/.exec(l)[1]), ['make wanted', 'wanted table', 'wanted']);
    assert.match(r.out, /^8: .*\[hh-swi-check\] make wanted: \[0x1a2b\]/m);
    assert.match(r.out, /^0 failing$/m);
});

test('with no path it reads the log X4_LOG names, and writes nothing there', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hh-log-reader-'));
    const log = path.join(dir, 'debuglog.txt');
    fs.copyFileSync(fixture('errors.txt'), log);
    const r = run([], { X4_LOG: log });
    assert.equal(r.code, 1, r.out + r.err);
    assert.match(r.out, new RegExp(`^reading ${log.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'm'));
    assert.match(r.out, /^4 failing$/m);
    assert.deepEqual(fs.readdirSync(dir), ['debuglog.txt']);
    assert.equal(fs.readFileSync(log, 'utf8'), fs.readFileSync(fixture('errors.txt'), 'utf8'));
    fs.rmSync(dir, { recursive: true });
});

test("a log that can't be read is couldn't-check (exit 2), not a pass or a failure", () => {
    const r = run([path.join(os.tmpdir(), 'hh-log-reader-no-such-dir', 'debuglog.txt')]);
    assert.equal(r.code, 2, r.out + r.err);
    assert.match(r.err, /no-such-dir.*debuglog\.txt/);
    assert.doesNotMatch(r.out, /failing/);
});

test("with no install configured it can't check (exit 2)", () => {
    const r = run([fixture('clean.txt')], {}, null);
    assert.equal(r.code, 2, r.out + r.err);
    assert.match(r.err, /X4_PATH/);
    assert.doesNotMatch(r.out, /failing/);
});

test('unlisted Head Hunter, patch and helper errors fail the run, each printed with its continuation lines', () => {
    const r = run([fixture('errors.txt')]);
    assert.equal(r.code, 1, r.out + r.err);
    assert.match(r.out, /^FAIL 2: .*No matching node .* in patch file 'extensions\\hh_swi_patch\\/m);
    assert.match(r.out, /^FAIL 5: .*Error in MD cue md\.HeadHunterHunted\.HuntersCreated: /m);
    assert.match(r.out, /^ {5}\* Expression: \$Leader$/m);
    assert.match(r.out, /^ {5}\* Action: <create_order>, line 212$/m);
    assert.match(r.out, /^FAIL 11: .*Error in MD cue md\.HH_SWI_Checks\.ForceBail: /m);
    assert.match(r.out, /^9: .*\[hh-swi-check\] send hunters: /m);
    // the same cue as a known-harmless line, but another error: not harmless
    assert.match(r.out, /^FAIL 14: .*md\.HeadHunterMD\.SCapturedHandler: Property lookup failed/m);
    assert.match(r.out, /^4 failing$/m);
});

// The self-test extensions are judged too: a run's gamestart patch error or the real-timings
// switch's MD error fails the log like the helper's own (#71)
test("a self-test extension's errors fail the run: its patch error and its MD script's", () => {
    const r = run([fixture('selftest-ext-errors.txt')]);
    assert.equal(r.code, 1, r.out + r.err);
    assert.match(r.out, /^FAIL 2: .*in patch file 'extensions\\hh_swi_selftest_showcase\\/m);
    assert.match(r.out, /^FAIL 4: .*Error in MD cue md\.HH_SWI_Selftest_Real_Timings\.Init: /m);
    assert.match(r.out, /^2 failing$/m);
});

test("errors from other mods and the game don't fail the run: SWI's own, an unknown mod's, the game's", () => {
    const r = run([fixture('other-mods.txt')]);
    assert.equal(r.code, 0, r.out + r.err);
    assert.doesNotMatch(r.out, /^FAIL/m);
    assert.match(r.out, /^7: .*\[hh-swi-check\] make wanted: /m);
    assert.match(r.out, /^2 error lines from the game or other mods, not judged$/m);
    assert.match(r.out, /^0 failing$/m);
    // the kuertee error in the clean log too
    assert.equal(run([fixture('clean.txt')]).code, 0);
});

test("#34: the File I/O signature lines aren't errors, and a known-harmless error with an instance suffix passes", () => {
    const r = run([fixture('signature.txt')]);
    assert.equal(r.code, 0, r.out + r.err);
    assert.match(r.out, /^harmless 4: .*SCapturedHandler<inst:61a6432>: Can not use add_holomap_text/m);
    assert.match(r.out, /^0 failing$/m);
});

test('the known-harmless lines pass, each listed with the reason from x4-allowlist.json, printed once per entry', () => {
    const r = run([fixture('harmless.txt')]);
    assert.equal(r.code, 0, r.out + r.err);
    assert.doesNotMatch(r.out, /^FAIL/m);
    assert.match(r.out, /^harmless 5: .*md\.HeadHunterMD\.SCapturedHandler<inst:1c038d>: Evaluated value 'null' is not a string$/m);
    assert.match(r.out, /^harmless 11: .*md\.HeadHunterMD\.LCapturedHandler: Evaluated value 'null' is not a string$/m);
    assert.match(r.out, /^harmless 15: .*md\.HeadHunterMD\.SCapturedHandler<inst:61a6432>: Can not use add_holomap_text while the map is not open\.$/m);
    assert.match(r.out, /^harmless 20: .*HuntersCreated: Evaluated EquipmentModsDefinition cannot be applied to any shield group$/m);
    assert.match(r.out, /^harmless 25: .*Error in AI script headhunter on entity 0x1d945e: Property lookup failed: \$debugchance$/m);
    assert.match(r.out, /^harmless 30: .*WatcherExpire<inst:41e5bcb>: Property lookup failed: \$enemy\.pilot\.\$attackedtime$/m);
    assert.match(r.out, /^harmless 34: .*WatcherExpire<inst:41e5bcb>: Failed to remove null\.\$beenattacked$/m);
    assert.match(r.out, /^harmless 37: .*WatcherExpire<inst:41e5bcb>: Failed to remove null\.\$attackedtime$/m);
    assert.match(r.out, /^harmless 41: .*HuntersCreated: Evaluated EquipmentModsDefinition cannot be applied to any weapon$/m);
    assert.match(r.out, /^harmless 46: .*TargetClaimed<inst:241eeb58>: Non-existing voice text on page 0, text ID 1008 \(list element #1\)$/m);
    assert.match(r.out, /^harmless 51: .*TargetClaimed<inst:241eeb58>: Non-existing voice text on page 0, text ID 12206 \(list element #3\)$/m);
    assert.match(r.out, /^harmless 56: .*HHBoard<inst:40e2c98>: There are 3 members in group of size 137 that could not be sorted/m);
    // each entry's reason once, with its issue when it has one
    const notes = r.out.split('\n').filter((l) => l.startsWith('     (known harmless: '));
    assert.equal(notes.length, 8, r.out);
    assert.equal(new Set(notes).size, 8);
    assert.match(r.out, /clears the ship's map label with a null text/);
    assert.match(r.out, /SWI's M\/L shields have none \(delay 0\).*issues\/36\)$/m);
    assert.match(r.out, /off-by-default debug line is lost.*issues\/37\)$/m);
    assert.match(r.out, /no gate path from the player's sector reaches.*issues\/55\)$/m);
    const checks = r.out.split('\n').filter((l) => l.includes('[hh-swi-check]'));
    assert.deepEqual(checks.map((l) => l.split(':')[0]), ['3', '9', '18']);
    assert.match(r.out, /^0 failing$/m);
});

// Self-test runs (spec #42, "Verdict lines"): each test's start and its one verdict, and the
// run's closing "test run:" line
test("a self-test run's verdicts are listed, and a run of PASSes with its closing line passes; the autostart lines print in order", () => {
    const r = run([fixture('selftest-pass.txt')]);
    assert.equal(r.code, 0, r.out + r.err);
    assert.match(r.out, /^2: .*\[hh-swi-check\] autostart: starting gamestart hh_swi_selftest_showcase$/m);
    assert.match(r.out, /^self-tests: 2 passed, 0 failed, 0 skipped$/m);
    assert.match(r.out, /^ {2}PASS hq-spike \(line 6\): hapes eligible and a hunter spawns in Coruscant \/ hapes eligible, hunter XYZ-123 in Coruscant$/m);
    assert.match(r.out, /^ {2}PASS 19\+ destroyed \(line 8\): /m);
    assert.match(r.out, /^0 failing$/m);
});

test('each FAIL verdict counts as a failing line; a SKIP is listed but does not fail', () => {
    const r = run([fixture('selftest-fail.txt')]);
    assert.equal(r.code, 1, r.out + r.err);
    assert.match(r.out, /^FAIL 3: .*test hq-spike: FAIL: /m);
    assert.match(r.out, /^ {2}FAIL hq-spike \(line 3\): .*timed out waiting for the hunter pick$/m);
    assert.match(r.out, /^ {2}SKIP 19\+ bailed \(line 5\): an eligible roster HQ \/ none in this game$/m);
    assert.match(r.out, /^self-tests: 0 passed, 1 failed, 1 skipped$/m);
    assert.match(r.out, /^1 failing$/m);
});

test("a test that started with no verdict, and a run with no closing 'test run:' line, fail the log", () => {
    const r = run([fixture('selftest-stalled.txt')]);
    assert.equal(r.code, 1, r.out + r.err);
    assert.match(r.out, /^FAIL 4: test 19\+ sold started and has no verdict$/m);
    assert.match(r.out, /^FAIL: the self-test run has no closing 'test run:' line \(it stalled, or X4 quit or was killed\)$/m);
    assert.match(r.out, /^2 failing$/m);
});

test('a PASS verdict does not cover an MD error in the self-tests: the error still fails the log', () => {
    const r = run([fixture('selftest-pass-with-error.txt')]);
    assert.equal(r.code, 1, r.out + r.err);
    assert.match(r.out, /^FAIL 4: .*Error in MD cue md\.HH_SWI_Tests\.HQ_Spike/m);
    assert.match(r.out, /^ {5}\* Expression: \$hq\.sector$/m);
    assert.match(r.out, /^ {2}PASS hq-spike \(line 7\): a \/ b$/m);
    assert.match(r.out, /^1 failing$/m);
});

test("a verdict on an error line core fails still counts as the test's verdict: the error fails once, the test has its verdict", () => {
    const r = run([fixture('selftest-verdict-on-error.txt')]);
    assert.equal(r.code, 1, r.out + r.err);
    assert.match(r.out, /^FAIL 4: .*Error in MD cue md\.HH_SWI_Checks\.Log<inst:1c>: \[hh-swi-check\] test hq-spike: PASS: a \/ b$/m);
    assert.doesNotMatch(r.out, /has no verdict/);
    assert.match(r.out, /^self-tests: 1 passed, 0 failed, 0 skipped$/m);
    assert.match(r.out, /^ {2}PASS hq-spike \(line 4\): a \/ b$/m);
    assert.match(r.out, /^1 failing$/m);
});

test('a log with no self-tests in it prints no self-test summary', () => {
    const r = run([fixture('clean.txt')]);
    assert.doesNotMatch(r.out, /self-tests:/);
});

// A partial run (npm run selftest --only): the tests not named log SKIP "not in --only"; they
// are expected, not failing, and the last line says the run is partial, so never a verdict
test("a partial run's not-in-only skips don't fail it, are counted not listed, and its last line says it is partial", () => {
    const r = run([fixture('selftest-partial.txt')]);
    assert.equal(r.code, 0, r.out + r.err);
    assert.match(r.out, /^self-tests: 1 passed, 0 failed, 3 skipped$/m);
    assert.match(r.out, /^ {2}PASS 6\/10 baddie victims \(line 8\): a \/ b$/m);
    assert.match(r.out, /^ {2}SKIP 9 Classic Baddies \(line 10\): an eligible baddie \/ none in this game$/m);
    assert.doesNotMatch(r.out, /^ {2}SKIP 19\+ destroyed/m);
    assert.match(r.out, /^ {2}2 not in --only \(skipped, not listed\)$/m);
    assert.equal(r.out.trimEnd().split('\n').at(-1), '0 failing, in a partial run (--only): not a verdict; the final commit needs full runs');
});

test('a FAIL in a partial run still fails it', () => {
    const r = run([fixture('selftest-partial-fail.txt')]);
    assert.equal(r.code, 1, r.out + r.err);
    assert.match(r.out, /^FAIL 10: .*test 9 Classic Baddies: FAIL: c \/ d$/m);
    assert.equal(r.out.trimEnd().split('\n').at(-1), '1 failing, in a partial run (--only): not a verdict; the final commit needs full runs');
});

// Showcase run 9: the player died in a space suit mid-run. A run that loses the player's ship
// (the runner's guard logs the ejection) or the player fails, whatever its verdicts.
test("the player's ejection and the player's death each fail the log", () => {
    const r = run([fixture('selftest-player-lost.txt')]);
    assert.equal(r.code, 1, r.out + r.err);
    assert.match(r.out, /^FAIL 4: .*the player was ejected into a space suit during test hq-spike/m);
    assert.match(r.out, /^FAIL 7: .*Game Over - Player has died/m);
    assert.match(r.out, /^FAIL 6: test 20 give-up started and has no verdict$/m);
    assert.match(r.out, /^4 failing$/m);
});
