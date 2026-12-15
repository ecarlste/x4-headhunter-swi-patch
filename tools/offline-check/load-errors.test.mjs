// npm run check fails the four load errors that each cost an in-game run, through core's
// layer-files check (x4-modkit 1.3.0's text-paren, unit-lookup and nonevent-cue rules,
// x4-modkit#191, #71; 1.4.1's at-optional, x4-modkit#232 and #242, #95): spawned as a user runs
// it, in a fixture repo over a fixture install from x4-modkit/testing.
// At least one hand-written failing fixture per rule; every file is hand-written, never Head
// Hunter's.
// Run: node --test tools/offline-check/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { diff } from 'x4-modkit/testing';
import { HUNTED, install as fixtureInstall, repo as fixtureRepo, run } from './fixture-repo.mjs';

// Head Hunter's hunted script as the fixtures have it: one event cue with one action
const hhHunted = `<mdscript name="HeadHunterHunted"><cues><cue name="Spawn"><conditions><event_cue_signalled/></conditions><actions><set_value name="$size" exact="1"/></actions></cue></cues></mdscript>`;

const install = () => fixtureInstall({ hunted: hhHunted });

// The patch's own MD script and text, which the rules read, with the given lines in them
const patchMd = (actions) => `<mdscript name="HH_SWI_Patch"><cues><cue name="Init"><conditions><event_cue_signalled/></conditions><actions>${actions}</actions></cue></cues></mdscript>`;
const patchText = (text) => `<language id="44"><page id="8008575"><t id="1">${text}</t></page></language>`;

// A fixture repo: the patch and the check helper as they ship, a clean patch MD script and text,
// and the given files over them
const repo = (files = {}) =>
    fixtureRepo({
        'patch/hh_swi_patch/md/hh_swi_patch.xml': patchMd('<set_value name="$cr" exact="(($p.$reward)Cr).formatted.default"/>'),
        'patch/hh_swi_patch/t/0001-l044.xml': patchText('Loaded \\(all of it\\)'),
        ...files,
    });

test('passes a patch whose unit-value lookups, text parentheses and cues keep to the load-error rules', async () => {
    await using x4 = await install();
    const r = await run(repo(), x4);
    assert.equal(r.code, 0, r.out);
    assert.doesNotMatch(r.out, /^BAD /m);
});

// X4 refuses "($x)Cr.formatted" at load (showcase run 9's parse error in the helper): it wants
// "(($x)Cr).formatted". Quoted strings don't count.
test('fails a property lookup straight on a unit value, naming the file and line', async () => {
    await using x4 = await install();
    const r = await run(repo({ 'patch/hh_swi_patch/md/hh_swi_patch.xml': patchMd(`\n<set_value name="$ok" exact="'(x)s.y'"/>\n<set_value name="$bad" exact="($p.$reward)Cr.formatted.default"/>`) }), x4);
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /^unallowed unit-lookup: hh_swi_patch md\/hh_swi_patch\.xml:3 \(loose\): exact="\(\$p\.\$reward\)Cr\.formatted\.default": a property lookup on a numeric unit expression needs parentheses$/m);
    assert.doesNotMatch(r.out, /\(x\)s\.y/);
});

// X4's text files read "(...)" as a comment and drop it (showcase run 9: line 112 lost its
// parenthesis); the game's own files write \( and \).
test('fails an unescaped parenthesis in a <t>, naming its file and id', async () => {
    await using x4 = await install();
    const r = await run(repo({ 'patch/hh_swi_patch/t/0001-l044.xml': patchText('Half \\(open)') }), x4);
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /^unallowed text-paren: hh_swi_patch t\/0001-l044\.xml:1 \(loose\): t 1 has an unescaped parenthesis .*: Half \\\(open\)$/m);
});

