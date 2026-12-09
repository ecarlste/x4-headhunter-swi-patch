// Tests for npm run check, spawned as a user runs it, in a fixture repo (the patch, the check
// helper and the self-test extensions at their repo folders, plus x4-allowlist.json) over a
// fixture install from x4-modkit/testing. Every file is hand-written, never Head Hunter's.
// Core's own behaviour is pinned by core's tests; these prove the command wires it: the explicit
// stack, every load order, strict if from the allowlist file and the layer-files check, with one
// failing smoke case per bug core harvested from this repo.
// Run: node --test tools/offline-check/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { contentXml, diff, fakeInstall, layer } from 'x4-modkit/testing';

const cli = path.join(path.dirname(new URL(import.meta.url).pathname), 'cli.mjs');

const HH = 'ws_2992233767';
const SWI = 'SW Interworlds';
const NUKES = 'ws_2042901274';
const HUNTED = 'extensions/chillheadhunter/md/headhunterhunted.xml';
const MODS = 'libraries/equipmentmods.xml';
const STARTS = 'libraries/gamestarts.xml';

// Head Hunter's hunted script as the fixtures have it: one cue with one action
const hhHunted = `<mdscript name="HeadHunterHunted"><cues><cue name="Spawn"><actions><set_value name="$size" exact="1"/></actions></cue></cues></mdscript>`;

// An install with vanilla, Head Hunter (loose, by its folder), SWI and SirNukes. Each layer's
// files are merged over the defaults.
function install({ vanilla = {}, hh = {}, swi = {} } = {}) {
    return fakeInstall({
        vanilla: layer({ catalogs: [{ [MODS]: '<equipmentmods><ship/></equipmentmods>', [STARTS]: '<gamestarts><gamestart id="v"/></gamestarts>', ...vanilla }] }),
        extensions: {
            chillheadhunter: layer({ content: contentXml({ id: HH }), loose: { 'md/headhunterhunted.xml': hhHunted, ...hh } }),
            starwarsmod_m1: layer({ content: contentXml({ id: SWI }), loose: swi }),
            sn_mod_support_apis: layer({ content: contentXml({ id: NUKES }) }),
        },
    });
}

const content = (id, deps) =>
    `<content id="${id}" version="1" enabled="0">${deps.map(([dep, optional]) => `<dependency id="${dep}"${optional ? ' optional="true"' : ''}/>`).join('')}</content>`;

// The repo's extensions as they ship today: off, and requiring what they load after
const extensions = {
    'patch/hh_swi_patch/content.xml': content('hh_swi_patch', [[HH], [SWI], [NUKES, true]]),
    'checks/hh_swi_checks/content.xml': content('hh_swi_checks', [['hh_swi_patch'], [HH], [NUKES]]),
};

// Temp folders, removed when the tests end
const temps = [];
process.on('exit', () => temps.forEach((dir) => fs.rmSync(dir, { recursive: true, force: true })));
const tempDir = (prefix) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
    temps.push(dir);
    return dir;
};

// A fixture repo: the extensions, the allowlist file (strict if on unless given) and files
function repo(files = {}, allowlist = { strictIf: true, entries: [] }) {
    const root = tempDir('hh-check-repo-');
    const all = { ...extensions, 'x4-allowlist.json': JSON.stringify(allowlist), ...files };
    for (const [rel, text] of Object.entries(all)) {
        fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
        fs.writeFileSync(path.join(root, rel), text);
    }
    return root;
}

// Runs npm run check's script in cwd with only the given install configured: no x4.env is found,
// and the user's own config is out of reach
function run(cwd, x4) {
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

test('passes the patch and the check helper when every op applies, printing the patches and layer-files reports', async () => {
    await using x4 = await install();
    const cwd = repo({
        [`patch/hh_swi_patch/${HUNTED}`]: diff({ op: 'replace', sel: "//cue[@name='Spawn']/actions/set_value[@name='$size']/@exact", content: '2' }),
        [`checks/hh_swi_checks/${HUNTED}`]: diff({ op: 'add', sel: "//cue[@name='Spawn']/actions", content: '<debug_text text="\'size\'"/>' }),
    });
    const r = await run(cwd, x4);
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /patches check: PASS/);
    assert.match(r.out, /layer-files check: PASS/);
    assert.match(r.out, /> hh_swi_patch > hh_swi_checks/);
});

