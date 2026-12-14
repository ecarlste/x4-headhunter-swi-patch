// The fixtures npm run check's command tests share (cli, copies and load-errors): a fixture
// install from x4-modkit/testing, a fixture repo laid out as this one, and the command spawned as
// a user runs it. Every file is hand-written, never Head Hunter's.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { contentXml, fakeInstall, layer } from 'x4-modkit/testing';
import { HELPER_DIR, HELPER_ID, HH_ID, PATCH_DIR, PATCH_ID } from '../ids.mjs';
import { isolatedEnv } from '../isolated-env.mjs';

const cli = path.join(import.meta.dirname, 'cli.mjs');

export const HH = HH_ID;
export const SWI = 'SW Interworlds';
export const NUKES = 'ws_2042901274';
export const HUNTED = 'extensions/chillheadhunter/md/headhunterhunted.xml';
export const MODS = 'libraries/equipmentmods.xml';
export const STARTS = 'libraries/gamestarts.xml';
const FACTIONS = 'libraries/factions.xml';

// A minimal hunter roster, so that npm run check's roster comparison has one to compare: Head
// Hunter's SpawnHunters cue setting $HunterFactions, the patch's replace of it and the check
// helper's Roster cue. Each is added to a fixture that doesn't name its own.
const ROSTER_CUE = '<cue name="SpawnHunters"><actions><set_value name="$HunterFactions" exact="[faction.hh]"/></actions></cue>';
const ROSTER_REPLACE = `<replace sel="//cue[@name='SpawnHunters']/actions/set_value[@name='$HunterFactions']/@exact">[faction.a]</replace>`;
const HELPER_MD = `${HELPER_DIR}/md/hh_swi_checks.xml`;
const HELPER_ROSTER = '<mdscript name="HH_SWI_Checks"><cues><cue name="Roster"><actions><set_value name="$factions" exact="[faction.a]"/></actions></cue></cues></mdscript>';
const withRosterCue = (hunted) => (hunted.includes('SpawnHunters') ? hunted : hunted.replace(/<\/cues>(?![\s\S]*<\/cues>)/, `${ROSTER_CUE}</cues>`));
const withRosterReplace = (diff) => (diff.includes('$HunterFactions') ? diff : diff.replace(/<\/diff>(?![\s\S]*<\/diff>)/, `${ROSTER_REPLACE}</diff>`));

// The factions vanilla defines in the fixtures, so that the reference check resolves the rosters'
// faction ids
const VANILLA_FACTIONS = `<factions>${['hh', 'a', 'b', 'c'].map((id) => `<faction id="${id}"/>`).join('')}</factions>`;

// An install with vanilla (defining the fixture factions), Head Hunter (by its folder, with hunted as its hunted script, given the
// minimal roster if it has none), SWI and SirNukes. Each layer's files are merged over the
// defaults; Head Hunter's are loose, or in its ext_01.cat when catalog is set.
export function install({ hunted, hh = {}, vanilla = {}, swi = {}, catalog = false }) {
    const hhFiles = { 'md/headhunterhunted.xml': hunted, ...hh };
    hhFiles['md/headhunterhunted.xml'] = withRosterCue(hhFiles['md/headhunterhunted.xml']);
    return fakeInstall({
        vanilla: layer({ catalogs: [{ [MODS]: '<equipmentmods><ship/></equipmentmods>', [STARTS]: '<gamestarts><gamestart id="v"/></gamestarts>', [FACTIONS]: VANILLA_FACTIONS, ...vanilla }] }),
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

// A fixture repo: a git repo (a .git folder, so core's discovery searches it as it does this one)
// with the patch and the check helper as they ship today (off, requiring what they load after,
// each with the minimal roster; the helper with a tests.xml, so discovery takes it for the test
// extension), x4-allowlist.json (strict if on unless given), and the given files over them. A given patch diff of Head Hunter's hunted script gets the roster replace
// unless it has its own; a given helper script is taken as it is.
export function repo(files = {}, allowlist = { strictIf: true, entries: [] }) {
    const root = tempDir('hh-check-repo-');
    fs.mkdirSync(path.join(root, '.git'));
    const hunted = `${PATCH_DIR}/${HUNTED}`;
    const all = {
        [`${PATCH_DIR}/content.xml`]: content(PATCH_ID, [[HH], [SWI], [NUKES, true]]),
        [`${HELPER_DIR}/content.xml`]: content(HELPER_ID, [[PATCH_ID], [HH], [SWI], [NUKES], ['x4modkit_harness', true]]),
        [HELPER_MD]: HELPER_ROSTER,
        [`${HELPER_DIR}/tests.xml`]: '<tests marker="[hh-swi-test]"/>',
        'x4-allowlist.json': JSON.stringify(allowlist),
        ...files,
        [hunted]: withRosterReplace(files[hunted] ?? '<diff></diff>'),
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
    return new Promise((resolve) => {
        const child = spawn(process.execPath, [cli], { cwd, env: isolatedEnv(x4) });
        let out = '';
        child.stdout.on('data', (d) => (out += d));
        child.stderr.on('data', (d) => (out += d));
        child.on('close', (code) => resolve({ code, out }));
    });
}
