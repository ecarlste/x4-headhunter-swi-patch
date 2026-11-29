// Test fakes for the log tools: a temp profile with a debuglog.txt, a repo logs folder, and a
// process probe that plays the game's part, one scripted step per probe call.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export function world() {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hh-logs-'));
    const profiles = path.join(root, 'Egosoft', 'X4');
    const profile = path.join(profiles, '90000401');
    fs.mkdirSync(profile, { recursive: true });
    return { root, profiles, profile, log: path.join(profile, 'debuglog.txt'), dir: path.join(root, 'repo', '.scratch', 'logs') };
}

// Each call runs the next step (which may write the log) and returns whether X4 is up; the last
// step repeats
export function game(steps) {
    let i = 0;
    return async () => steps[Math.min(i++, steps.length - 1)]();
}

export const noWait = async () => {};
export const read = (p) => fs.readFileSync(p, 'utf8');

// Every file under a folder with its bytes and mtime, to prove a tool left the folder alone
export function snapshot(dir) {
    const out = {};
    for (const name of fs.readdirSync(dir, { recursive: true })) {
        const p = path.join(dir, name);
        const st = fs.statSync(p);
        out[name] = st.isFile() ? [fs.readFileSync(p, 'base64'), st.mtimeMs] : 'dir';
    }
    return out;
}