test("says it couldn't check, and exits 2, when no install is configured", async () => {
    const r = await run(repo());
    assert.equal(r.code, 2, r.out);
    assert.match(r.out, /NOT CHECKED/);
    assert.match(r.out, /X4_PATH/);
    assert.match(r.out, /couldn't check/);
});

test("says it couldn't check, and exits 2, when X4_PATH names no install", async () => {
    const r = await run(repo(), { path: path.join(os.tmpdir(), 'no-such-x4-install') });
    assert.equal(r.code, 2, r.out);
    assert.match(r.out, /install-missing-catalog/);
    assert.match(r.out, /Head Hunter isn't installed at .*no-such-x4-install/);
});

// Head Hunter's hunted script with two cues that each set $size
const twoSizes = `<mdscript name="HeadHunterHunted"><cues><cue name="Spawn"><actions><set_value name="$size" exact="1"/></actions></cue><cue name="Respawn"><actions><set_value name="$size" exact="1"/></actions></cue></cues></mdscript>`;

test('#3: fails a patch sel that matches two nodes in Head Hunter', async () => {
    await using x4 = await install({ hh: { 'md/headhunterhunted.xml': twoSizes } });
    const r = await run(repo({ [`patch/hh_swi_patch/${HUNTED}`]: diff({ op: 'replace', sel: "//set_value[@name='$size']/@exact", content: '2' }) }), x4);
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /patches check: FAIL/);
    assert.match(r.out, /unallowed .*multi-match.*hh_swi_patch extensions\/chillheadhunter\/md\/headhunterhunted\.xml/);
});

test("#21: fails a patch sel that matches nothing in Head Hunter's loose file, reached by its folder", async () => {
    await using x4 = await install();
    const r = await run(repo({ [`patch/hh_swi_patch/${HUNTED}`]: diff({ op: 'add', sel: "//cue[@name='Gone']/actions", content: '<debug_text text="\'x\'"/>' }) }), x4);
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /unallowed .*no-match.*hh_swi_patch extensions\/chillheadhunter\/md\/headhunterhunted\.xml/);
});

// The radar mod (#5): Head Hunter adds its entry to equipmentmods, SWI replaces the whole root,
// and the two don't depend on each other, so which one loads first decides whether the entry
// survives. The patch re-adds it under a guard (#25).
const radar = '<radarrange ware="hh"/>';
const radarInstall = () =>
    install({
        hh: { [MODS]: diff({ op: 'add', sel: '/equipmentmods/ship', content: radar }) },
        swi: { [MODS]: diff({ op: 'replace', sel: '/equipmentmods', content: '<equipmentmods><ship/></equipmentmods>' }) },
    });
const reAdd = (guard) => ({
    [`patch/hh_swi_patch/${MODS}`]: diff({ op: 'add', sel: '/equipmentmods/ship', if: guard, content: radar }).replace('<add', '<!-- hh-copy: re-creates the entry SWI wipes --><add'),
});

test("#25: passes the radar mod's guarded re-add, which leaves the entry once in every load order", async () => {
    await using x4 = await radarInstall();
    const r = await run(repo(reAdd("not(//radarrange[@ware='hh'])")), x4);
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /info {6}if-false: hh_swi_patch libraries\/equipmentmods\.xml/);
    assert.match(r.out, /copies <radarrange> from Head Hunter \(hh-copy: re-creates the entry SWI wipes\)/);
});

// In the default order (Head Hunter before SWI) the entry is there once: only the other orders
// show the copy SWI didn't wipe getting a second one
test('#5: fails a guarded re-add that leaves the entry twice in a load order other than the default one', async () => {
    await using x4 = await radarInstall();
    const r = await run(repo(reAdd("not(//radarrange[@ware='other'])")), x4);
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /runs: default = vanilla > ws_2992233767 > ws_2042901274 > SW Interworlds > hh_swi_patch/);
    assert.match(r.out, /unallowed if guarded-add: hh_swi_patch libraries\/equipmentmods\.xml/);
});

test("#25: fails a guard that is false in every load order, with strict if from the repo's x4-allowlist.json", async () => {
    await using x4 = await radarInstall();
    const never = reAdd('not(//ship)');
    const strict = await run(repo(never), x4);
    assert.equal(strict.code, 1, strict.out);
    assert.match(strict.out, /unallowed .*never-runs.*hh_swi_patch libraries\/equipmentmods\.xml/);
    const lax = await run(repo(never, { entries: [] }), x4);
    assert.doesNotMatch(lax.out, /never-runs/);
});

