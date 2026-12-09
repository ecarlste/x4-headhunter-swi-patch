// A fixture install for the log reader's tests (x4-modkit/testing): vanilla, Head Hunter, SWI
// and SirNukes, the layers the patch and the check helper load after. Head Hunter has only its
// script names, so its lines in a fixture log are owned by it. Every file is hand-written, never
// Head Hunter's.
// readerEnv(x4, env) is the environment to spawn the reader with: only that install configured,
// the user's own x4-modkit config out of reach.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { contentXml, fakeInstall, layer } from 'x4-modkit/testing';

const script = (name) => `<mdscript name="${name}"><cues/></mdscript>`;

export function logInstall() {
    return fakeInstall({
        vanilla: layer({ catalogs: [{ 'libraries/defaults.xml': '<defaults/>' }] }),
        extensions: {
            chillheadhunter: layer({
                content: contentXml({ id: 'ws_2992233767' }),
                loose: {
                    'md/headhuntermd.xml': script('HeadHunterMD'),
                    'md/headhunterhunted.xml': script('HeadHunterHunted'),
                    'md/headhunterboard.xml': script('HeadHunterBoard'),
                    'aiscripts/headhunter.assassinate.xml': '<aiscript name="headhunter"/>',
                },
            }),
            starwarsmod_m1: layer({ content: contentXml({ id: 'SW Interworlds' }), loose: { 'md/swi_fixture.xml': script('SWI_Fixture') } }),
            sn_mod_support_apis: layer({ content: contentXml({ id: 'ws_2042901274' }) }),
        },
    });
}

// The empty config folders, removed when the tests end
const temps = [];
process.on('exit', () => temps.forEach((dir) => fs.rmSync(dir, { recursive: true, force: true })));

export function readerEnv(x4, env = {}) {
    const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'hh-log-home-'));
    temps.push(empty);
    const out = { ...process.env, HOME: empty, XDG_CONFIG_HOME: empty };
    for (const key of ['X4_PATH', 'X4_MOD_PATH', 'X4_LOG', 'NODE_TEST_CONTEXT']) delete out[key];
    if (x4) out.X4_PATH = x4.path;
    return { ...out, ...env };
}
