// Tests for the log reader (npm run log, the checklist's failure rule), spawned as a user runs it
// on hand-written fixture logs, with the repo's x4-allowlist.json and its patch and check helper
// over a fixture install (fixture-install.mjs). Core's own log check is pinned by core's tests;
// these prove the command wires it: core's discovery of the stack, the judged layers (Head Hunter,
// the patch and the helper) and the known-harmless list. Self-test verdicts are x4-mod-runner's
// (its run record, spec #60), never the reader's.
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
    assert.match(r.out, /^5 failing$/m);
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
    // #55: the patch sorts the board's unreachable wanted ships last, so the By Distance sort's
    // error is no longer known-harmless
    assert.match(r.out, /^FAIL 17: .*HHBoard<inst:40e2c98>: There are 3 members in group of size 137 that could not be sorted/m);
    assert.match(r.out, /^5 failing$/m);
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
    // each entry's reason once, with its issue when it has one
    const notes = r.out.split('\n').filter((l) => l.startsWith('     (known harmless: '));
    assert.equal(notes.length, 7, r.out);
    assert.equal(new Set(notes).size, 7);
    assert.match(r.out, /clears the ship's map label with a null text/);
    assert.match(r.out, /SWI's M\/L shields have none \(delay 0\).*issues\/36\)$/m);
    assert.match(r.out, /off-by-default debug line is lost.*issues\/37\)$/m);
    const checks = r.out.split('\n').filter((l) => l.includes('[hh-swi-check]'));
    assert.deepEqual(checks.map((l) => l.split(':')[0]), ['3', '9', '18']);
    assert.match(r.out, /^0 failing$/m);
});

// The reader reads no verdicts (spec #60): a self-test's lines, whatever their marker, are only
// lines; a FAIL among them fails nothing, and no self-test summary is printed
test("a self-test's verdict lines are only lines: a FAIL verdict doesn't fail the log, and no self-test summary is printed", () => {
    const r = run([fixture('verdict-lines.txt')]);
    assert.equal(r.code, 0, r.out + r.err);
    assert.match(r.out, /^3: .*\[hh-swi-check\] test hq-spike: FAIL: /m);
    assert.doesNotMatch(r.out, /self-tests:|has no verdict|no closing/);
    assert.match(r.out, /^0 failing$/m);
});

// The helper's own Lua logs its map self-test lines through DebugError, so they land on [=ERROR=]
// (the showcase tier run of 2026-12-11): they print in order and fail nothing
test("the helper's own Lua lines on [=ERROR=] print in order and don't fail the log", () => {
    const r = run([fixture('helper-lua.txt')]);
    assert.equal(r.code, 0, r.out + r.err);
    assert.match(r.out, /^2: .*\[hh-swi-check\] self-tests: map closed$/m);
    assert.match(r.out, /^3: .*\[hh-swi-check\] self-tests: map was not open$/m);
    assert.match(r.out, /^0 failing$/m);
});
