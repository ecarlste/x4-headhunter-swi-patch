// A fixture install for the log reader's tests (x4-modkit/testing): vanilla, Head Hunter, SWI
// and SirNukes, the layers the patch and the check helper load after. Head Hunter has only its
// script names, so its lines in a fixture log are owned by it. Every file is hand-written, never
// Head Hunter's.
// The reader is spawned with isolatedEnv (../isolated-env.mjs): only that install configured.
import { contentXml, fakeInstall, layer } from 'x4-modkit/testing';
import { HH_ID } from '../ids.mjs';

const script = (name) => `<mdscript name="${name}"><cues/></mdscript>`;

export function logInstall() {
    return fakeInstall({
        vanilla: layer({ catalogs: [{ 'libraries/defaults.xml': '<defaults/>' }] }),
        extensions: {
            chillheadhunter: layer({
                content: contentXml({ id: HH_ID }),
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
