#!/usr/bin/env node
// The log reader: applies the checklist's failure rule (docs/verification.md, "Failure rule") to
// a play or check session's debuglog.txt. It prints the [hh-swi-check] lines in order, and every
// MD cue or patch error naming Head Hunter, the patch or the helper: known-harmless ones (see
// known-harmless.json) with their note, the rest as FAIL. Self-test verdicts (spec #42) are listed
// at the end; a FAIL verdict, a test with no verdict, a run with no closing "test run:" line and
// the player ejected or dead each count as failing (docs/verification.md, "Self-test runs"); in a
// partial run (--only) the tests not named are expected skips, and the last line says it's
// partial. Exits 1 when any FAIL remains, 2 when the log can't be read. Read-only: it never
// writes to the profile folder.
// Run: node tools/log-reader/cli.mjs [debuglog.txt]   (npm run log)
// With no path it reads profile 90000401's log under X4_PROFILE_ROOT (see paths.mjs).
import fs from 'node:fs';
import { DEFAULT_PROFILE_ROOT, playLogPath } from '../offline-check/paths.mjs';

// X4 writes MD cue errors and patch errors (parse errors, "No matching node for path ... in
// patch file ...") as [=ERROR=] lines; an MD error's "* Expression: ..." lines follow it. The
// "Failed to verify the file signature ... (error: 14)" lines are FileIO notes every loose-file
// extension gets, not errors.
const isError = (line) => line.startsWith('[=ERROR=]') || line.includes('Error in MD cue');
// Whether a line names Head Hunter (its HeadHunter* scripts, its chillheadhunter folder), the
// patch or the helper (hh_swi_patch, hh_swi_checks, its scripts HH_SWI_Checks and HH_SWI_Tests,
// the self-test gamestarts hh_swi_selftest_*)
const namesHeadHunterPatchOrHelper = /headhunter|hh_swi_/i;

// A self-test's lines (spec #42, "Verdict lines"): "test <id>: start", then exactly one
// "test <id>: PASS|FAIL|SKIP: <expected> / <saw>", and the run's last line
// "test run: N passed, M failed, K skipped"
const testRunLine = /\[hh-swi-check\] test run: \d+ passed, \d+ failed, \d+ skipped/;
const testLine = /\[hh-swi-check\] test (.+?): (start|PASS|FAIL|SKIP)(?:: (.*))?$/;
// The player lost mid-run (showcase run 9 died in a space suit): the runner's guard logs an
// ejection, X4 logs a death. Either fails the log, whatever the verdicts.
const playerLost = /\[hh-swi-check\] self-tests: the player was ejected|Game Over - Player has died/;
// A partial run (npm run selftest --only): the runner logs this line, and a SKIP "not in --only"
// for each test not named. Those skips are expected; the last line says the run is partial.
const partialRun = /\[hh-swi-check\] self-tests: partial run \(--only\)/;
const notInOnly = /^not in --only\b/;

// The known-harmless list: its one copy, each entry with its note. match is a regular expression
// tested against the error line.
const harmless = JSON.parse(fs.readFileSync(new URL('./known-harmless.json', import.meta.url), 'utf8'))
    .map((entry) => ({ ...entry, re: new RegExp(entry.match) }));

const log = process.argv[2] || playLogPath(process.env.X4_PROFILE_ROOT || DEFAULT_PROFILE_ROOT);
let text;
try {
    text = fs.readFileSync(log, 'utf8');
} catch (e) {
    console.error(`log-reader: ${log} ${e.code === 'ENOENT' ? 'not found' : `can't be read (${e.code})`}`);
    process.exit(2);
}
const lines = text.split(/\r?\n/);
console.log(`reading ${log}`);

let failing = 0;
// The known-harmless entries whose note is printed already: each note prints once
const harmlessNotePrinted = new Set();
// Self-tests: every verdict in order, the tests started and not yet given one (id -> line), and
// whether a run is open (a test started since the last "test run:" line)
const verdicts = [];
const pending = new Map();
let runOpen = false;
const noVerdict = (id, at) => {
    failing++;
    console.log(`FAIL ${at}: test ${id} started and has no verdict`);
};
lines.forEach((line, i) => {
    const at = i + 1;
    if (playerLost.test(line)) {
        failing++;
        console.log(`FAIL ${at}: ${line}`);
        return;
    }
    if (line.includes('[hh-swi-check]')) {
        const t = testLine.exec(line);
        if (testRunLine.test(line)) {
            for (const [id, startAt] of pending) noVerdict(id, startAt);
            pending.clear();
            runOpen = false;
        } else if (t && t[2] === 'start') {
            if (pending.has(t[1])) noVerdict(t[1], pending.get(t[1]));
            pending.set(t[1], at);
            runOpen = true;
        } else if (t) {
            pending.delete(t[1]);
            verdicts.push({ id: t[1], verdict: t[2], text: t[3] ?? '', at });
            if (t[2] === 'FAIL') {
                failing++;
                console.log(`FAIL ${at}: ${line}`);
                return;
            }
        }
        console.log(`${at}: ${line}`);
        return;
    }
    if (!isError(line) || !namesHeadHunterPatchOrHelper.test(line)) return;
    const entry = harmless.find((h) => h.re.test(line));
    if (entry) {
        console.log(`harmless ${at}: ${line}`);
        if (!harmlessNotePrinted.has(entry)) console.log(`     (known harmless: ${entry.why})`);
        harmlessNotePrinted.add(entry);
        return;
    }
    failing++;
    console.log(`FAIL ${at}: ${line}`);
    for (let j = i + 1; j < lines.length && lines[j].startsWith('* '); j++) console.log(`     ${lines[j]}`);
});
for (const [id, startAt] of pending) noVerdict(id, startAt);
if (runOpen) {
    failing++;
    console.log(`FAIL: the self-test run has no closing 'test run:' line (it stalled, or X4 quit or was killed)`);
}
if (verdicts.length) {
    const count = (v) => verdicts.filter((x) => x.verdict === v).length;
    console.log(`self-tests: ${count('PASS')} passed, ${count('FAIL')} failed, ${count('SKIP')} skipped`);
    const unnamed = verdicts.filter((v) => v.verdict === 'SKIP' && notInOnly.test(v.text));
    for (const v of verdicts) if (!unnamed.includes(v)) console.log(`  ${v.verdict} ${v.id} (line ${v.at}): ${v.text}`);
    if (unnamed.length) console.log(`  ${unnamed.length} not in --only (skipped, not listed)`);
}
const partial = lines.some((line) => partialRun.test(line));
console.log(`${failing} failing${partial ? ', in a partial run (--only): not a verdict; the final commit needs full runs' : ''}`);
process.exit(failing ? 1 : 0);
