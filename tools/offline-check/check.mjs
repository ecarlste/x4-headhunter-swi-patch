// The repo-specific offline check x4-modkit core doesn't run: the content.xml policy, tested
// through npm run check (cli.test.mjs). The copy check is in copies.mjs. It returns
// { notes, bad }: notes are fine, bad lines fail the check.
import fs from 'node:fs';
import path from 'node:path';
import { parseContentXml } from 'x4-modkit';
import { HELPER_ID, HH_ID, PATCH_ID } from '../ids.mjs';

// The content ids each of this repo's extensions must require, keyed by its folder (= its id).
// The patch loads after Head Hunter and SWI (SirNukes is optional for it); the helper after the
// patch and SWI (its test gamestarts must load after SWI's), and it needs SirNukes for its menu;
// its harness dependency is optional (play loads it without one). A self-test gamestart loads after SWI and needs the
// helper, which runs the self-tests.
export const REQUIRES = {
    [PATCH_ID]: [HH_ID, 'SW Interworlds'],
    [HELPER_ID]: [PATCH_ID, HH_ID, 'SW Interworlds', 'ws_2042901274'],
    hh_swi_selftest_showcase: ['SW Interworlds', HELPER_ID],
    hh_swi_selftest_universe: ['SW Interworlds', HELPER_ID],
    hh_swi_selftest_real_timings: [HELPER_ID],
};

// The content.xml policy, read with core's parseContentXml: the extension ships off (only profile
// 90000401 turns it on), and requires each id in requires. An optional dependency would fix the
// load order as well while it's installed (x4-modkit#185, settled in game, #70), but a required
// one also stops X4 loading the extension when what it patches or runs on is missing, where an
// optional one lets it load broken. Core's layer-files check checks the id is the folder's.
export function checkContent(extDir, requires) {
    const file = path.join(extDir, 'content.xml');
    if (!fs.existsSync(file)) return { notes: [], bad: ['no content.xml'] };
    let content;
    try {
        content = parseContentXml(fs.readFileSync(file));
    } catch {
        return { notes: [], bad: [] }; // core's layer-files check fails it
    }
    const bad = [];
    if (content.enabled) bad.push('content.xml: it ships on: it must ship off (enabled="0")');
    for (const want of requires) {
        const dep = content.dependencies.find((d) => d.id === want);
        if (!dep) bad.push(`content.xml: no dependency on ${want}`);
        else if (dep.optional) bad.push(`content.xml: the dependency on ${want} is optional; it must be required`);
    }
    const notes = bad.length ? [] : [`content.xml: id ${content.id}, off by default, requires ${requires.join(', ')}`];
    return { notes, bad };
}
