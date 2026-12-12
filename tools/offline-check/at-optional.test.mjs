// npm run check fails an MD or AI script expression that combines '@' with '?' (#52), which X4
// refuses at load ("'@' cannot be combined with '?'"; showcase run 14). A repo check, beside the
// copy check, until x4-modkit core has the rule. Spawned as a user runs it, in a fixture repo over
// a fixture install from x4-modkit/testing; every file is hand-written, never Head Hunter's.
// Run: node --test tools/offline-check/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HUNTED, install as fixtureInstall, repo as fixtureRepo, run } from './fixture-repo.mjs';

const hhHunted = `<mdscript name="HeadHunterHunted"><cues><cue name="Spawn"><conditions><event_cue_signalled/></conditions><actions><set_value name="$size" exact="1"/></actions></cue></cues></mdscript>`;
const install = () => fixtureInstall({ hunted: hhHunted });

const TESTS_MD = 'checks/hh_swi_checks/md/hh_swi_tests.xml';
const testsMd = (actions) => `<?xml version="1.0" encoding="utf-8"?>
<mdscript name="HH_SWI_Tests">
  <cues>
    <cue name="Timeout">
      <conditions><event_cue_signalled/></conditions>
      <actions>
${actions}
      </actions>
    </cue>
  </cues>
</mdscript>
`;

// 15a/15b's timeout verdict as showcase run 14 had it (commit 6b1273a's fix removed the '@')
const run14 = `        <signal_cue_instantly cue="Report" param="table[$id = $id, $verdict = 'FAIL', $saw = 'operational %s, on the board %s; Speaky ran %s times'.[@$v2.isoperational, @global.$HeadHunterWantedTracker.{$v2}?, @$runs1.$runs]]"/>`;
const run14Fixed = run14.replace('@global.', 'global.');

const why = "combines '@' with '?': X4 refuses it at load; '?' alone already tolerates a missing value";

test("fails showcase run 14's '@' combined with '?' in a self-test script, naming the file, line and term", async () => {
    await using x4 = await install();
    const r = await run(fixtureRepo({ [TESTS_MD]: testsMd(run14) }), x4);
    assert.equal(r.code, 1, r.out);
    assert.ok(r.out.includes(`BAD checks/hh_swi_checks: md/hh_swi_tests.xml:7: <signal_cue_instantly param>: @global.$HeadHunterWantedTracker.{$v2}? ${why}`), r.out);
});

test("passes run 14's fix: '@' alone, '?' alone, '@' and '?' on two terms an operator joins, and '@...?' inside a quoted string", async () => {
    await using x4 = await install();
    const quoted = `        <debug_text text="'mail @x? is text' + $a?"/>`;
    const joined = `        <set_value name="$c" exact="@$a+$b?"/>`;
    const r = await run(fixtureRepo({ [TESTS_MD]: testsMd(`${run14Fixed}\n${quoted}\n${joined}`) }), x4);
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /^ok {2}checks\/hh_swi_checks: '@' with '\?': none in 2 MD and AI script files$/m);
});

test("fails '@' with '?' in a diff's added content and replaced value (on the term's own line), and in an AI script, but not in an op's XPath sel", async () => {
    await using x4 = await install();
    const diff = `<?xml version="1.0" encoding="utf-8"?>
<diff>
  <add sel="//cue[@name='Spawn']/actions"><set_value name="$x" exact="@$a.b?"/></add>
  <replace sel="//cue[@name='Spawn']/actions/set_value[@name='$size']/@exact">
    @$y?
  </replace>
</diff>
`;
    const ai = `<?xml version="1.0" encoding="utf-8"?>
<aiscript name="hh_swi.order"><attention min="unknown"><actions>
  <wait exact="@$t?"/>
</actions></attention></aiscript>
`;
    const r = await run(fixtureRepo({ [`patch/hh_swi_patch/${HUNTED}`]: diff, 'patch/hh_swi_patch/aiscripts/hh_swi.order.xml': ai }), x4);
    assert.equal(r.code, 1, r.out);
    const bad = r.out.split('\n').filter((l) => l.startsWith('BAD patch/hh_swi_patch: '));
    assert.deepEqual(bad.map((l) => l.replace(` ${why}`, '')), [
        'BAD patch/hh_swi_patch: aiscripts/hh_swi.order.xml:3: <wait exact>: @$t?',
        `BAD patch/hh_swi_patch: ${HUNTED}:3: <set_value exact>: @$a.b?`,
        `BAD patch/hh_swi_patch: ${HUNTED}:5: <replace> text: @$y?`,
    ]);
});
