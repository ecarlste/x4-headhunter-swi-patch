#!/usr/bin/env node
// npm run selftest: a self-test run (spec #42). Starts X4 through tools/play/play.sh with the
// check helper and one self-test gamestart (--checks --selftest, or --selftest=universe with
// --universe); the game runs every self-test and quits, or play.sh kills it past the run's limit.
// --real-timings passes on to play.sh, which switches on hh_swi_selftest_real_timings: the run
// has the helper's timing overrides off (Head Hunter's own timer, search and lifetime), as the
// full pass needs (#30).
// Once X4 has exited it copies the session's debuglog.txt to .scratch/logs/runN-debuglog.txt with
// npm run copy-log's copier (tools/logs/copy-log.mjs: one last pass, as when X4 quits under it)
// and reads the copy with the log reader (npm run log), whose exit code it ends with; a play.sh
// failure (a killed run) fails it too.
// Run: node tools/selftest/cli.mjs [--universe] [--real-timings]   (npm run selftest [-- --universe])
// PLAY_SH, X4_PROFILE_ROOT and HH_LOGS_DIR override the script, the profiles folder and the logs
// folder (the tests use temp ones).
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { REPO } from '../offline-check/paths.mjs';
import { copyLog } from '../logs/copy-log.mjs';
import { logPath, logsDir } from '../logs/x4-running.mjs';

const args = process.argv.slice(2);
const bad = args.find((a) => a !== '--universe' && a !== '--real-timings');
if (bad) {
    console.error(`selftest: unknown argument ${bad} (usage: npm run selftest [-- [--universe] [--real-timings]])`);
    process.exit(2);
}
const run = args.includes('--universe') ? '--selftest=universe' : '--selftest';
const playSh = process.env.PLAY_SH || path.join(REPO, 'tools/play/play.sh');
const logs = logsDir(process.env);
const log = logPath(process.env);

const real = args.includes('--real-timings') ? ['--real-timings'] : [];
const play = spawnSync('bash', [playSh, '--checks', run, ...real], { stdio: 'inherit' });
if (play.status !== 0) console.error(`selftest: play.sh exited with ${play.status ?? play.signal}`);

// X4 has exited: the copier's probe answers "up" once (one pass that names the run from the log's
// first line) and then "down" (its closing pass)
let probes = 0;
const [copy] = await copyLog({ log, dir: logs, isRunning: async () => probes++ === 0, sleep: async () => {} });
if (!copy) {
    console.error(`selftest: couldn't copy ${log}`);
    process.exit(2);
}
console.error(`selftest: log copied to ${copy}`);
const reader = spawnSync(process.execPath, [path.join(REPO, 'tools/log-reader/cli.mjs'), copy], { stdio: 'inherit' });
process.exit(reader.status || (play.status === 0 ? 0 : 1));
