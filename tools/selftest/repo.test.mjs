// The two self-test gamestarts name one id in several files (spec #42, "How a run starts"): the
// extension folder and its content.xml id, the gamestart it adds, the gamestart its autostart Lua
// starts, the player.module the self-tests' autostart waits for, and play.sh's switch. A typo in
// any one leaves a run that never starts. Run: node --test tools/selftest/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { REPO } from '../offline-check/paths.mjs';

const read = (rel) => fs.readFileSync(path.join(REPO, rel), 'utf8');
const tests = read('checks/hh_swi_checks/md/hh_swi_tests.xml');
const play = read('tools/play/play.sh');

for (const run of ['showcase', 'universe']) {
    const id = `hh_swi_selftest_${run}`;
    test(`the ${run} run's id ${id} is the same in every file that names it`, () => {
        const dir = `checks/${id}`;
        assert.match(read(`${dir}/content.xml`), new RegExp(`<content id="${id}"`));
        assert.match(read(`${dir}/libraries/gamestarts.xml`), new RegExp(`<gamestart id="${id}"[^>]*tags="nosave"`));
        assert.match(read(`${dir}/libraries/gamestarts.xml`), /group="9"/);
        assert.match(read(`${dir}/ui.xml`), /<file name="ui\/hh_swi_selftest_autostart\.lua"\/>/);
        assert.match(read(`${dir}/ui/hh_swi_selftest_autostart.lua`), new RegExp(`local gamestart = "${id}"`));
        assert.match(tests, new RegExp(`player\\.module == '${id}'`));
        assert.match(play, /hh_swi_selftest_\$run/);
        assert.match(play, new RegExp(`--selftest=${run}`));
    });
}

test("the showcase run is on SWI's one-sector showcase galaxy with god and jobs off; the universe run on the full galaxy", () => {
    const showcase = read('checks/hh_swi_selftest_showcase/libraries/gamestarts.xml');
    assert.match(showcase, /<location galaxy="sws_galaxy_macro" sector="sws_clustercoruscant_sector001_macro">/);
    assert.match(showcase, /<jobs enabled="false"\/>/);
    assert.match(showcase, /<god enabled="false"\/>/);
    assert.match(tests, /'sws_galaxy_macro' then 'showcase'/);
    const universe = read('checks/hh_swi_selftest_universe/libraries/gamestarts.xml');
    assert.match(universe, /<location galaxy="swi_galaxy_macro"/);
    assert.doesNotMatch(universe, /enabled="false"/);
});

// A cue that resets itself while its conditions still hold fires again in the same frame, so
// game time never moves on and X4 freezes (the first showcase run, 2026-11-28). Each one waits.
test('every self-test cue that resets itself waits before its actions', () => {
    const cues = [...tests.matchAll(/<cue name="([^"]+)"[\s\S]*?<\/cue>/g)];
    const resetting = cues.filter(([body]) => /<reset_cue cue="this"\/>/.test(body));
    for (const [body, name] of resetting) {
        assert.match(body, /<\/conditions>\s*<delay /, `${name} resets itself with no <delay> after its conditions`);
    }
});

// Each self-test in the test list runs a cue that exists in the script (#48)
test('every self-test in the test list runs a cue in the script', () => {
    const list = /<cue name="Tests"[\s\S]*?<set_value name="\$list" exact="\[([\s\S]*?)\]"\/>/.exec(tests)[1];
    const entries = [...list.matchAll(/table\[\$id = '([^']+)'[^\n]*?\$cue = (\w+)/g)];
    assert.ok(entries.length > 0, 'no entries read from Tests.$list');
    for (const [, id, cue] of entries) {
        assert.match(tests, new RegExp(`<cue name="${cue}" instantiate="true"`), `${id}: its cue ${cue} isn't in the script`);
    }
});

// The run limits play.sh kills X4 at are the ones docs/verification.md gives
test("play.sh's default run limits are the ones the Self-test runs section names", () => {
    const doc = read('docs/verification.md');
    const [, showcase, universe] = /its limit \((\d+) min showcase, (\d+) h universe/.exec(doc);
    assert.match(play, new RegExp(`showcase\\) LIMIT=\\$\\{HH_SELFTEST_LIMIT:-${showcase * 60}\\}`));
    assert.match(play, new RegExp(`universe\\) LIMIT=\\$\\{HH_SELFTEST_LIMIT:-${universe * 3600}\\}`));
});
// Rows 11, 12's self-test (#47) opens the map in MD, then asks the helper's Lua to raise a map UI
// event (Head Hunter's MapTagger fires on one) and to close the map, which MD can't do. A typo in
// the event name or the file list leaves the test waiting for labels that never come.
test("the map self-test's Lua requests reach the helper's Lua, which ui.xml loads", () => {
    const ui = read('checks/hh_swi_checks/ui.xml');
    assert.match(ui, /<addon name="hh_swi_checks"/);
    assert.match(ui, /<environment type="menus">\s*<file name="ui\/hh_swi_checks\.lua"\/>/);
    const lua = read('checks/hh_swi_checks/ui/hh_swi_checks.lua');
    const raised = [...tests.matchAll(/<raise_lua_event name="'([^']+)'" param="'([^']+)'"\/>/g)];
    assert.ok(raised.length >= 2, 'the self-tests raise no Lua events');
    for (const [, name, param] of raised) {
        assert.match(lua, new RegExp(`RegisterEvent\\("${name.replace(/\./g, '\\.')}"`), `no Lua handler for ${name}`);
        assert.match(lua, new RegExp(`param == "${param}"`), `the Lua handler for ${name} ignores '${param}'`);
    }
    for (const param of ['event', 'close']) assert.ok(raised.some(([, , p]) => p === param), `no '${param}' request`);
});

// Each self-test in Tests.$list has its line in docs/verification.md's "Self-test runs" table, so
// a verdict line always has a "Sets up / Passes when" to be read against (#45).
test("every self-test in the test list has a line in the verification doc's self-test table", () => {
    const doc = read('docs/verification.md');
    const section = doc.slice(doc.indexOf('## Self-test runs'), doc.indexOf('## Row format'));
    const ids = [...tests.matchAll(/table\[\$id = '([^']+)'/g)].map(([, id]) => id);
    assert.ok(ids.length > 0);
    for (const id of ids) {
        assert.ok(section.includes(`\`${id}\``), `test ${id} has no line in "Self-test runs"`);
    }
});

// Showcase run 9 lost the player's ship mid-run and the player suffocated in a space suit. The
// runner keeps the player safe at the run's start, before every test and on an ejection.
test('the runner keeps the player safe at the start, before each test and on an ejection', () => {
    const cue = (name) => new RegExp(`<cue name="${name}"[\\s\\S]*?</cue>`).exec(tests)?.[0] ?? '';
    for (const name of ['Start_Run', 'Next_Test']) {
        assert.match(cue(name), /<run_actions ref="Keep_Player_Safe"\/>/, `${name} doesn't run Keep_Player_Safe`);
    }
    assert.match(cue('Player_Ejected'), /<event_player_ejected\/>[\s\S]*<run_actions ref="Keep_Player_Safe"\/>/);
    const lib = /<library name="Keep_Player_Safe"[\s\S]*?<\/library>/.exec(tests)?.[0] ?? '';
    for (const action of ['pause_spacesuit_oxygen', 'set_object_min_hull', 'teleport_player']) {
        assert.match(lib, new RegExp(`<${action} `), `Keep_Player_Safe has no <${action}>`);
    }
});
