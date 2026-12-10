// The hunter roster is written twice: in the patch (its $HunterFactions replace) and in the check
// helper (its Roster cue). These tests keep the two from drifting. Both rosters are read through
// x4-modkit core, on a fixture install from x4-modkit/testing. Fixtures are hand-written.
// Run: node --test tools/offline-check/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { resolveConfig } from 'x4-modkit';
import { contentXml, fakeInstall, layer, writeFiles } from 'x4-modkit/testing';
import { compareRosters } from './roster.mjs';

const REPO = path.resolve(import.meta.dirname, '../..');

const HH = 'ws_2992233767';

// Head Hunter's hunted script as the fixtures have it: the hunter roster, set where hunters spawn
const hhHunted = `<mdscript name="HeadHunterHunted"><cues><cue name="SpawnHunters"><actions>
  <set_value name="$HunterFactions" exact="[faction.hh]"/>
</actions></cue></cues></mdscript>`;

// An install with vanilla and Head Hunter (loose, by its folder)
const install = () => fakeInstall({
    vanilla: layer({ catalogs: [{ 'libraries/wares.xml': '<wares/>' }] }),
    extensions: { chillheadhunter: layer({ content: contentXml({ id: HH }), loose: { 'md/headhunterhunted.xml': hhHunted } }) },
});

// Temp folders, removed when the tests end
const temps = [];
process.on('exit', () => temps.forEach((dir) => fs.rmSync(dir, { recursive: true, force: true })));
async function folder(files) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hh-roster-'));
    temps.push(dir);
    await writeFiles(dir, files);
    return dir;
}

const patchContent = `<content id="hh_swi_patch" version="1" enabled="0"><dependency id="${HH}"/></content>`;
const helperContent = '<content id="hh_swi_checks" version="1" enabled="0"><dependency id="hh_swi_patch"/></content>';

const patchRoster = (list) => folder({
    'content.xml': patchContent,
    'extensions/chillheadhunter/md/headhunterhunted.xml': `<diff>
  <replace sel="//cue[@name='SpawnHunters']/actions/set_value[@name='$HunterFactions']/@exact">[${list}]</replace>
</diff>`,
});
const helperRoster = (list) => folder({
    'content.xml': helperContent,
    'md/hh_swi_checks.xml': `<mdscript name="HH_SWI_Checks"><cues>
  <cue name="Roster" namespace="this"><actions>
    <set_value name="$factions" exact="[${list}]"/>
    <set_value name="$hqfaction" exact="$factions.{1}"/>
  </actions></cue>
</cues></mdscript>`,
});

test('the patch and helper rosters agree when they list the same factions, in any order', async () => {
    await using x4 = await install();
    assert.deepEqual(await compareRosters({ install: x4.path, patch: await patchRoster('faction.a, faction.b'), helper: await helperRoster('faction.b, faction.a') }), {
        shared: ['faction.a', 'faction.b'],
        patchOnly: [],
        helperOnly: [],
    });
});

test('the rosters differ: each faction only one side lists is named, by side', async () => {
    await using x4 = await install();
    assert.deepEqual(await compareRosters({ install: x4.path, patch: await patchRoster('faction.a, faction.b, faction.c'), helper: await helperRoster('faction.a, faction.d') }), {
        shared: ['faction.a'],
        patchOnly: ['faction.b', 'faction.c'],
        helperOnly: ['faction.d'],
    });
});

test('a roster that cannot be found throws, naming which', async () => {
    await using x4 = await install();
    // the patch doesn't replace Head Hunter's roster: the game would use Head Hunter's own
    await assert.rejects(compareRosters({ install: x4.path, patch: await folder({ 'content.xml': patchContent }), helper: await helperRoster('faction.a') }), /no \$HunterFactions replace in the patch/);
    await assert.rejects(compareRosters({ install: x4.path, patch: await patchRoster('faction.a'), helper: await folder({ 'content.xml': helperContent }) }), /no Roster cue \$factions in the helper/);
});

// This repo's rosters, on Head Hunter as the install X4_PATH names has it (core's config)
const realInstall = resolveConfig(REPO).keys.X4_PATH?.value;
const hhInstalled = realInstall && fs.existsSync(path.join(realInstall, 'extensions', 'chillheadhunter', 'content.xml'));
const skip = !realInstall ? 'no install configured (X4_PATH)' : !hhInstalled && `Head Hunter not installed in ${realInstall}`;

test("this repo's patch and helper list the same 13 hunter factions", { skip }, async () => {
    const { shared, patchOnly, helperOnly } = await compareRosters({ install: realInstall, patch: path.join(REPO, 'patch/hh_swi_patch'), helper: path.join(REPO, 'checks/hh_swi_checks') });
    assert.deepEqual({ patchOnly, helperOnly }, { patchOnly: [], helperOnly: [] });
    assert.equal(shared.length, 13);
});
