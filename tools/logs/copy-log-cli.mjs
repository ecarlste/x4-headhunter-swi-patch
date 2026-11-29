// npm run copy-log: while X4 runs, copies profile 90000401's debuglog.txt (X4_PROFILE_ROOT, as
// npm run log) to the repo's .scratch/logs/runN-debuglog.txt, one N per launch, and stops when X4
// exits. Start it before a launch, or while a game runs to continue that game's log. Every 3 s.
// Run: node tools/logs/copy-log-cli.mjs
import { copyLog } from './copy-log.mjs';
import { isX4Running, logPath, logsDir, pollMs, sleeper } from './x4-running.mjs';

const env = process.env;
const log = logPath(env);
const dir = logsDir(env);
const time = () => new Date().toTimeString().slice(0, 8);
console.log(`${time()} copying ${log} to ${dir} while X4 runs`);
await copyLog({
    log,
    dir,
    isRunning: () => isX4Running(env),
    sleep: sleeper(pollMs(env, 3000)),
    say: (line) => console.log(`${time()} ${line}`),
});
