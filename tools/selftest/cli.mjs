#!/usr/bin/env node
// npm run selftest: a self-test run (spec #42). Starts X4 through tools/play/play.sh with the
// check helper and one self-test gamestart (--checks --selftest, or --selftest=universe with
// --universe); the game runs every self-test and quits, or play.sh kills it past the run's limit.
// Once X4 has exited it copies the session's debuglog.txt to .scratch/logs/runN-debuglog.txt
// (save-log.mjs) and reads the copy with the log reader (npm run log), whose exit code it ends
// with; a play.sh failure (a killed run) fails it too.
// Run: node tools/selftest/cli.mjs [--universe]   (npm run selftest [-- --universe])
// PLAY_SH, X4_PROFILE_ROOT and HH_LOGS_DIR override the script, the profiles folder and the logs
// folder (the tests use temp ones).
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { DEFAULT_PROFILE_ROOT, playLogPath, REPO } from '../offline-check/paths.mjs';
import { saveLog } from './save-log.mjs';

const args = process.argv.slice(2);
const bad = args.find((a) => a !== '--universe');
if (bad) {
    console.error(`selftest: unknown argument ${bad} (usage: npm run selftest [-- --universe])`);
    process.exit(2);
}
const run = args.includes('--universe') ? '--selftest=universe' : '--selftest';
const playSh = process.env.PLAY_SH || path.join(REPO, 'tools/play/play.sh');
const logs = process.env.HH_LOGS_DIR || path.join(REPO, '.scratch/logs');
const log = playLogPath(process.env.X4_PROFILE_ROOT || DEFAULT_PROFILE_ROOT);

const play = spawnSync('bash', [playSh, '--checks', run], { stdio: 'inherit' });
if (play.status !== 0) console.error(`selftest: play.sh exited with ${play.status ?? play.signal}`);

let copy;
try {
    copy = saveLog(log, logs);
} catch (e) {
    console.error(`selftest: couldn't copy ${log} (${e.code ?? e.message})`);
    process.exit(2);
}
console.error(`selftest: log copied to ${copy}`);
const reader = spawnSync(process.execPath, [path.join(REPO, 'tools/log-reader/cli.mjs'), copy], { stdio: 'inherit' });
process.exit(reader.status || (play.status === 0 ? 0 : 1));
