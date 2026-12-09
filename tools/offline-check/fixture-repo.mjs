// The fixtures npm run check's command tests share (cli, copies and lints): a fixture install from
// x4-modkit/testing, a fixture repo laid out as this one, and the command spawned as a user runs
// it. Every file is hand-written, never Head Hunter's.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { contentXml, fakeInstall, layer } from 'x4-modkit/testing';

const cli = path.join(import.meta.dirname, 'cli.mjs');

export const HH = 'ws_2992233767';
export const SWI = 'SW Interworlds';
export const NUKES = 'ws_2042901274';
export const HUNTED = 'extensions/chillheadhunter/md/headhunterhunted.xml';
export const MODS = 'libraries/equipmentmods.xml';
export const STARTS = 'libraries/gamestarts.xml';

// An install with vanilla, Head Hunter (by its folder, with hunted as its hunted script), SWI and
// SirNukes. Each layer's files are merged over the defaults; Head Hunter's are loose, or in its
// ext_01.cat when catalog is set.
export function install({ hunted, hh = {}, vanilla = {}, swi = {}, catalog = false }) {
    const hhFiles = { 'md/headhunterhunted.xml': hunted, ...hh };
    return fakeInstall({
        vanilla: layer({ catalogs: [{ [MODS]: '<equipmentmods><ship/></equipmentmods>', [STARTS]: '<gamestarts><gamestart id="v"/></gamestarts>', ...vanilla }] }),
        extensions: {
            chillheadhunter: layer({ content: contentXml({ id: HH }), ...(catalog ? { catalogs: [hhFiles] } : { loose: hhFiles }) }),
            starwarsmod_m1: layer({ content: contentXml({ id: SWI }), loose: swi }),
            sn_mod_support_apis: layer({ content: contentXml({ id: NUKES }) }),
        },
    });
}

// A content.xml shipped off, with each [id, optional] dependency
export const content = (id, deps) =>
    `<content id="${id}" version="1" enabled="0">${deps.map(([dep, optional]) => `<dependency id="${dep}"${optional ? ' optional="true"' : ''}/>`).join('')}</content>`;

// Temp folders, removed when the tests end
const temps = [];
process.on('exit', () => temps.forEach((dir) => fs.rmSync(dir, { recursive: true, force: true })));
const tempDir = (prefix) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
    temps.push(dir);
    return dir;
};

// A fixture repo: the patch and the check helper as they ship today (off, requiring what they
// load after), the allowlist file (strict if on unless given), and the given files over them
export function repo(files = {}, allowlist = { strictIf: true, entries: [] }) {
    const root = tempDir('hh-check-repo-');
    const all = {
        'patch/hh_swi_patch/content.xml': content('hh_swi_patch', [[HH], [SWI], [NUKES, true]]),
        'checks/hh_swi_checks/content.xml': content('hh_swi_checks', [['hh_swi_patch'], [HH], [NUKES]]),
        'x4-allowlist.json': JSON.stringify(allowlist),
        ...files,
    };
    for (const [rel, text] of Object.entries(all)) {
        fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
        fs.writeFileSync(path.join(root, rel), text);
    }
    return root;
}

// Runs npm run check's script in cwd with only the given install configured (none if x4 is
// unset): no x4.env is found, and the user's own config is out of reach. { code, out }
export function run(cwd, x4) {
    const empty = tempDir('hh-check-home-');
    const env = { ...process.env, HOME: empty, XDG_CONFIG_HOME: empty };
    for (const key of ['X4_PATH', 'X4_MOD_PATH', 'X4_LOG', 'NODE_TEST_CONTEXT']) delete env[key];
    if (x4) env.X4_PATH = x4.path;
    return new Promise((resolve) => {
        const child = spawn(process.execPath, [cli], { cwd, env });
        let out = '';
        child.stdout.on('data', (d) => (out += d));
        child.stderr.on('data', (d) => (out += d));
        child.on('close', (code) => resolve({ code, out }));
    });
}
