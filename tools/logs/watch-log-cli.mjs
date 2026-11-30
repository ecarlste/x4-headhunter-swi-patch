// npm run watch-log: prints the lines of profile 90000401's debuglog.txt that matter to a run
// (X4_PROFILE_ROOT, as npm run log). Polls every second.
// Run: node tools/logs/watch-log-cli.mjs [--until <pattern> | --follow]
//   (no flag)          the current log's lines, then exit
//   --until <pattern>  the lines X4 writes from now on; exit 0 on the first line matching the
//                      regular expression, 1 if X4 quits first
//   --follow           the lines X4 writes from now on, until X4 quits
import { watchLog } from './watch-log.mjs';
import { isX4Running, logPath, pollMs, sleeper } from './x4-running.mjs';

const usage = 'usage: npm run watch-log [-- --until <pattern> | --follow]';
const args = process.argv.slice(2);
let until;
let follow = false;
for (let i = 0; i < args.length; i++) {
    if (args[i] === '--follow') follow = true;
    else if (args[i] === '--until' && args[i + 1] !== undefined) until = new RegExp(args[++i]);
    else { console.error(`watch-log: unknown argument ${args[i]} (${usage})`); process.exit(2); }
}

const env = process.env;
const r = await watchLog({
    log: logPath(env),
    isRunning: () => isX4Running(env),
    sleep: sleeper(pollMs(env, 1000)),
    print: (line) => console.log(line),
    until,
    follow,
});
if (until && !r.matched) {
    console.error(`watch-log: X4 quit before a line matched ${until}`);
    process.exit(1);
}
