// Tests for the three load-error lints in npm run check (until x4-modkit#191 ships them in core),
// spawned as a user runs it, in a fixture repo over a fixture install from x4-modkit/testing.
// One hand-written failing fixture per lint; every file is hand-written, never Head Hunter's.
// Run: node --test tools/offline-check/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { diff } from 'x4-modkit/testing';
import { HUNTED, install as fixtureInstall, repo as fixtureRepo, run } from './fixture-repo.mjs';

// Head Hunter's hunted script as the fixtures have it: one event cue with one action
const hhHunted = `<mdscript name="HeadHunterHunted"><cues><cue name="Spawn"><conditions><event_cue_signalled/></conditions><actions><set_value name="$size" exact="1"/></actions></cue></cues></mdscript>`;

const install = () => fixtureInstall({ hunted: hhHunted });

// The patch's own MD script and text, which the lints read, with the given lines in them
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

test('passes a patch whose unit-value lookups, text parentheses and cues keep to the three lints', async () => {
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
    assert.match(r.out, /^BAD hh_swi_patch: md\/hh_swi_patch\.xml:3: a property lookup on a numeric unit expression needs parentheses: \(\$p\.\$reward\)Cr\.formatted\.default$/m);
    assert.doesNotMatch(r.out, /\(x\)s\.y/);
});

// X4's text files read "(...)" as a comment and drop it (showcase run 9: line 112 lost its
// parenthesis); the game's own files write \( and \).
test('fails an unescaped parenthesis in a <t>, naming its page and id', async () => {
    await using x4 = await install();
    const r = await run(repo({ 'patch/hh_swi_patch/t/0001-l044.xml': patchText('Half \\(open)') }), x4);
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /^BAD hh_swi_patch: t\/0001-l044\.xml:1: t 8008575\/1 has an unescaped parenthesis \(X4 drops "\(\.\.\.\)" as a comment; write \\\( and \\\)\): Half \\\(open\)$/m);
});

// X4 refuses a cue whose conditions are all non-event ones unless it is checked by time or
// once: "Found non-event condition 'check_value', event condition required" (showcase runs 9
// and 10). Read on Head Hunter's script as the patch leaves it.
test('fails a cue the patch adds to Head Hunter with only non-event conditions, and passes one checked by time', async () => {
    await using x4 = await install();
    const cue = (attrs) => diff({ op: 'add', sel: '/mdscript/cues', content: `<cue name="Polled"${attrs}><conditions><check_value value="$hit"/></conditions></cue>` });
    const bad = await run(repo({ [`patch/hh_swi_patch/${HUNTED}`]: cue('') }), x4);
    assert.equal(bad.code, 1, bad.out);
    assert.match(bad.out, /^BAD hh_swi_patch: extensions\/chillheadhunter\/md\/headhunterhunted\.xml:3: cue Polled has only non-event conditions: give it checkinterval, checktime or onfail \(X4: event condition required\)$/m);
    const ok = await run(repo({ [`patch/hh_swi_patch/${HUNTED}`]: cue(' checkinterval="1s"') }), x4);
    assert.equal(ok.code, 0, ok.out);
});
