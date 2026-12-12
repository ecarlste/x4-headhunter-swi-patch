// The two self-test gamestarts name one id in several files (spec #42, "How a run starts"): the
// extension folder and its content.xml id, the gamestart it adds, the gamestart its autostart Lua
// starts, the player.module the self-tests' autostart waits for, and play.sh's switch. A typo in
// any one leaves a run that never starts. Run: node --test tools/selftest/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const REPO = path.resolve(import.meta.dirname, '../..');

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
    assert.match(tests, /'hh_swi_test_showcase' then 'showcase'/);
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
test('every self-test in the test list runs a cue in the script', async () => {
    const { readTestList } = await import('./test-list.mjs');
    const entries = readTestList(tests);
    assert.ok(entries.length > 0, 'no entries read from Tests.$list');
    for (const { id, cue } of entries) {
        assert.ok(cue, `${id}: its entry names no $cue`);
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

// The full pass (#30): npm run selftest's --real-timings reaches the game through one extension,
// hh_swi_selftest_real_timings, whose one cue sets a flag the runner's autostart reads to switch
// the helper's timing overrides off before the run. A typo in the id or the flag leaves a
// "real timings" run on fast timings.
test('the real-timings extension sets the flag the runner reads, and the runner turns fast timings off with it', () => {
    const id = 'hh_swi_selftest_real_timings';
    const dir = `checks/${id}`;
    assert.match(read(`${dir}/content.xml`), new RegExp(`<content id="${id}"[^>]*enabled="0"`));
    assert.match(read(`${dir}/content.xml`), /<dependency id="hh_swi_checks"/);
    assert.match(read(`${dir}/md/${id}.xml`), /<set_value name="global\.\$HHSWISelftestRealTimings" exact="true"\/>/);
    assert.match(play, new RegExp(`ON\\+=\\('${id}'\\)`));
    assert.match(read('tools/install/install.sh'), new RegExp(`'${dir}:${id}'`));
    const ready = /<cue name="Autostart_Ready"[\s\S]*?<\/cue>/.exec(tests)?.[0] ?? '';
    assert.match(ready, /<do_if value="@global\.\$HHSWISelftestRealTimings">\s*<set_value name="md\.HH_SWI_Checks\.Fast\.\$on" exact="false"\/>[\s\S]*?<\/do_if>[\s\S]*<signal_cue_instantly cue="Start_Run"/);
});

// SETA (toggle_timewarp, X4 8.00 common.xsd) speeds up the long waits on Head Hunter's own timer
// in a real-timings run, and only those: each such wait marks itself with Runner.$wait, and a
// verdict clears it. A test ported to the harness (spec #60: its cue in tests.xml) owns no
// SETA: nothing in it marks Runner.$wait, and a tests.xml entry for its cue runs at speed="seta"
test("in a real-timings run, SETA goes on only while a test waits on Head Hunter's timer or search", () => {
    const cue = /<cue name="SETA_Waits"[\s\S]*?<\/cue>/.exec(tests)?.[0] ?? '';
    assert.match(cue, /global\.\$HHSWISelftestRealTimings/);
    assert.match(cue, /Runner\.\$wait and not player\.timewarp\.active and player\.timewarp\.available/);
    assert.equal((cue.match(/<toggle_timewarp\/>/g) ?? []).length, 2);
    const report = /<cue name="Report"[\s\S]*?<\/cue>/.exec(tests)?.[0] ?? '';
    assert.match(report, /<set_value name="Runner\.\$wait" exact="false"\/>/);
    const harness = read('checks/hh_swi_checks/tests.xml');
    const waits = { SD_Empty: 'Stand_Down', FX_Empty: 'Fix_Row', BK_Hunters: 'Baddie_Kills', HG_GU_Spawned: 'HG_Give_Up' };
    for (const [name, test] of Object.entries(waits)) {
        const c = new RegExp(`<cue name="${name}"[\\s\\S]*?</actions>`).exec(tests)?.[0] ?? '';
        const entries = [...harness.matchAll(new RegExp(`<test [^>]*cue="md\\.HH_SWI_Tests\\.${test}"[^>]*>`, 'g'))].map(([e]) => e);
        if (entries.length === 0) {
            assert.match(c, /<set_value name="Runner\.\$wait" exact="true"\/>/, `${name} doesn't mark its wait`);
        } else {
            assert.doesNotMatch(c, /Runner\.\$wait/, `${name} is on the harness but marks Runner.$wait`);
            assert.doesNotMatch(block('cue', test), /Runner\.\$wait/, `${test} is on the harness but touches Runner.$wait`);
            assert.ok(entries.some((e) => / speed="seta"/.test(e)), `${test}: no tests.xml entry runs its wait at speed="seta"`);
        }
    }
});

// npm run check reads every extension this repo ships, the real-timings switch included
test('the offline check covers every extension folder under checks/ and patch/', async () => {
    const { REQUIRES } = await import('../offline-check/check.mjs');
    for (const top of ['checks', 'patch']) {
        for (const name of fs.readdirSync(path.join(REPO, top))) {
            if (!fs.existsSync(path.join(REPO, top, name, 'content.xml'))) continue;
            assert.ok(REQUIRES[name], `${name} has no REQUIRES entry`);
        }
    }
});

test("play.sh's real-timings limit is the one the Self-test runs section names", () => {
    const [, hours] = /(\d+) h with real timings/.exec(read('docs/verification.md')) ?? [];
    assert.ok(hours, 'the Self-test runs section names no real-timings limit');
    assert.match(play, new RegExp(`\\[ -z "\\$REAL" \\] \\|\\| LIMIT=\\$\\{HH_SELFTEST_LIMIT:-${hours * 3600}\\}`));
});

// A cue or library of the self-test script, sub-cues included (balanced, not up to the first
// </cue>)
function block(kind, name) {
    const start = tests.indexOf(`<${kind} name="${name}"`);
    if (start < 0) return '';
    const tag = new RegExp(`<${kind}[\\s>]|</${kind}>`, 'g');
    tag.lastIndex = start;
    let depth = 0;
    for (let m; (m = tag.exec(tests)); ) {
        depth += m[0].startsWith('</') ? -1 : 1;
        if (depth === 0) return tests.slice(start, m.index + m[0].length);
    }
    return tests.slice(start);
}
const cueBody = (name) => block('cue', name);
const libBody = (name) => block('library', name);

// ADR 0001: a test makes a real kill or capture, never a fake one by signalling the Head Hunter
// cue under test. 15a/15b once signalled PayoutEffect themselves (#42 review). Resetting a
// tracker so it listens to the live group (14, as Head Hunter's own refresh does) isn't a fake.
test("no self-test signals Head Hunter's claim, capture or payout cues itself", () => {
    for (const cue of ['PayoutEffect', 'Speaky', 'WantedClaimTracker', 'WantedDestructionTracker', 'SCapturedHandler', 'LCapturedHandler', 'DeathWatcher']) {
        assert.ok(!new RegExp(`<signal_cue(_instantly)? cue="md\\.HeadHunter\\w*\\.${cue}"`).test(tests), `a self-test signals ${cue}`);
    }
});

// 15a/15b's two payouts are two real claims: a player-owned fighter's credited kill of a wanted
// ship whose last victim is the payout faction, as 7 claim makes one
test('15a/15b pay out through two real claims, each a player-owned kill of a wanted ship', () => {
    const pv = cueBody('Payout_Voice');
    assert.equal((pv.match(/<run_actions ref="Make_Wanted_NPC"/g) ?? []).length, 2);
    assert.match(pv, /<param name="VictimFaction" value="\$faction"\/>/);
    assert.equal((pv.match(/<param name="Lethal" value="true"\/>/g) ?? []).length, 2);
});

// Rows 1-5 credit the kill to the test fighter: a destroy_object finish leaves the killer null
// (run 11), so a victim still alive after the lethal strike gets the strike again
test("rows 1-5 finish their kill only with the fighter's lethal strike, never destroy_object", () => {
    const gb = cueBody('General_Bounty');
    assert.ok(gb, 'no General_Bounty cue');
    assert.ok(!/<destroy_object /.test(gb), 'General_Bounty destroys a ship itself');
    assert.ok((gb.match(/<param name="Lethal" value="true"\/>/g) ?? []).length >= 1);
});

// One strike-until-first-hit (#42 review): rows 1-5 and 8a strike until a player-owned hit is
// seen through the same cue, the only place a small strike is made
test("rows 1-5 and 8a strike until the first player-owned hit through Strike_Until_Hit", () => {
    const lib = cueBody('Strike_Until_Hit');
    assert.match(lib, /<event_player_owned_attacked_object\/>/);
    const small = (tests.match(/<param name="Lethal" value="false"\/>/g) ?? []).length;
    assert.equal(small, (lib.match(/<param name="Lethal" value="false"\/>/g) ?? []).length, 'a small strike outside Strike_Until_Hit');
    for (const test of ['General_Bounty', 'Bail_Pays']) {
        assert.match(cueBody(test), /<signal_cue_instantly cue="Strike_Until_Hit"/, `${test} doesn't use Strike_Until_Hit`);
        assert.ok(!/<event_player_owned_attacked_object\/>/.test(cueBody(test)), `${test} listens for the hit itself`);
    }
});

// One weaken-and-attack (#42 review): the board kills (6/10, 9, 14, 26 en, H7) each weaken the
// victim, order the attack and hand it to Sure_Kill through Weaken_And_Attack
test('the board kills weaken their victim and attack it through Weaken_And_Attack, which hands the kill to Sure_Kill', () => {
    const lib = libBody('Weaken_And_Attack');
    for (const re of [/<param name="Killer"\/>/, /<param name="Victim"\/>/, /<run_actions ref="Hold_Still">/, /<set_object_shield object="\$Victim" exact="0"\/>/,
        /<set_object_hull object="\$Victim" exact="1"\/>/, /<param name="checkrelation" value="false"\/>/, /<signal_cue_instantly cue="Sure_Kill"/]) {
        assert.match(lib, re);
    }
    assert.equal((tests.match(/<signal_cue_instantly cue="Sure_Kill"/g) ?? []).length, 1, 'Sure_Kill signalled outside Weaken_And_Attack');
    for (const [name, calls] of [['BK_Step', 1], ['NPC_Claims_Attack', 1], ['HG_HK_Arm', 1], ['HG_HK_Control', 1], ['H7_Attack_Rebel', 1], ['H7_Attack_Black_Sun', 1]]) {
        const body = cueBody(name) || libBody(name);
        const sub = body.indexOf('<cues>');
        const own = sub < 0 ? body : body.slice(0, sub);
        assert.equal((own.match(/<run_actions ref="Weaken_And_Attack"[ >]/g) ?? []).length, calls, `${name} doesn't use Weaken_And_Attack`);
    }
});

// Universe run 6's 26 en sat in its control phase until the timeout: its killer was gone when
// the control was made, and Weaken_And_Attack and Sure_Kill skipped without a word. They log
// why, Weaken_And_Attack returns it ('' when the attack is on), and each caller's text has it
test("Weaken_And_Attack and Sure_Kill say why a board kill didn't start or ended unkilled", () => {
    const lib = libBody('Weaken_And_Attack');
    const skipped = /<do_else>([\s\S]*?)<\/do_else>/.exec(lib)?.[1] ?? '';
    assert.match(skipped, /<signal_cue_instantly cue="md\.X4Modkit_Harness\.Info"/);
    assert.match(skipped, /not operational/);
    assert.match(lib, /<return value="\$why"\/>/);
    const calls = [...tests.matchAll(/<run_actions ref="Weaken_And_Attack"( result="(\$\w+)")?>/g)];
    assert.equal(calls.length, 6);
    for (const [call, , result] of calls) {
        assert.ok(result, `${call} drops Weaken_And_Attack's reason`);
        assert.ok((tests.match(new RegExp(`\\${result}\\b`, 'g')) ?? []).length > 1, `${result} is never reported`);
    }
    const sk = cueBody('Sure_Kill');
    const conditions = /<conditions>([\s\S]*?)<\/conditions>/.exec(sk)[1];
    assert.ok(!/check_value/.test(conditions), 'Sure_Kill drops a signal silently in its conditions');
    assert.match(cueBody('SK_End'), /<signal_cue_instantly cue="md\.X4Modkit_Harness\.Info"/);
});

// 26 en's control kill is a player-owned kill every run (universe run 6: the killer was gone by
// then): the killer has a hull floor, a lost one is replaced the same way before the control is
// made, and HG_End lifts the floor so destroy_object can clear it
test("26 en keeps its killer for the control kill, or makes a fresh player-owned one", () => {
    const arm = cueBody('HG_HK_Arm');
    assert.match(arm, /<set_object_min_hull object="\$killer" exact="100"\/>[\s\S]*<run_actions ref="Weaken_And_Attack"/);
    const control = cueBody('HG_HK_Control');
    const fresh = /<do_if value="not @\$killer\.isoperational">([\s\S]*?)<run_actions ref="Make_Ship" result="\$control">/.exec(control)?.[1] ?? '';
    assert.match(fresh, /<run_actions ref="Make_Ship" result="\$killer">[\s\S]*<param name="Owner" value="faction\.player"\/>[\s\S]*<set_object_min_hull object="\$killer" exact="100"\/>/);
    assert.match(libBody('HG_Clear'), /<set_object_min_hull object="\$s" exact="0"\/>[\s\S]*<run_actions ref="Clear_Fixtures">/);
});

// 19 no HQ can fail without the pick filter (#42 review): with no faction left eligible, "no
// group" came out with or without it, so a second faction keeps an HQ and the pass is that
// faction eligible and Hapes not
test('19 no HQ keeps a second roster faction eligible, so its pass needs Hapes skipped', () => {
    const nohq = cueBody('HG_No_HQ');
    assert.match(nohq, /<create_station name="\$otherhq"[\s\S]*?<set_faction_headquarters faction="\$other" station="\$otherhq"\/>/);
    assert.match(nohq, /\$eligible\.indexof\.\{\$other\} and not \$eligible\.indexof\.\{\$fx\.\$faction\} and \$pick != \$fx\.\$faction/);
    assert.ok(!/\$phase == 'none'/.test(nohq), "an empty pick still passes");
});

// H7's flake (seen-to-fail build 2): its Rebel victim bailed before the kill, so Head Hunter
// recorded an ownerless last victim. A bailed victim is given back to its spawn faction
test("H7 gives a victim that bailed before its kill back to its spawn faction", () => {
    const h7 = cueBody('Spawn_Wanted_Check');
    assert.match(cueBody('H7_Bailed'), /<event_object_abandoned group="\$H7victims"\/>[\s\S]*<set_owner object="event\.object" faction="\$was"\/>/);
    assert.ok(h7.includes('<cue name="H7_Bailed"'));
});

// The header's key names every cue prefix the script uses (#42 review): two-character keys
// (GB_, H7_, ...) and the hunter group tests' HG_xx_
test("the self-test script's header keys every cue prefix it uses", () => {
    const header = tests.slice(0, tests.indexOf('<mdscript'));
    const names = [...tests.matchAll(/<(?:cue|library) name="([A-Za-z0-9_]+)"/g)].map(([, n]) => n);
    const prefixes = new Set(names.map((n) => /^HG_[A-Z]{2}_/.exec(n)?.[0] ?? /^[A-Z][A-Z0-9]_/.exec(n)?.[0]).filter(Boolean));
    assert.ok(prefixes.size > 10);
    for (const p of prefixes) {
        const h = /^H\d_$/.test(p) ? 'H4_-H7_' : p;
        assert.ok(new RegExp(`^\\s+(.*\\s)?${h}\\s`, 'm').test(header), `the header has no key for ${p}`);
    }
});

// The payoff stand-in re-states Head Hunter's conversation event inside its check_any, a
// knowing copy, so it carries an hh-copy marker with the reason (CODING_STANDARDS.md)
test("the helper's payoff stand-in has an hh-copy marker directly above its replace", () => {
    const diff = read('checks/hh_swi_checks/extensions/chillheadhunter/md/headhunterhunted.xml');
    assert.match(diff, /<!-- hh-copy: [^>]*\S -->\s*<replace sel="\/\/cue\[@name='PayoffBounty'\]/);
});

// One ship factory (#42 review): every fixture ship comes from Make_Ship; only Keep_Player_Safe
// makes its own, a pilotless ship of the player's starting macro for the player to fly
test('every fixture ship is made by the one ship factory, Make_Ship', () => {
    const made = (tests.match(/<create_ship /g) ?? []).length;
    const inFactory = (libBody('Make_Ship').match(/<create_ship /g) ?? []).length;
    const inSafe = (libBody('Keep_Player_Safe').match(/<create_ship /g) ?? []).length;
    assert.ok(inFactory > 0, 'no Make_Ship library');
    assert.equal(made, inFactory + inSafe, 'a create_ship outside Make_Ship and Keep_Player_Safe');
    for (const old of ['Make_Target', 'BK_Make_Ship', 'Make_NPC_Ship', 'Make_Player_Fighter', 'HG_Make_Ship', 'Smoke_NPC_Ship']) {
        assert.ok(!tests.includes(`"${old}"`), `${old} is still in the script`);
    }
});

// --only (a partial run): npm run selftest reads the ids from Tests.$list, play.sh writes them in
// one generated MD script in the installed helper's md/, the runner reads that global, and the
// log reader knows the runner's partial-run lines
test('--only: every Tests.$list entry is read with its runs, ids unique and safe for the generated script', async () => {
    const { readTestList } = await import('./test-list.mjs');
    const list = readTestList(tests);
    const entries = /<cue name="Tests"[\s\S]*?<\/cue>/.exec(tests)[0].match(/table\[\$id = /g);
    assert.equal(list.length, entries.length);
    assert.equal(new Set(list.map((t) => t.id)).size, list.length, 'duplicate test ids');
    for (const { id, runs } of list) {
        assert.ok(runs.length > 0 && runs.every((r) => r === 'showcase' || r === 'universe'), `${id}: runs ${runs}`);
        assert.doesNotMatch(id, /['"<>&\\\n\r]/, `${id}: play.sh refuses it`);
    }
});

test('--only: the global play.sh writes is the one the runner reads, in a gamestart run only, from the helper md/ play.sh writes to', () => {
    const reader = read('tools/log-reader/cli.mjs');
    assert.ok(play.includes('<set_value name="global.\\$HHSWISelftestOnly" exact="[$list]"/>'));
    assert.ok(tests.includes('<do_if value="event.param.$quit and @global.$HHSWISelftestOnly.count gt 0">'));
    assert.ok(tests.includes('global.$HHSWISelftestOnly.indexof.{$t.$id}'));
    assert.ok(play.includes('ONLY_MD="$X4_PATH/extensions/hh_swi_checks/md/hh_swi_selftest_only.xml"'));
    assert.ok(fs.statSync(path.join(REPO, 'checks/hh_swi_checks/md')).isDirectory());
    assert.equal(fs.existsSync(path.join(REPO, 'checks/hh_swi_checks/md/hh_swi_selftest_only.xml')), false);
    assert.doesNotMatch(read('checks/hh_swi_checks/md/hh_swi_checks.xml') + tests, /mdscript name="HH_SWI_Selftest_Only"/);
    assert.ok(tests.includes("'test %s: SKIP: not in --only / "));
    assert.ok(reader.includes('const notInOnly = /^not in --only\\b/;'));
    assert.ok(tests.includes("'self-tests: partial run (--only): "));
    assert.ok(reader.includes('self-tests: partial run \\(--only\\)'));
});

// Real-timings run 1 (#30): 9 Classic Baddies' step 4 victim sat at 1 percent hull for its whole
// 600 s limit. Sure_Kill's finish waited a quarter of Runner.$timer with no hit heard, 150 s on
// Head Hunter's own timer (15 s on fast timings), and the khaak killer was lost by then. A kill
// has nothing to do with HunterTimer, so its limits are the same on either timing
test("Sure_Kill's finish and end limits are fixed, not scaled with HunterTimer's interval", () => {
    const sk = cueBody('Sure_Kill');
    const own = sk.slice(0, sk.indexOf('<cues>'));
    assert.doesNotMatch(own, /Runner\.\$timer/);
    assert.match(own, /<set_value name="\$nohit" exact="15s"\/>/);
    assert.match(own, /<set_value name="\$until" exact="player\.age \+ 10min"\/>/);
});

// Real-timings run 1 (#30): 20 give-up's target, an S probe, was destroyed 26 s after the spawn,
// and TargetClaimed's MoveDie (rightly) ended the leader's 20-minute search: no give-up to see.
// The target has a hull floor for the search, and a lost one is named in the verdict
test("20 give-up keeps its target alive through the search, and names a target lost all the same", () => {
    const gu = cueBody('HG_Give_Up');
    const own = gu.slice(0, gu.indexOf('<cues>'));
    assert.match(own, /<set_object_min_hull object="\$target" exact="100"\/>[\s\S]*<set_value name="\$phase" exact="'send'"\/>/);
    const lost = cueBody('HG_GU_Target_Lost');
    assert.match(lost, /<event_object_destroyed object="\$target"\/>/);
    assert.match(lost, /<set_value name="\$targetlost"/);
    assert.match(cueBody('HG_GU_Verdict'), /\$targetlost == ''[\s\S]*\$targetlost/);
});

// Real-timings run 1 (#30): 19+ destroyed waited 12 HunterTimer ticks for the next pick and saw
// none: the pick is the patch's (every tick with no hunters out), the spawn after it Head
// Hunter's 25 percent roll. So 19+ and fix also take the pick from the first tick after the
// group empties (the helper's HunterTimer op stamps Fast.$slot_used on each tick), with or
// without a spawn
test("19+ and fix read the next hunt target from HunterTimer's first tick after the group empties, spawn or not", () => {
    const helper = read('checks/hh_swi_checks/extensions/chillheadhunter/md/headhunterhunted.xml');
    assert.match(helper, /<add sel="\/\/cue\[@name='HunterTimer'\]\/actions" pos="prepend">\s*<set_value name="md\.HH_SWI_Checks\.Fast\.\$slot_used"/);
    for (const [p, empty] of [['SD', 'SD_Empty'], ['FX', 'FX_Empty']]) {
        assert.match(cueBody(empty), /<set_value name="\$tick0" exact="@md\.HH_SWI_Checks\.Fast\.\$slot_used"\/>/);
        const tick = cueBody(`${p}_Tick`);
        assert.match(tick, /\$phase == 'pick' and @md\.HH_SWI_Checks\.Fast\.\$slot_used gt \$tick0/);
        assert.match(tick, /<set_value name="\$next" exact="@md\.HeadHunterHunted\.Init\.\$playertarget"\/>/);
        assert.match(tick, /<set_value name="\$phase" exact="'cleanup'"\/>/);
    }
});

// Partial real-timings run p4 (#30): fix's FX_Early_Pick ended the test inside the
// Hunter_Pick signal, which SpawnHunters sends instantly mid-pick, so Clear_Fixtures took B out
// of Head Hunter's wanted table under SpawnHunters (its difficulty lookup failed, x2) and
// hunters spawned for a ship already gone. A Hunter_Pick listener only notes; the end comes a
// second later, out of SpawnHunters' frame
test('no Hunter_Pick listener ends its test in the frame SpawnHunters signals it', () => {
    const listeners = [...tests.matchAll(/<cue name="(\w+)"[^>]*>\s*<conditions>\s*<event_cue_signalled cue="md\.HH_SWI_Checks\.Hunter_Pick"\/>/g)].map((m) => m[1]);
    assert.ok(listeners.length >= 8, `only ${listeners.length} Hunter_Pick listeners read`);
    for (const name of listeners) {
        const body = cueBody(name);
        const sub = body.indexOf('<cues>');
        const own = sub < 0 ? body : body.slice(0, sub);
        assert.doesNotMatch(own, /cue="Report"|ref="Harness_Report"|ref="HG_End"|ref="HG_Clear"|ref="Clear_Fixtures"|ref="Finish"|<cancel_cue cue="\$Test"\/>/, `${name} ends its test inside SpawnHunters' signal`);
        if (sub >= 0) assert.match(body.slice(sub), /<delay exact="1s"\/>/, `${name}'s end isn't delayed`);
    }
});

// Universe run 7: 21 waited 180 s for contact that never came. Head Hunter spawns hunters at
// the HQ sector's centre (LIB_Create_Ships, position 0,0,0), not at the HQ, and the target sat
// 10 km from the HQ, which can be out of radar range of the centre in a universe where the HQ
// is placed far out. The target now sits still 5 km from the centre, and while it waits for
// contact the test logs the distance and the hunter's radar range and order (Info, on the harness
// since #83: a run out of its limit says how far it was)
test('21 puts its target in radar range of the hunter spawn at the sector centre, and its wait logs how far it was', () => {
    const ct = cueBody('HG_Contact');
    const own = ct.slice(0, ct.indexOf('<cues>'));
    const make = /<run_actions ref="Make_Ship" result="\$target">([\s\S]*?)<\/run_actions>/.exec(own)?.[1] ?? '';
    assert.match(make, /<param name="Sector" value="\$fx\.\$hq\.sector"\/>/);
    assert.doesNotMatch(make, /name="Near"/);
    assert.match(make, /<param name="X" value="5km"\/>/);
    assert.match(make, /<param name="Hold" value="true"\/>/);
    const timeout = cueBody('HG_CT_Watch');
    assert.match(timeout, /\$h\.distanceto\.\{\$target\}/);
    assert.match(timeout, /\$h\.maxradarrange/);
    assert.match(timeout, /\$h\.order\.id/);
});

// p4: A, a fighting M ship, killed its lone hunter during fix's two ticks, so the group was
// empty and HunterTimer rightly picked B: the hunters are kept alive until A's end, and
// Clear_Hunters lifts any floor before it destroys them
test("fix keeps A's hunters alive through the two ticks, and Clear_Hunters lifts the floor first", () => {
    assert.match(cueBody('FX_Pass'), /<do_for_each name="\$h" in="\$hunters">\s*<set_object_min_hull object="\$h" exact="100"\/>/);
    const hunt = cueBody('FX_Hunt');
    const ok = hunt.slice(hunt.indexOf('<do_else>'));
    assert.match(ok, /<set_object_min_hull object="\$h" exact="0"\/>/);
    assert.match(libBody('Clear_Hunters'), /<set_object_min_hull object="\$h" exact="0"\/>\s*<destroy_object object="\$h"\/>/);
});
