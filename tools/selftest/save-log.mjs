// The post-exit log copy for npm run selftest: copies a finished session's debuglog.txt into the
// logs folder as runN-debuglog.txt. A copy is named from its own first line ("Logfile started,
// time ..."): the copy of the same session is refreshed in place, a new session gets the next N,
// so a relaunch never overwrites an older run's log. Kept in its own module so the copy function
// of npm run copy-log (#44, spec #42 "Logs") can replace it.
import fs from 'node:fs';
import path from 'node:path';

const firstLine = (text) => text.split(/\r?\n/, 1)[0];
const runName = /^run(\d+)-debuglog\.txt$/;

// Copies src into dir (made if missing) and returns the copy's path
export function saveLog(src, dir) {
    const text = fs.readFileSync(src, 'utf8');
    fs.mkdirSync(dir, { recursive: true });
    let name = null;
    let last = 0;
    for (const f of fs.readdirSync(dir)) {
        const m = runName.exec(f);
        if (!m) continue;
        last = Math.max(last, Number(m[1]));
        if (firstLine(fs.readFileSync(path.join(dir, f), 'utf8')) === firstLine(text)) name = f;
    }
    name ??= `run${last + 1}-debuglog.txt`;
    const dest = path.join(dir, name);
    // written whole, then renamed over the old copy: a reader never sees half a log
    const tmp = `${dest}.tmp`;
    fs.writeFileSync(tmp, text);
    fs.renameSync(tmp, dest);
    return dest;
}