test("#32: fails a check helper sel whose target the patch removes, counting the helper's sels on Head Hunter as patched", async () => {
    await using x4 = await install();
    const helper = { [`checks/hh_swi_checks/${HUNTED}`]: diff({ op: 'add', sel: "//cue[@name='Spawn']/actions/set_value[@name='$size']", pos: 'after', content: '<debug_text text="\'x\'"/>' }) };
    const removes = { [`patch/hh_swi_patch/${HUNTED}`]: diff({ op: 'remove', sel: "//cue[@name='Spawn']/actions/set_value[@name='$size']" }) };
    const r = await run(repo({ ...helper, ...removes }), x4);
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /unallowed .*no-match.*hh_swi_checks extensions\/chillheadhunter\/md\/headhunterhunted\.xml/);
    assert.doesNotMatch(r.out, /unallowed .*hh_swi_patch/);
});

test('#14: fails a patch whose dependency names a folder, not a content id', async () => {
    await using x4 = await install();
    const r = await run(repo({ 'patch/hh_swi_patch/content.xml': content('hh_swi_patch', [['chillheadhunter'], [SWI], [NUKES, true]]) }), x4);
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /stack-missing-dependency \{"dependency":"chillheadhunter","requiredBy":"hh_swi_patch"\}/);
    assert.match(r.out, /BAD patch\/hh_swi_patch: content\.xml: no dependency on ws_2992233767/);
});

// SWI's gamestarts.xml starts with a byte-order mark and replaces the root, keeping only its own
// gamestart; a self-test gamestart is added after SWI, stacked on the check helper
const swiStarts = { [STARTS]: `﻿${diff({ op: 'replace', sel: '/gamestarts', content: '<gamestarts><gamestart id="swi"/></gamestarts>' })}` };
const showcase = (sel) => ({
    'checks/hh_swi_selftest_showcase/content.xml': content('hh_swi_selftest_showcase', [[SWI], ['hh_swi_checks']]),
    [`checks/hh_swi_selftest_showcase/${STARTS}`]: diff({ op: 'add', sel, pos: 'after', content: '<gamestart id="hh_swi_selftest_showcase"/>' }),
});

test("#42: checks a self-test extension's gamestarts diff on SWI's (byte-order mark and all), stacked on the check helper", async () => {
    await using x4 = await install({ swi: swiStarts });
    const ok = await run(repo(showcase("/gamestarts/gamestart[@id='swi']")), x4);
    assert.equal(ok.code, 0, ok.out);
    assert.match(ok.out, /> hh_swi_patch > hh_swi_checks > hh_swi_selftest_showcase/);
    const gone = await run(repo(showcase("/gamestarts/gamestart[@id='v']")), x4);
    assert.equal(gone.code, 1, gone.out);
    assert.match(gone.out, /unallowed .*no-match.*hh_swi_selftest_showcase libraries\/gamestarts\.xml/);
});

test("#42: passes a self-test extension that ships no diff (the real-timings switch), still judging its own MD", async () => {
    await using x4 = await install();
    const timings = (cues) => ({
        'checks/hh_swi_selftest_real_timings/content.xml': content('hh_swi_selftest_real_timings', [['hh_swi_checks']]),
        'checks/hh_swi_selftest_real_timings/md/hh_swi_selftest_real_timings.xml': `<mdscript name="HH_SWI_Selftest_Real_Timings"><cues>${cues}</cues></mdscript>`,
    });
    const ok = await run(repo(timings('<cue name="On"/>')), x4);
    assert.equal(ok.code, 0, ok.out);
    assert.match(ok.out, /patches check: nothing to check in hh_swi_selftest_real_timings/);
    const twice = await run(repo(timings('<cue name="On"/><cue name="On"/>')), x4);
    assert.equal(twice.code, 1, twice.out);
    assert.match(twice.out, /unallowed .*duplicate-cue.*hh_swi_selftest_real_timings/);
});

