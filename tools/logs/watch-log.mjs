// The log watch: prints the lines of the play profile's debuglog.txt that matter to a run (the
// check helper's and self-tests' lines, Head Hunter's and the patch's errors, parse errors, ship
// spawns, loads). With no mode it prints the current log's and returns; with `until` or `follow`
// it prints the lines X4 writes from now on (a relaunched log from its start), until a line
// matches `until` or X4 quits. Used by npm run watch-log (watch-log-cli.mjs).
import fs from 'node:fs';

const WANTED = /hh-swi-check|Error in MD cue md\.(HeadHunter|HH_SWI)|Error in AI script headhunter|Error while parsing|LIB_Create_Ships|Loading saved game/;
// Every unsigned mod file logs one at load, the patch's included
const NOISE = /File I\/O: Failed to verify the file signature/;
export const wanted = (line) => WANTED.test(line) && !NOISE.test(line);

function firstLine(file) {
    try { return fs.readFileSync(file, 'utf8').split(/\r?\n/, 1)[0]; } catch { return ''; }
}

// Reads a log a piece at a time, from a byte offset, holding back a line X4 hasn't finished
function reader(log, fromEnd) {
    let offset = 0;
    let head = firstLine(log);
    let rest = Buffer.alloc(0);
    if (fromEnd) { try { offset = fs.statSync(log).size; } catch { offset = 0; } }
    return () => {
        let size;
        try { size = fs.statSync(log).size; } catch { return []; }
        const now = firstLine(log);
        if (now !== head || size < offset) { head = now; offset = 0; rest = Buffer.alloc(0); }
        if (size === offset) return [];
        const chunk = Buffer.alloc(size - offset);
        const fd = fs.openSync(log, 'r');
        try { fs.readSync(fd, chunk, 0, chunk.length, offset); } finally { fs.closeSync(fd); }
        offset = size;
        const text = Buffer.concat([rest, chunk]);
        const end = text.lastIndexOf(0x0a);
        rest = text.subarray(end + 1);
        if (end < 0) return [];
        return text.subarray(0, end).toString('utf8').split('\n').map((l) => l.replace(/\r$/, ''));
    };
}

//   log        the debuglog.txt to watch (only ever read)
//   isRunning  async () => whether X4 is up (the process probe)
//   sleep      async () => wait between reads
//   print      one filtered line out
//   until      a RegExp: return on the first line that matches it (printed too)
//   follow     watch until X4 quits
// Returns { matched }: whether a line matched `until`.
export async function watchLog({ log, isRunning, sleep, print, until, follow = false }) {
    if (!until && !follow) {
        let text = '';
        try { text = fs.readFileSync(log, 'utf8'); } catch { /* no log yet */ }
        for (const line of text.split(/\r?\n/)) if (wanted(line)) print(line);
        return { matched: false };
    }
    const next = reader(log, true);
    // Prints the lines read; true when one matched `until`
    const show = () => {
        for (const line of next()) {
            const hit = until?.test(line);
            if (hit || wanted(line)) print(line);
            if (hit) return true;
        }
        return false;
    };
    let up = false;
    for (;;) {
        if (await isRunning()) {
            up = true;
            if (show()) return { matched: true };
        } else if (up) {
            // X4 has quit: the last lines it wrote
            return { matched: show() };
        }
        await sleep();
    }
}