// X4 refuses a cue whose conditions are all non-event ones unless it is checked by time or
// once: "Found non-event condition 'check_value', event condition required" (showcase runs 9
// and 10). Core reads a cue the patch's diff adds whole; it doesn't see a diff that only adds
// conditions to, or removes checkinterval from, a cue Head Hunter already has.
test('fails a cue the patch adds to Head Hunter with only non-event conditions, and passes one checked by time', async () => {
    await using x4 = await install();
    const cue = (attrs) => diff({ op: 'add', sel: '/mdscript/cues', content: `<cue name="Polled"${attrs}><conditions><check_value value="$hit"/></conditions></cue>` });
    const bad = await run(repo({ [`patch/hh_swi_patch/${HUNTED}`]: cue('') }), x4);
    assert.equal(bad.code, 1, bad.out);
    assert.match(bad.out, /^unallowed nonevent-cue: hh_swi_patch extensions\/chillheadhunter\/md\/headhunterhunted\.xml:3 \(loose\): cue "Polled" has only non-event conditions: give it checkinterval, checktime or onfail \(X4: event condition required\)$/m);
    const ok = await run(repo({ [`patch/hh_swi_patch/${HUNTED}`]: cue(' checkinterval="1s"') }), x4);
    assert.equal(ok.code, 0, ok.out);
});

// X4 refuses an expression term that combines '@' with '?' at load ("'@' cannot be combined with
// '?'"; showcase run 14), so the script never runs: core's at-optional rule (x4-modkit#232, an
// operator ending a term since x4-modkit#242), which replaced the repo's own check (#52, #95).
// '?' alone already tolerates a missing value.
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
const run14Param = "table[$id = $id, $verdict = 'FAIL', $saw = 'operational %s, on the board %s; Speaky ran %s times'.[@$v2.isoperational, @global.$HeadHunterWantedTracker.{$v2}?, @$runs1.$runs]]";
const run14Report = `        <signal_cue_instantly cue="Report" param="${run14Param}"/>`;
const AT_WHY = "'@' cannot be combined with '?': drop the '@', since '?' alone tolerates a missing value";
const atFindings = (out) => out.split('\n').filter((l) => l.startsWith('unallowed at-optional: '));

test("fails showcase run 14's '@' combined with '?' in a self-test script, naming the file and line", async () => {
    await using x4 = await install();
    const r = await run(repo({ [TESTS_MD]: testsMd(run14Report) }), x4);
    assert.equal(r.code, 1, r.out);
    assert.deepEqual(atFindings(r.out), [`unallowed at-optional: hh_swi_checks md/hh_swi_tests.xml:7 (loose): param="${run14Param}": ${AT_WHY}`]);
});

test("passes run 14's fix: '@' alone, '?' alone, '@' and '?' on two terms an operator joins, and '@...?' inside a quoted string", async () => {
    await using x4 = await install();
    const fixed = run14Report.replace('@global.', 'global.');
    const quoted = `        <debug_text text="'mail @x? is text' + $a?"/>`;
    const joined = `        <set_value name="$c" exact="@$a+$b?"/>`;
    const r = await run(repo({ [TESTS_MD]: testsMd(`${fixed}\n${quoted}\n${joined}`) }), x4);
    assert.equal(r.code, 0, r.out);
    assert.deepEqual(atFindings(r.out), []);
    // core's rule is the only one: the repo's own check (#52) is gone, with its "'@' with '?'" line
    assert.doesNotMatch(r.out, /'@' with '\?'/);
});

test("fails '@' with '?' in a diff's added content and replaced value, and in an AI script, but not in an op's XPath sel", async () => {
    await using x4 = await install();
    // Written out whole, not with diff(), so each op sits on a known line. An op's sel holds '@'
    // but no '?': valid XPath can't hold an unquoted '@...?', so no sel can test it further.
    const hunted = `<?xml version="1.0" encoding="utf-8"?>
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
    const r = await run(repo({ [`patch/hh_swi_patch/${HUNTED}`]: hunted, 'patch/hh_swi_patch/aiscripts/hh_swi.order.xml': ai }), x4);
    assert.equal(r.code, 1, r.out);
    assert.deepEqual(atFindings(r.out).sort(), [
        `unallowed at-optional: hh_swi_patch aiscripts/hh_swi.order.xml:3 (loose): exact="@$t?": ${AT_WHY}`,
        `unallowed at-optional: hh_swi_patch ${HUNTED}:3 (loose): exact="@$a.b?": ${AT_WHY}`,
        `unallowed at-optional: hh_swi_patch ${HUNTED}:4 (loose): @exact="@$y?": ${AT_WHY}`,
    ]);
});
