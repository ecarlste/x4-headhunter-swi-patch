// The self-test script's own rules (checks/hh_swi_checks/md/hh_swi_tests.xml): what earlier runs
// paid for, read from the script as it ships. tests-xml.test.mjs covers its entries in tests.xml
// and the harness rules. Run: node --test tools/runner/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const REPO = path.resolve(import.meta.dirname, '../..');

const read = (rel) => fs.readFileSync(path.join(REPO, rel), 'utf8');
const tests = read('checks/hh_swi_checks/md/hh_swi_tests.xml');

// A cue that resets itself while its conditions still hold fires again in the same frame, so
// game time never moves on and X4 freezes (the first showcase run, 2026-11-28). Each one waits.
test('every self-test cue that resets itself waits before its actions', () => {
    const cues = [...tests.matchAll(/<cue name="([^"]+)"[\s\S]*?<\/cue>/g)];
    const resetting = cues.filter(([body]) => /<reset_cue cue="this"\/>/.test(body));
    for (const [body, name] of resetting) {
        assert.match(body, /<\/conditions>\s*<delay /, `${name} resets itself with no <delay> after its conditions`);
    }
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

// npm run check's content.xml policy covers every extension this repo ships
test('the offline check covers every extension folder under checks/ and patch/', async () => {
    const { REQUIRES } = await import('../offline-check/check.mjs');
    for (const top of ['checks', 'patch']) {
        for (const name of fs.readdirSync(path.join(REPO, top))) {
            if (!fs.existsSync(path.join(REPO, top, name, 'content.xml'))) continue;
            assert.ok(REQUIRES[name], `${name} has no REQUIRES entry`);
        }
    }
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
// made, and HG_Clear lifts the floor so destroy_object can clear it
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

// One ship factory (#42 review): every fixture ship comes from Make_Ship
test('every fixture ship is made by the one ship factory, Make_Ship', () => {
    const made = (tests.match(/<create_ship /g) ?? []).length;
    const inFactory = (libBody('Make_Ship').match(/<create_ship /g) ?? []).length;
    assert.ok(inFactory > 0, 'no Make_Ship library');
    assert.equal(made, inFactory, 'a create_ship outside Make_Ship');
    for (const old of ['Make_Target', 'BK_Make_Ship', 'Make_NPC_Ship', 'Make_Player_Fighter', 'HG_Make_Ship', 'Smoke_NPC_Ship']) {
        assert.ok(!tests.includes(`"${old}"`), `${old} is still in the script`);
    }
});

// Real-timings run 1 (#30): 9 Classic Baddies' step 4 victim sat at 1 percent hull for its whole
// 600 s limit. Sure_Kill's finish waited a quarter of the timer interval with no hit heard, 150 s on
// Head Hunter's own timer (15 s on fast timings), and the khaak killer was lost by then. A kill
// has nothing to do with HunterTimer, so its limits are the same on either timing
test("Sure_Kill's finish and end limits are fixed, not scaled with HunterTimer's interval", () => {
    const sk = cueBody('Sure_Kill');
    const own = sk.slice(0, sk.indexOf('<cues>'));
    assert.doesNotMatch(own, /\$timer/);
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
        assert.doesNotMatch(own, /ref="Harness_Report"|ref="HG_Clear"|ref="Clear_Fixtures"|<cancel_cue cue="\$Test"\/>/, `${name} ends its test inside SpawnHunters' signal`);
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

// Universe run 20261214-124729 (#94): r19p-destroyed's B, an S ship with no engines, bailed
// before the pick, so no player-owned wanted ship was left, HunterTimer never ticked and the
// test ran out its limit. B keeps a hull floor and can't be captured until the pick; SD_Ended
// lifts the floor so destroy_object can clear it; and a B lost all the same fails the test at
// once, by name
test("19+ keeps B a player-owned wanted ship until the pick, and names a B lost all the same", () => {
    const sd = cueBody('Stand_Down');
    const own = sd.slice(0, sd.indexOf('<cues>'));
    const ready = own.slice(own.indexOf('<do_else>'));
    assert.match(ready, /<set_object_min_hull object="\$B" exact="100"\/>/);
    assert.match(ready, /<set_object_capturable object="\$B" capturable="false"\/>/);
    assert.match(cueBody('SD_Ended'), /<set_object_min_hull object="\$B" exact="0"\/>[\s\S]*<run_actions ref="Clear_Fixtures">/);
    const lost = cueBody('SD_B_Lost');
    assert.match(lost, /\$phase != 'cleanup'/);
    assert.match(lost, /not @\$B\.isoperational/);
    assert.match(lost, /not @\$B\.isplayerowned/);
    assert.match(lost, /not @global\.\$HHAllPlayerWanted\.indexof\.\{\$B\}/);
    assert.match(lost, /<param name="Result" value="'FAIL'"\/>/);
    assert.match(lost, /B lost before the pick/);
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

// Real run 20261212-095431: a passing NPC killed r6-10-baddie-victims' step 3 victim before P
// did, and the step failed on a kill that can't judge the patch. A third-party kill runs the step
// again with a fresh victim (BK_Step makes or finds one when the victim is dead), bounded per
// step and per test so the limits in tests.xml cover it; only a step out of attempts is not good
test('the board kills retry a step whose victim a third party killed, a bounded number of times', () => {
    const read = cueBody('BK_Read');
    const retry = read.match(/<do_if value="\$byother and \$s\.\$attempts lt (\d) and \$retries lt (\d)">([\s\S]*?)<\/do_if>\s*<do_else>([\s\S]*)<\/do_else>\s*<reset_cue cue="this"\/>/);
    assert.ok(retry, "BK_Read doesn't retry a step on a third-party kill");
    const [, perStep, perTest, again, verdict] = retry;
    assert.equal(perStep, '3');
    assert.equal(perTest, '3');
    assert.match(again, /<set_value name="\$phase" exact="'kill'"\/>/);
    assert.match(again, /<signal_cue_instantly cue="md\.X4Modkit_Harness\.Info" param="'retry: [^"]*\$killedby\.idcode/);
    assert.doesNotMatch(again, /name="\$i"|name="\$ok"|name="\$lastvalue/, 'a retry moves on, judges or keeps a figure');
    assert.match(verdict, /<set_value name="\$good" exact="\$good and not \$byother and not \(\$s\.\$victim\? and \$tracked\)"\/>/);
    assert.match(verdict, /third-party kills/);
    assert.match(cueBody('Baddie_Kills'), /<set_value name="\$retries" exact="0"\/>/);
});

// 29 (#37): Head Hunter's HeadHunter order declared no debugchance param, which vanilla's attacked
// handler reads, so a hunter under fire logged "Property lookup failed: $debugchance". 29 reads the
// param off the leader's HeadHunter order (a lookup guarded by ?, so the test itself logs no error
// without the fix), then has a player-owned fighter hit the leader, so the handler runs and the
// run's log check sees any error it logs; the leader and the fighter are kept alive for it. It
// passes only when the handler answered the hit, so a hit the handler skipped can't pass hollow
test("29 reads debugchance off the leader's HeadHunter order and has a player-owned fighter hit the leader", () => {
    const arm = cueBody('HG_UF_Arm');
    assert.match(arm, /\.defaultorder\.id == 'HeadHunter'/);
    assert.match(arm, /\$leader\.defaultorder\.\$debugchance\?/);
    assert.match(arm, /<run_actions ref="Make_Ship" result="\$fighter">[\s\S]*<param name="Owner" value="faction\.player"\/>[\s\S]*<param name="Handover" value="true"\/>/);
    assert.match(arm, /<set_object_min_hull object="\$leader" exact="100"\/>/);
    assert.match(arm, /<set_object_min_hull object="\$fighter" exact="100"\/>/);
    assert.match(arm, /<create_order object="\$fighter" id="'Attack'"[\s\S]*<param name="primarytarget" value="\$leader"\/>/);
    // Universe run 20261215-161103: SWI's Attack order drops a target its ship may not attack
    // ("attacking friendly primarytarget"), and a player-owned TIE/IN on galempire never fired.
    // The fighter may attack the leader before its order, through the faction's relation if the
    // leader's boost isn't enough (restored by HG_Clear), or the test fails at once, by name
    const allowed = arm.slice(0, arm.indexOf('<create_order object="$fighter"'));
    assert.match(allowed, /not \$fighter\.mayattack\.\{\$leader\}[\s\S]*<set_faction_relation faction="\$fx\.\$faction" otherfaction="faction\.player" value="-1"\/>/);
    assert.match(allowed, /may not attack the leader/);
    assert.match(cueBody('HG_UF_Ended'), /<param name="Restore" value="\$restore"\/>/);
    // The hit is heard on the event the attacked handler itself runs on, from the fighter's own
    // fire. Universe run 20261215-154437: Strike_Until_Hit's scripted strike from 33.6 km set the
    // test's hit, and the handler never answered it. So no scripted strike: the fighter is warped
    // back in range of the leader instead (CODING_STANDARDS.md's fallback, kept to a real hit)
    assert.doesNotMatch(arm, /cue="Strike_Until_Hit"/);
    const hit = cueBody('HG_UF_Hit');
    assert.match(hit, /<event_object_attacked object="\$leader"\/>/);
    assert.match(hit, /event\.param == \$fighter or @event\.param\.container == \$fighter/);
    const watch = cueBody('HG_UF_Watch');
    assert.match(watch, /<warp object="\$fighter" sector="\$leader\.sector">\s*<safepos object="\$leader"/);
    assert.match(watch, /not @\$leader\.isoperational or not @\$fighter\.isoperational/);
    assert.match(watch, /<param name="Result" value="'FAIL'"\/>/);
    const verdict = cueBody('HG_UF_Verdict');
    assert.match(verdict, /\$declared/);
    // the hit came in the HeadHunter order and its handler answered it (Attack or Flee, each made
    // right after a debug line that reads $debugchance), so the run's log check saw the read
    assert.match(verdict, /\$order == 'HeadHunter'/);
    assert.match(verdict, /\['Attack', 'Flee'\]\.indexof\.\{\$after\}/);
    assert.match(verdict, /<run_actions ref="Harness_Report">/);
    assert.match(cueBody('HG_UF_Ended'), /<run_actions ref="HG_Clear">/);
});

// #36: Head Hunter's difficulty-1 shield mod cuts recharge delay, and SWI's M, L and XL shields
// have none (delay 0), so X4 refused it on every M/L hunter ("cannot be applied to any shield
// group"). The patch gives S hunters Head Hunter's delay mod, the rest the recharge-rate mod, and
// a hunter with no shield (imp_probe_droid) none; the self-test expects the same mod per class,
// and the error is no longer known-harmless
test("difficulty 1 gives each hunter a shield mod its class's SWI shields take, and the self-tests expect it", () => {
    const patch = read('patch/hh_swi_patch/extensions/chillheadhunter/md/headhunterhunted.xml');
    const fix = patch.slice(patch.indexOf('Shield mod (#36)'), patch.indexOf('/Shield mod (#36)'));
    assert.ok(fix.length > 0, 'the patch has no #36 section');
    // universe run 20261215-170202: IUR-828, a TIE/IN RG, spawned with mod_shield_capacity_01_mk1
    // (on none of Head Hunter's lists), and a shield group takes one mod, so the delay mod was
    // refused all the same: a hunter that already has a shield mod keeps it and gets none
    assert.match(fix, /<do_if value="\$hunter\.maxshield gt 0 and not \$hunter\.hasshieldmod">\s*<append_to_list name="\$hhswi_mods" exact="if \$hunter\.isclass\.ship_s then ware\.mod_shield_rechargedelay_01_mk1 else ware\.mod_shield_rechargerate_01_mk1"\/>/);
    assert.match(fix, /mods\/@list">\$hhswi_mods<\/replace>/);
    const verdict = cueBody('HG_Spawn_Check');
    assert.match(verdict, /if \$h\.isclass\.ship_s then ware\.mod_shield_rechargedelay_01_mk1 else ware\.mod_shield_rechargerate_01_mk1/);
    // an M or L hunter with no shield, or with its spawn loadout's shield mod, proves nothing: the
    // pass needs one with the rate mod; a shielded hunter passes with any one shield mod
    assert.match(verdict, /<do_if value="\$shielded and not \$h\.isclass\.ship_s and @\$h\.hasshieldmod\.\{\$d1shield\} == true">\s*<set_value name="\$shieldedml" operation="add"\/>/);
    assert.match(verdict, /<set_value name="\$ownshield" exact="not \$needshield or not \$shielded or @\$h\.hasshieldmod == true"\/>/);
    assert.match(verdict, /<set_value name="\$hasshieldedml" exact="not \$needshield or \$shieldedml gt 0"\/>/);
    // universe run 20261215-161103: an M wanted ship drew a TIE/rp (tie_reaper_macro, ship_s in
    // SWI) for its M slot, so no M or L hunter was there to judge; every L hull in the pool is
    // ship_l with a zero-delay shield, so rshield hunts an L ship
    const rshield = read('checks/hh_swi_checks/tests.xml').match(/<test id="rshield"[\s\S]*?<\/test>/)?.[0] ?? '';
    assert.match(rshield, /<param name="size" value="class\.ship_l"\/>/);
    assert.match(rshield, /<param name="shield" value="true"\/>/);
    const allow = JSON.parse(read('x4-allowlist.json'));
    assert.ok(!allow.entries.some((e) => /any shield group/.test(e.log?.match ?? '')), 'the shield-group error is still known-harmless');
});
