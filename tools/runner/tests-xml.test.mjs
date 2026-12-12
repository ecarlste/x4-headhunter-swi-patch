// The check helper's tests.xml (spec #60), the list x4-mod-runner runs: read by the runner's own
// reader, it declares the three tiers on the helper's two test gamestarts, and every test names an
// instantiated cue of the self-test script, a limit for each timing its tiers run at, an id in
// the r<row>[-<variant>] scheme (or hq-spike), and its row line in docs/verification.md. A
// typo in any of them costs a game run. Run: node --test tools/runner/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { HELPER_DIR } from '../ids.mjs';

const REPO = path.resolve(import.meta.dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(REPO, rel), 'utf8');
const TESTS_XML = path.join(REPO, HELPER_DIR, 'tests.xml');

// The runner's own tests.xml reader. x4-mod-runner exports no module, so it is loaded from its
// file: the same check `x4-mod-runner preflight` makes, without the game lock or an install
async function plan() {
    const file = path.join(REPO, 'node_modules/x4-mod-runner/dist/tests-xml.js');
    const { readTestsXml } = await import(pathToFileURL(file).href);
    const read = readTestsXml(TESTS_XML);
    assert.deepEqual(read.problems ?? [], [], 'the runner refuses tests.xml');
    return read.plan;
}

test("the runner's reader accepts tests.xml, with the showcase, universe and real tiers", async () => {
    const { tiers, marker } = await plan();
    assert.equal(marker, '[hh-swi-test]');
    assert.deepEqual(tiers, [
        { name: 'showcase', gamestart: 'hh_swi_test_showcase', timing: 'default' },
        { name: 'universe', gamestart: 'hh_swi_test_universe', timing: 'default' },
        { name: 'real', gamestart: 'hh_swi_test_universe', timing: 'real', hold: 'long' },
    ]);
});

test("the tiers' gamestarts are the helper's own", async () => {
    const gamestarts = read(`${HELPER_DIR}/libraries/gamestarts.xml`);
    for (const { gamestart } of (await plan()).tiers) assert.match(gamestarts, new RegExp(`<gamestart id="${gamestart}"`));
});

test('every test names an instantiated cue of the self-test script', async () => {
    const script = read(`${HELPER_DIR}/md/hh_swi_tests.xml`);
    for (const t of (await plan()).tests) {
        const [, cue] = /^md\.HH_SWI_Tests\.(\w+)$/.exec(t.cue) ?? [];
        assert.ok(cue, `${t.id}: cue ${t.cue} is not md.HH_SWI_Tests.<cue>`);
        assert.match(script, new RegExp(`<cue name="${cue}" instantiate="true"`), `${t.id}: no instantiated cue ${cue}`);
    }
});

test('every test has a limit for each timing its tiers run at, and only those', async () => {
    const { tiers, tests } = await plan();
    for (const t of tests) {
        const timings = [...new Set(tiers.filter((tier) => t.tiers.includes(tier.name)).map((tier) => tier.timing))].sort();
        assert.deepEqual([...t.limits.keys()].sort(), timings, `${t.id}: limits`);
    }
});

test('every test id is hq-spike or r<row>[-<variant>], and its row line in docs/verification.md names it', async () => {
    const doc = read('docs/verification.md');
    for (const { id } of (await plan()).tests) {
        assert.match(id, /^(hq-spike|r[0-9A-Za-z]+(-[0-9a-z]+)*)$/, `${id}: not in the id scheme`);
        assert.ok(doc.includes(`\`${id}\``), `${id}: not named in docs/verification.md`);
    }
});

