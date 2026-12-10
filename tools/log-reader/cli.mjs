#!/usr/bin/env node
// The log reader: applies the checklist's failure rule (docs/verification.md, "Failure rule") to
// a play or check session's debuglog.txt, with x4-modkit core's log check
// (docs/adr/0002-checks-run-on-x4-modkit.md). Core judges the log's error lines against the
// known-harmless list (the log entries in x4-allowlist.json) on an explicit stack: the check
// helper over the patch, with Head Hunter, the patch and the helper judged; lines another layer
// owns (SWI, SirNukes, vanilla) are not.
// Core also judges lines no layer owns, which on a real session are mostly the game's and other
// mods' noise. So the reader fails only an unallowed line a judged layer owns, or one naming
// Head Hunter or one of this repo's extensions (headhunter, hh_swi_), as the failure rule says;
// the rest are counted, not failed. This post-filter goes when core can scope the log check to
// judged layers (x4-modkit#193).
// It prints the [hh-swi-check] lines in order, the known-harmless lines with their reason (once
// per entry) and each failing line with its continuation lines. Self-test verdicts (spec #42) are
// judged here, on core's readLog, until #60 moves the self-tests onto x4-mod-runner: a FAIL
// verdict, a test with no verdict, a run with no closing "test run:" line and the player ejected
// or dead each count as failing (docs/verification.md, "Self-test runs"); in a partial run
// (--only) the tests not named are expected skips, and the last line says it's partial.
// Exits 0 pass, 1 when any FAIL remains, 2 when it couldn't check (the log can't be read, or no
// install is configured). Read-only: it never writes to the profile folder.
// Run: node tools/log-reader/cli.mjs [debuglog.txt]   (npm run log)
// With no path it reads the log X4_LOG names (core's config: the env, or the repo's x4.env).
import fs from 'node:fs';
import path from 'node:path';
import { checkLog, readLog } from 'x4-modkit';
import { HELPER_DIR, HELPER_ID, HH_ID, PATCH_DIR, PATCH_ID } from '../ids.mjs';

const REPO = path.resolve(import.meta.dirname, '../..');

const JUDGE = [HH_ID, PATCH_ID, HELPER_ID];
const stack = { top: path.join(REPO, HELPER_DIR), extraLayers: [path.join(REPO, PATCH_DIR)] };
// An unowned line counts when it names Head Hunter (its HeadHunter* scripts, its chillheadhunter
// folder) or one of this repo's extensions (hh_swi_patch, hh_swi_checks, the self-test
// extensions hh_swi_selftest_*, the scripts HH_SWI_Checks and HH_SWI_Tests)
const namesOurs = /headhunter|hh_swi_/i;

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

const report = await checkLog({
    cwd: REPO,
    stack,
    judge: JUDGE,
    allowlist: path.join(REPO, 'x4-allowlist.json'),
    path: process.argv[2] && path.resolve(process.argv[2]),
});
if (report.status === 'not-checked') {
    const { code, details } = report.reason ?? {};
    const what = code === 'log-unreadable' ? `${details?.path} can't be read` : `couldn't check: ${code} ${JSON.stringify(details ?? {})}`;
    console.error(`log-reader: ${what}`);
    process.exit(2);
}
const logPath = report.log.path;
const log = await readLog(logPath);
// The raw lines, to print each as the log has it
const raw = fs.readFileSync(logPath, 'utf8').split(/\r?\n/);
console.log(`reading ${logPath}`);

// Core's findings by line number
const findings = new Map(report.findings.filter((f) => f.subject.kind === 'log').map((f) => [f.subject.line.line, f]));
const judged = (f) => f.verdict === 'unallowed' && (JUDGE.includes(f.subject.line.layer) || (!f.subject.line.layer && namesOurs.test(f.subject.line.text)));

let failing = 0;
let notJudged = 0;
// The known-harmless entries whose reason is printed already: each prints once
const notePrinted = new Set();
// Self-tests: every verdict in order, the tests started and not yet given one (id -> line), and
// whether a run is open (a test started since the last "test run:" line)
const verdicts = [];
const pending = new Map();
let runOpen = false;
const noVerdict = (id, at) => {
    failing++;
    console.log(`FAIL ${at}: test ${id} started and has no verdict`);
};
for (const entry of log.lines) {
    const at = entry.line;
    const line = raw[at - 1];
    const finding = findings.get(at);
    const check = entry.text.includes('[hh-swi-check]');
    // The self-test lines are tracked whatever core says of the line, so a verdict on an error
    // line core fails is still the test's verdict
    let failVerdict = false;
    if (check) {
        const t = testLine.exec(entry.text);
        if (testRunLine.test(entry.text)) {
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
            failVerdict = t[2] === 'FAIL';
        }
    }
    // A failing line counts once, whether core fails it, it's a FAIL verdict or both
    if (finding && judged(finding)) {
        failing++;
        console.log(`FAIL ${at}: ${line}`);
        for (const more of entry.continuation ?? []) console.log(`     ${more}`);
        continue;
    }
    if (finding && finding.verdict !== 'allowed') notJudged++;
    if (playerLost.test(entry.text) || failVerdict) {
        failing++;
        console.log(`FAIL ${at}: ${line}`);
        continue;
    }
    if (check) {
        console.log(`${at}: ${line}`);
        continue;
    }
    if (finding?.verdict === 'allowed') {
        console.log(`harmless ${at}: ${line}`);
        const { index, reason, issue } = finding.entry;
        if (!notePrinted.has(index)) console.log(`     (known harmless: ${reason}${issue ? ` Issue: ${issue}` : ''})`);
        notePrinted.add(index);
    }
}
for (const [id, startAt] of pending) noVerdict(id, startAt);
if (runOpen) {
    failing++;
    console.log(`FAIL: the self-test run has no closing 'test run:' line (it stalled, or X4 quit or was killed)`);
}
if (notJudged) console.log(`${notJudged} error line${notJudged === 1 ? '' : 's'} from the game or other mods, not judged`);
if (verdicts.length) {
    const count = (v) => verdicts.filter((x) => x.verdict === v).length;
    console.log(`self-tests: ${count('PASS')} passed, ${count('FAIL')} failed, ${count('SKIP')} skipped`);
    const unnamed = verdicts.filter((v) => v.verdict === 'SKIP' && notInOnly.test(v.text));
    for (const v of verdicts) if (!unnamed.includes(v)) console.log(`  ${v.verdict} ${v.id} (line ${v.at}): ${v.text}`);
    if (unnamed.length) console.log(`  ${unnamed.length} not in --only (skipped, not listed)`);
}
const partial = log.lines.some((entry) => partialRun.test(entry.text));
console.log(`${failing} failing${partial ? ', in a partial run (--only): not a verdict; the final commit needs full runs' : ''}`);
process.exit(failing ? 1 : 0);