test("fails a check helper MD script that names a cue twice, through core's layer-files check", async () => {
    await using x4 = await install();
    const r = await run(repo({ 'checks/hh_swi_checks/md/hh_swi_checks.xml': '<mdscript name="HH_SWI_Checks"><cues><cue name="A"/><cue name="A"/></cues></mdscript>' }), x4);
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /layer-files check: FAIL/);
    assert.match(r.out, /unallowed .*duplicate-cue.*hh_swi_checks md\/hh_swi_checks\.xml/);
});

test("#57: fails text the patch ships under extensions/<folder>/t/, which the game never reads", async () => {
    await using x4 = await install({ hh: { 't/0001-l044.xml': '<language id="44"><page id="8008574"><t id="112">hh</t></page></language>' } });
    const r = await run(repo({ 'patch/hh_swi_patch/extensions/chillheadhunter/t/0001-l044.xml': diff({ op: 'replace', sel: "//page[@id='8008574']/t[@id='112']/text()", content: 'patched' }) }), x4);
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /unallowed .*unread.*hh_swi_patch extensions\/chillheadhunter\/t\/0001-l044\.xml/);
});

// The content.xml policy (repo-specific, on core's parseContentXml): each extension ships off, and
// the dependencies that fix its load order are required, until x4-modkit#185 says whether X4
// orders a layer after an optional dependency
test('content.xml policy: fails an extension that ships on (enabled="1")', async () => {
    await using x4 = await install();
    const on = content('hh_swi_checks', [['hh_swi_patch'], [HH], [NUKES]]).replace('enabled="0"', 'enabled="1"');
    const r = await run(repo({ 'checks/hh_swi_checks/content.xml': on }), x4);
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /^BAD checks\/hh_swi_checks: content\.xml: it ships on: it must ship off \(enabled="0"\)$/m);
});

test('content.xml policy: fails a load-order dependency marked optional', async () => {
    await using x4 = await install();
    const r = await run(repo({ 'patch/hh_swi_patch/content.xml': content('hh_swi_patch', [[HH], [SWI, true], [NUKES, true]]) }), x4);
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /^BAD patch\/hh_swi_patch: content\.xml: the dependency on SW Interworlds is optional; it must be required$/m);
    assert.doesNotMatch(r.out, /BAD .*ws_2042901274/); // SirNukes doesn't fix the patch's load order
});

test('content.xml policy: passes the extensions as they ship, noting each one off and its required ids', async () => {
    await using x4 = await install();
    const r = await run(repo(), x4);
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /^ok {2}patch\/hh_swi_patch: content\.xml: id hh_swi_patch, off by default, requires ws_2992233767, SW Interworlds$/m);
    assert.match(r.out, /^ok {2}checks\/hh_swi_checks: content\.xml: id hh_swi_checks, off by default, requires hh_swi_patch, ws_2992233767, ws_2042901274$/m);
});

// The hunter roster (#65): Head Hunter's $HunterFactions as the patch replaces it, against the
// check helper's Roster cue
const rosters = (patchList, helperList) => ({
    hh: { 'md/headhunterhunted.xml': `<mdscript name="HeadHunterHunted"><cues><cue name="SpawnHunters"><actions><set_value name="$HunterFactions" exact="[faction.hh]"/></actions></cue></cues></mdscript>` },
    files: {
        [`patch/hh_swi_patch/${HUNTED}`]: diff({ op: 'replace', sel: "//cue[@name='SpawnHunters']/actions/set_value[@name='$HunterFactions']/@exact", content: `[${patchList}]` }),
        'checks/hh_swi_checks/md/hh_swi_checks.xml': `<mdscript name="HH_SWI_Checks"><cues><cue name="Roster"><actions><set_value name="$factions" exact="[${helperList}]"/></actions></cue></cues></mdscript>`,
    },
});

test('fails when the patch and the check helper name different hunter factions, saying which side names each', async () => {
    const same = rosters('faction.a, faction.b', 'faction.b, faction.a');
    await using x4 = await install({ hh: same.hh });
    const ok = await run(repo(same.files), x4);
    assert.equal(ok.code, 0, ok.out);
    assert.match(ok.out, /^ok {2}roster: the patch and the check helper name the same 2 hunter factions$/m);
    const r = await run(repo(rosters('faction.a, faction.b', 'faction.a, faction.c').files), x4);
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /^BAD roster: only the patch names faction\.b$/m);
    assert.match(r.out, /^BAD roster: only the check helper names faction\.c$/m);
});