// x4-modkit names a script from its first 4096 bytes (its log stack), and a script it can't name
// owns no log line, so its errors go unjudged in the run record's log check (#87: the self-test
// script's header grew past it, and an MD error in a test no longer failed the log)
test('every MD and AI script the patch and the helper ship names itself in its first 4 KB', () => {
    const files = (dir) => fs.readdirSync(dir, { recursive: true, withFileTypes: true })
        .filter((e) => e.isFile() && /\.xml$/.test(e.name) && /(^|\/)(md|aiscripts)$/.test(e.parentPath))
        .map((e) => path.join(e.parentPath, e.name));
    const scripts = [...files(path.join(REPO, 'patch')), ...files(path.join(REPO, 'checks'))];
    assert.ok(scripts.length >= 3);
    for (const file of scripts) {
        const head = fs.readFileSync(file).subarray(0, 4096).toString('utf8');
        const rel = path.relative(REPO, file);
        if (!/<diff[\s>]/.test(head)) assert.match(head, /<(mdscript|aiscript)\s[^>]*name="/, `${rel}: no script name in its first 4096 bytes`);
    }
});

// The tiers' gamestarts (spec #42's, folded into the helper in #60): the showcase tier on SWI's
// one-sector showcase galaxy with god and jobs off, the universe and real tiers on the full
// galaxy; both nosave in SWI's utility group, with SETA for the harness to toggle
test("the showcase gamestart is SWI's one-sector showcase galaxy with god and jobs off; the universe one the full galaxy", () => {
    const xml = read(`${HELPER_DIR}/libraries/gamestarts.xml`);
    const gamestart = (id) => new RegExp(`<gamestart id="${id}"[\\s\\S]*?</gamestart>`).exec(xml)?.[0] ?? '';
    const showcase = gamestart('hh_swi_test_showcase');
    assert.match(showcase, /<location galaxy="sws_galaxy_macro" sector="sws_clustercoruscant_sector001_macro">/);
    assert.match(showcase, /<jobs enabled="false"\/>/);
    assert.match(showcase, /<god enabled="false"\/>/);
    const universe = gamestart('hh_swi_test_universe');
    assert.match(universe, /<location galaxy="swi_galaxy_macro"/);
    assert.doesNotMatch(universe, /enabled="false"/);
    for (const g of [showcase, universe]) {
        assert.match(g, /group="9" tags="nosave"/);
        assert.match(g, /<ware ware="inv_timewarp" amount="1"\/>/);
    }
    assert.match(read(`${HELPER_DIR}/content.xml`), /<dependency id="SW Interworlds"/);
});

// The helper's side of a harness run (md/hh_swi_tests.xml, Harness_Run): it starts on the tiers'
// gamestarts only (never in play, where the harness isn't there), signals Ready, and turns the
// fast timings off on the real timing. A gamestart id it doesn't know leaves a run that never
// gets Ready ("run info: not ready after"), with every test unstarted
test("the helper's harness run starts on every tier's gamestart, signals Ready and turns fast timings off on real timing", async () => {
    const script = read(`${HELPER_DIR}/md/hh_swi_tests.xml`);
    const run = /<cue name="Harness_Run"[\s\S]*?\n {4}<\/cue>/.exec(script)?.[0] ?? '';
    for (const { gamestart } of (await plan()).tiers) assert.match(run, new RegExp(`player\\.module == '${gamestart}'`));
    assert.match(run, /<signal_cue_instantly cue="md\.X4Modkit_Harness\.Ready"\/>/);
    assert.match(run, /<set_value name="md\.HH_SWI_Checks\.Fast\.\$on" exact="\$timing != 'real'"\/>/);
    // Outside Harness_Run, no cue that runs by itself names the harness: only instantiated cues
    // (tests, and fixtures they signal) and libraries they call (Run_Kind guards it with @)
    const outside = script.replace(run, '');
    const cues = [...outside.matchAll(/<cue name="(\w+)"([^>]*)>[\s\S]*?\n {4}<\/cue>/g)];
    const plain = cues.filter(([body, , attrs]) => /md\.X4Modkit_Harness\./.test(body) && !/instantiate="true"/.test(attrs));
    assert.deepEqual(plain.map(([, name]) => name), []);
});

// A test on the harness reports through Harness_Report, waits and times out through the harness
// only, and clears up on Test_Ended (docs/agents/selftest-implementer.md, "The harness rules for
// a test"): none of the old runner's Report, Finish, HG_End or Runner state, no timeout cue of
// its own, no SETA toggle and no quit. One left over reports twice or to a runner that isn't
// there, so the test runs out its limit (#82, #83)
test('every test tests.xml names reports through Harness_Report, clears up on Test_Ended, and owns no old reporting, timeout or SETA', async () => {
    const script = read(`${HELPER_DIR}/md/hh_swi_tests.xml`);
    for (const t of (await plan()).tests) {
        const name = t.cue.replace(/^md\.HH_SWI_Tests\./, '');
        const body = new RegExp(`<cue name="${name}" instantiate="true"[\\s\\S]*?\\n {4}</cue>`).exec(script)?.[0] ?? '';
        assert.ok(body, `${t.id}: ${name} not found`);
        assert.match(body, /ref="Harness_Report"/, `${t.id}: ${name} never calls Harness_Report`);
        // A test with sub-cues outlives its root cue's actions, so it clears up on Test_Ended
        if (/<cues>/.test(body)) assert.match(body, /<event_cue_signalled cue="md\.X4Modkit_Harness\.Test_Ended"\/>/, `${t.id}: ${name} has no Test_Ended listener`);
        for (const [bad, what] of [
            [/cue="(Report|Finish)"/, "the old runner's Report or Finish"], [/ref="(HG_End|Finish)"/, 'HG_End or Finish'],
            [/Runner\.\$/, "the old runner's state"], [/<cue name="\w+_Timeout"/, 'a timeout cue'],
            [/toggle_timewarp|set_timewarp/, 'a SETA toggle'], [/quit_to_desktop/, 'a quit'],
        ]) assert.doesNotMatch(body, bad, `${t.id}: ${name} still has ${what}`);
    }
});
