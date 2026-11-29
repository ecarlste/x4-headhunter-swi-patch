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

// Each self-test in the test list runs a cue that exists, and has its row in docs/verification.md's
// "Self-test runs" table (a test id in backticks in the Test column), so a verdict line always has
// a row that says what it set up and when it passes.
test('every self-test runs a cue in the script and has a row in the Self-test runs table', () => {
    const list = /<cue name="Tests"[\s\S]*?<set_value name="\$list" exact="\[([\s\S]*?)\]"\/>/.exec(tests)[1];
    const entries = [...list.matchAll(/table\[\$id = '([^']+)'[^\n]*?\$cue = (\w+)/g)];
    assert.ok(entries.length > 0, 'no entries read from Tests.$list');
    const doc = read('docs/verification.md');
    const section = /## Self-test runs([\s\S]*?)\n## /.exec(doc)[1];
    const ids = new Set(section.split('\n').filter((l) => l.startsWith('| `')).flatMap((l) => [...l.split(' | ')[0].matchAll(/`([^`]+)`/g)].map((m) => m[1])));
    for (const [, id, cue] of entries) {
        assert.match(tests, new RegExp(`<cue name="${cue}" instantiate="true"`), `${id}: its cue ${cue} isn't in the script`);
        assert.ok(ids.has(id), `${id} has no row in the Self-test runs table`);
    }
});

// The run limits play.sh kills X4 at are the ones docs/verification.md gives
test("play.sh's default run limits are the ones the Self-test runs section names", () => {
    const doc = read('docs/verification.md');
    const [, showcase, universe] = /its limit \((\d+) min showcase, (\d+) h universe/.exec(doc);
    assert.match(play, new RegExp(`showcase\\) LIMIT=\\$\\{HH_SELFTEST_LIMIT:-${showcase * 60}\\}`));
    assert.match(play, new RegExp(`universe\\) LIMIT=\\$\\{HH_SELFTEST_LIMIT:-${universe * 3600}\\}`));
});
