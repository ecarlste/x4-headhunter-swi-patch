#!/usr/bin/env node
// The log reader: applies the checklist's failure rule (docs/verification.md, "Failure rule") to
// a play or check session's debuglog.txt, with x4-modkit core's log check
// (docs/adr/0002-checks-run-on-x4-modkit.md). Core judges the log's error lines against the
// known-harmless list (the log entries in x4-allowlist.json) on core's discovery of the stack
// (x4-modkit's ADR 0005: the check helper, the repo's one test extension, over the patch), with
// Head Hunter, the patch and the helper judged; lines another layer owns (SWI, SirNukes, vanilla)
// are not.
// A line no layer owns, on a real session mostly the game's and other mods' noise, is info
// (core's unowned: "info"): counted, not failed.
// It prints the [hh-swi-check] lines in order, the known-harmless lines with their reason (once
// per entry) and each failing line with its continuation lines. It reads no self-test verdicts: a
// self-test run is judged by x4-mod-runner's run record (spec #60).
// Exits 0 pass, 1 when any FAIL remains, 2 when it couldn't check (the log can't be read, or no
// install is configured). Read-only: it never writes to the profile folder.
// Run: node tools/log-reader/cli.mjs [debuglog.txt]   (npm run log)
// With no path it reads the log X4_LOG names (core's config: the env, or the repo's x4.env).
import fs from 'node:fs';
import path from 'node:path';
import { checkLog, readLog } from 'x4-modkit';
import { HELPER_ID, HH_ID, PATCH_ID } from '../ids.mjs';

const REPO = path.resolve(import.meta.dirname, '../..');

const report = await checkLog({
    cwd: REPO,
    judge: [HH_ID, PATCH_ID, HELPER_ID],
    unowned: 'info',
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

let failing = 0;
let notJudged = 0;
// The known-harmless entries whose reason is printed already: each prints once
const notePrinted = new Set();
for (const entry of log.lines) {
    const at = entry.line;
    const line = raw[at - 1];
    const finding = findings.get(at);
    if (finding?.verdict === 'unallowed') {
        failing++;
        console.log(`FAIL ${at}: ${line}`);
        for (const more of entry.continuation ?? []) console.log(`     ${more}`);
        continue;
    }
    if (finding && finding.verdict !== 'allowed') notJudged++;
    if (entry.text.includes('[hh-swi-check]')) {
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
if (notJudged) console.log(`${notJudged} error line${notJudged === 1 ? '' : 's'} from the game or other mods, not judged`);
console.log(`${failing} failing`);
process.exit(failing ? 1 : 0);
