#!/usr/bin/env node
// npm run selftest:patch-off: the patch-off run (spec #60, GLOSSARY's "Patch-off run"). It runs the
// universe tier through the selftest wrapper (tools/runner/selftest.mjs) with X4_MOD_PATH on the
// stub patch (PATCH_OFF_DIR: the patch's id and dependencies, no diffs), then judges the run
// record the runner prints with --json: every test in the patch-fix list (PATCH_FIX_IDS, both in
// tools/ids.mjs) must report FAIL. A PASS, a SKIP, a test that started and never reported, or no
// verdict line at all counts against it. The other tests aren't judged: without the patch much of
// Head Hunter is dead on SWI. The runner's own exit code (1, the tests failed) doesn't count.
// Prints one line per listed test (`ok  <id>: FAIL ...` or `FAIL <id>: <why>`) and a total.
// Exits 0 when every listed test was seen to fail, 1 when one wasn't, 2 when the run left no
// run record (it couldn't start). The runner's progress goes to stderr as it comes.
// Run: node tools/runner/patch-off.mjs   (npm run selftest:patch-off)
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { PATCH_FIX_IDS, PATCH_OFF_DIR } from '../ids.mjs';

const REPO = path.resolve(import.meta.dirname, '../..');

const r = spawnSync(process.execPath, [path.join(import.meta.dirname, 'selftest.mjs'), '--tier', 'universe', '--json'], {
    env: { ...process.env, X4_MOD_PATH: path.join(REPO, PATCH_OFF_DIR) },
    stdio: ['inherit', 'pipe', 'inherit'],
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
});
if (r.signal) process.kill(process.pid, r.signal);

let record;
try {
    record = JSON.parse(r.stdout);
} catch {
    console.error(`selftest:patch-off: no run record (the runner exited ${r.status}): the run couldn't start`);
    process.exit(2);
}

// The test findings of the run's game-tests check, by id (Info lines aren't verdicts)
const findings = Map.groupBy(
    (record.checks?.gameTests?.findings ?? []).filter((f) => f.subject?.kind === 'test' && f.why !== 'test-info'),
    (f) => f.subject.id,
);

// Why the id wasn't seen to fail, or undefined when it was
function notSeenFailing(id) {
    const subjects = (findings.get(id) ?? []).map((f) => f.subject);
    const results = subjects.filter((s) => s.result !== undefined);
    const other = results.find((s) => s.result !== 'FAIL');
    if (other) return `${other.result}, not FAIL`;
    if (results.length) return undefined;
    return subjects.length ? `no verdict (${subjects[0].detail})` : 'no verdict';
}

let missed = 0;
for (const id of PATCH_FIX_IDS) {
    const why = notSeenFailing(id);
    if (why) {
        missed += 1;
        console.log(`FAIL ${id}: ${why}`);
    } else {
        console.log(`ok  ${id}: FAIL: ${findings.get(id).find((f) => f.subject.result).subject.detail}`);
    }
}
const run = `run ${record.runId ?? '?'}, commit ${record.repo?.commit ?? '?'}${record.repo?.dirty ? ' (dirty)' : ''}`;
if (missed) {
    console.log(`patch-off run: ${missed} of ${PATCH_FIX_IDS.length} patch-fix tests not seen to fail (${run})`);
    process.exit(1);
}
console.log(`patch-off run: all ${PATCH_FIX_IDS.length} patch-fix tests seen to fail (${run})`);
