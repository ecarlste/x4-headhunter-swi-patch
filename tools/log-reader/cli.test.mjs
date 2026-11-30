// Tests for the log reader (the checklist's failure rule), on hand-written fixture logs.
// The reader only reads: the logs here are fixtures in this folder.
// Run: node --test tools/log-reader/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const here = path.dirname(new URL(import.meta.url).pathname);
const cli = path.join(here, 'cli.mjs');
const fixture = (name) => path.join(here, 'fixtures', name);

const run = (args, env = {}) => {
    const r = spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8', env: { ...process.env, ...env } });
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

test("with no path it reads profile 90000401's debuglog.txt under X4_PROFILE_ROOT, and writes nothing there", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hh-log-reader-'));
    const profile = path.join(root, '90000401');
    fs.mkdirSync(profile);
    fs.copyFileSync(fixture('errors.txt'), path.join(profile, 'debuglog.txt'));
    const before = fs.readdirSync(profile);
    const r = run([], { X4_PROFILE_ROOT: root });
    assert.equal(r.code, 1, r.out + r.err);
    assert.match(r.out, new RegExp(`^reading ${path.join(profile, 'debuglog.txt').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'm'));
    assert.match(r.out, /^4 failing$/m);
    assert.deepEqual(fs.readdirSync(profile), before);
    assert.equal(fs.readFileSync(path.join(profile, 'debuglog.txt'), 'utf8'), fs.readFileSync(fixture('errors.txt'), 'utf8'));
});

test("a log that isn't there is an error, not a pass", () => {
    const r = run([path.join(os.tmpdir(), 'hh-log-reader-no-such-dir', 'debuglog.txt')]);
    assert.equal(r.code, 2, r.out + r.err);
    assert.match(r.err, /no-such-dir.*debuglog\.txt not found/);
    assert.doesNotMatch(r.out, /failing/);
});

test('unlisted Head Hunter, patch and helper errors fail the run, each printed with its context lines', () => {
    const r = run([fixture('errors.txt')]);
    assert.equal(r.code, 1, r.out + r.err);
    assert.match(r.out, /^FAIL 2: .*No matching node .* in patch file 'extensions\\hh_swi_patch\\/m);
    assert.match(r.out, /^FAIL 5: .*Error in MD cue md\.HeadHunterHunted\.HuntersCreated: /m);
    assert.match(r.out, /^ {5}\* Action: <create_order>, line 212$/m);
    assert.match(r.out, /^FAIL 11: .*Error in MD cue md\.HH_SWI_Checks\.ForceBail: /m);
    assert.match(r.out, /^9: .*\[hh-swi-check\] send hunters: /m);
    // the same cue as the known-harmless line, but another error: not harmless
    assert.match(r.out, /^FAIL 14: .*md\.HeadHunterMD\.SCapturedHandler: Property lookup failed/m);
    assert.match(r.out, /^4 failing$/m);
});

test("the known-harmless lines (the text=\"null\" map-label clears, the difficulty-1 shield and weapon mods on SWI hunters, the HeadHunter order's missing $debugchance, the general-bounty watch on a bailed ship, the stand-down line a voiceless leader can't speak, the board's By Distance sort on ships no gate path reaches) don't fail the run, and are listed with why they're harmless", () => {
    const r = run([fixture('harmless.txt')]);
    assert.equal(r.code, 0, r.out + r.err);
    assert.doesNotMatch(r.out, /^FAIL/m);
    assert.match(r.out, /^harmless 5: .*md\.HeadHunterMD\.SCapturedHandler<inst:1c038d>: Evaluated value 'null' is not a string$/m);
    assert.match(r.out, /^harmless 11: .*md\.HeadHunterMD\.LCapturedHandler: Evaluated value 'null' is not a string$/m);
    assert.match(r.out, /^harmless 15: .*md\.HeadHunterMD\.SCapturedHandler<inst:61a6432>: Can not use add_holomap_text while the map is not open\.$/m);
    assert.match(r.out, /clears the ship's map label with a null text/);
    assert.match(r.out, /logged this way while the map is closed/);
    assert.match(r.out, /^harmless 20: .*md\.HeadHunterHunted\.HuntersCreated: Evaluated EquipmentModsDefinition cannot be applied to any shield group$/m);
    assert.match(r.out, /SWI's M\/L shields have none \(delay 0\).*#36/);
    assert.match(r.out, /^harmless 25: .*Error in AI script headhunter on entity 0x1d945e: Property lookup failed: \$debugchance$/m);
    assert.match(r.out, /off-by-default debug line is lost.*#37/);
    assert.match(r.out, /^harmless 30: .*md\.HeadHunterMD\.WatcherExpire<inst:41e5bcb>: Property lookup failed: \$enemy\.pilot\.\$attackedtime$/m);
    assert.match(r.out, /^harmless 34: .*WatcherExpire<inst:41e5bcb>: Failed to remove null\.\$beenattacked$/m);
    assert.match(r.out, /^harmless 37: .*WatcherExpire<inst:41e5bcb>: Failed to remove null\.\$attackedtime$/m);
    assert.match(r.out, /a bailed ship is ownerless/);
    assert.match(r.out, /^harmless 41: .*md\.HeadHunterHunted\.HuntersCreated: Evaluated EquipmentModsDefinition cannot be applied to any weapon$/m);
    assert.match(r.out, /skips only the weapon-damage mod.*#36/);
    assert.match(r.out, /^harmless 46: .*md\.HeadHunterHunted\.TargetClaimed<inst:241eeb58>: Non-existing voice text on page 0, text ID 1008 \(list element #1\)$/m);
    assert.match(r.out, /^harmless 51: .*TargetClaimed<inst:241eeb58>: Non-existing voice text on page 0, text ID 12206 \(list element #3\)$/m);
    assert.match(r.out, /after every hunter has its MoveDie/);
    assert.match(r.out, /^harmless 56: .*md\.HeadHunterBoard\.HHBoard<inst:40e2c98>: There are 3 members in group of size 137 that could not be sorted \(e\.g\. disconnected or unreachable\): member \{135\} = SITH Star Fighter Supremacy \(VIX-857\) \[0x61410ef\]$/m);
    assert.match(r.out, /no gate path from the player's sector reaches.*#55/);
    const checks = r.out.split('\n').filter((l) => l.includes('[hh-swi-check]'));
    assert.deepEqual(checks.map((l) => l.split(':')[0]), ['3', '9', '18']);
    assert.match(r.out, /^0 failing$/m);
});

// Self-test runs (spec #42, "Verdict lines"): each test's start and its one verdict, and the
// run's closing "test run:" line
test("a self-test run's verdicts are listed, and a run of PASSes with its closing line passes", () => {
    const r = run([fixture('selftest-pass.txt')]);
    assert.equal(r.code, 0, r.out + r.err);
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
    assert.match(r.out, /^ {2}PASS hq-spike \(line 7\): a \/ b$/m);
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
