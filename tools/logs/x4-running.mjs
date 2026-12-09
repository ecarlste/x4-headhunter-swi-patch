// The process probe: whether X4 is running, asked of Windows from WSL with tasklist.exe. X4_PROBE
// overrides it with a command that exits 0 while X4 is up (the tests' stub game). And the
// environment the log commands share: where the log is, where runs go, how often to poll.
import { execFile } from 'node:child_process';
import path from 'node:path';

const REPO = path.resolve(import.meta.dirname, '../..');
// The X4 profiles folder (the same default as tools/play/play.sh); X4_PROFILE_ROOT overrides it.
// The play setup's profile is 90000401, and a session's log is its debuglog.txt.
const DEFAULT_PROFILE_ROOT = '/mnt/c/Users/ecarl/OneDrive/Documents/Egosoft/X4';
const PLAY_PROFILE_ID = '90000401';

export function isX4Running(env = process.env) {
    return new Promise((resolve) => {
        if (env.X4_PROBE) {
            execFile(env.X4_PROBE, (err) => resolve(!err));
            return;
        }
        execFile('tasklist.exe', ['/FI', 'IMAGENAME eq X4*', '/NH'], (err, out) => resolve(!err && /x4/i.test(out)));
    });
}

export const logPath = (env = process.env) => path.join(env.X4_PROFILE_ROOT || DEFAULT_PROFILE_ROOT, PLAY_PROFILE_ID, 'debuglog.txt');
// The runs go in the repo's git-ignored .scratch/logs/; HH_LOGS_DIR overrides it
export const logsDir = (env = process.env) => env.HH_LOGS_DIR || path.join(REPO, '.scratch', 'logs');
export const sleeper = (ms) => () => new Promise((resolve) => setTimeout(resolve, ms));
export const pollMs = (env, fallback) => (env.HH_LOG_POLL_MS !== undefined ? Number(env.HH_LOG_POLL_MS) : fallback);
