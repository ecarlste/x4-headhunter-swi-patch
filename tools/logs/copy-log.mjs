// The log copier: while X4 runs, copies the play profile's debuglog.txt to <dir>/runN-debuglog.txt,
// one N per launch. X4 starts a new log at every launch, so a log not copied before the next launch
// is lost. Each pass copies first, then names the copy from the copy's own first line: a relaunch
// that replaces the log mid-pass gives a new run, never an overwrite of the previous one.
// Used by npm run copy-log (copy-log-cli.mjs) and npm run selftest.
import fs from 'node:fs';
import path from 'node:path';

const RUN = /^run(\d+)-debuglog\.txt$/;
const runFile = (dir, n) => path.join(dir, `run${n}-debuglog.txt`);

function firstLine(file) {
    let text;
    try { text = fs.readFileSync(file, 'utf8'); } catch { return ''; }
    return text.split(/\r?\n/, 1)[0];
}

function highestRun(dir) {
    let n = 0;
    for (const name of fs.readdirSync(dir)) {
        const m = RUN.exec(name);
        if (m) n = Math.max(n, Number(m[1]));
    }
    return n;
}

// Copies until X4 exits (it waits for X4 if it isn't up yet), and returns the run files written.
//   log        the debuglog.txt to copy (only ever read)
//   dir        where the runs go; created if missing
//   isRunning  async () => whether X4 is up (the process probe)
//   sleep      async () => wait between passes
//   say        one line of progress
export async function copyLog({ log, dir, isRunning, sleep, say = () => {} }) {
    fs.mkdirSync(dir, { recursive: true });
    const tmp = path.join(dir, '.tmp-debuglog.txt');
    let n = highestRun(dir);
    // The highest run holds this log already when the game was running before this copier started
    let current = n > 0 ? firstLine(runFile(dir, n)) : '';
    let up = false;
    const written = new Set();

    // One pass: copy, then name the copy from its own first line
    const pass = (mayStartRun) => {
        try { fs.copyFileSync(log, tmp); } catch { return; }
        const head = firstLine(tmp);
        if (head && head !== current && mayStartRun) {
            n += 1;
            current = head;
            say(`log ${n}: ${head}`);
        }
        if (head && head === current) {
            fs.renameSync(tmp, runFile(dir, n));
            written.add(runFile(dir, n));
        } else {
            fs.rmSync(tmp, { force: true });
        }
    };

    for (;;) {
        if (await isRunning()) {
            if (!up) { up = true; say('X4 up'); }
            pass(true);
        } else if (up) {
            // X4 has quit: one last pass catches the log's last lines, into the current run only
            pass(false);
            say(`X4 down: run${n}-debuglog.txt kept`);
            return [...written];
        }
        await sleep();
    }
}
