// Tests for the copy check (no Head Hunter code in the repo unless an hh-copy marker gives the
// reason), through npm run check spawned as a user runs it, in a fixture repo over a fixture
// install from x4-modkit/testing. Head Hunter is read from the install through core's source
// readers, loose files and catalogs alike. Every file is hand-written, never Head Hunter's.
// Run: node --test tools/offline-check/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HUNTED, install as fixtureInstall, repo as fixtureRepo, run } from './fixture-repo.mjs';

// Head Hunter's hunted script as these fixtures have it: a cue the patch writes into, a cue whose
// actions are the code a copy re-states, and a cue with bare structure
const hhHunted = `<mdscript name="HeadHunterHunted"><cues>
  <cue name="Spawn"><actions><set_value name="$size" exact="1"/></actions></cue>
  <cue name="Other">
    <conditions><event_cue_signalled/></conditions>
    <actions>
      <set_value name="$f" exact="[2013,2111,5023]"/>
      <debug_text text="a b"/>
      <do_if value="event.param.typename == 'Drone'">
        <set_value name="$a" exact="2"/>
      </do_if>
    </actions>
  </cue>
</cues></mdscript>`;

// An install whose Head Hunter has the hunted script above, loose or in its ext_01.cat
const install = ({ catalog = false } = {}) => fixtureInstall({ hunted: hhHunted, catalog });

// A fixture repo whose patch ships the given ops in its diff of Head Hunter's hunted script
const repo = (ops) => fixtureRepo({ [`patch/hh_swi_patch/${HUNTED}`]: `<?xml version="1.0" encoding="utf-8"?>\n<diff>\n${ops}\n</diff>\n` });

const why = 'is a copy of one in Head Hunter: write it here, or give the reason in an <!-- hh-copy: reason --> comment directly above the op';

// Other's do_if block, laid out and spaced differently, which doesn't hide the copy
const copiedBlock = `<do_if value="event.param.typename=='Drone'"><set_value name="$a"   exact="2"/></do_if>`;

test("fails an unmarked copy of Head Hunter's code, read from Head Hunter's catalog in the install", async () => {
    await using x4 = await install({ catalog: true });
    const r = await run(repo(`  <!-- an ordinary comment is not a marker -->\n  <add sel="//cue[@name='Spawn']/actions">${copiedBlock}</add>`), x4);
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /patches check: PASS/);
    assert.ok(r.out.includes(`BAD patch/hh_swi_patch: ${HUNTED}: <add sel="//cue[@name='Spawn']/actions">: <do_if> ${why}`), r.out);
});

test('passes a copy marked with an hh-copy comment directly above its op, printing its reason', async () => {
    await using x4 = await install();
    const r = await run(repo(`  <!-- hh-copy: re-states Head Hunter's drone check -->\n  <add sel="//cue[@name='Spawn']/actions">${copiedBlock}</add>`), x4);
    assert.equal(r.code, 0, r.out);
    assert.ok(r.out.includes(`ok  patch/hh_swi_patch: ${HUNTED}: <add sel="//cue[@name='Spawn']/actions">: copies <do_if> from Head Hunter (hh-copy: re-states Head Hunter's drone check)`), r.out);
});

test("doesn't count bare structure or a one-line param inside new code as a copy", async () => {
    await using x4 = await install();
    const ops = [
        // bare structure: holds no value
        `  <add sel="//cue[@name='Spawn']"><conditions><event_cue_signalled/></conditions></add>`,
        // a one-line param Head Hunter also has, inside new code
        `  <add sel="//cue[@name='Spawn']/actions"><do_if value="$new"><set_value name="$a" exact="2"/></do_if></add>`,
    ].join('\n');
    const r = await run(repo(ops), x4);
    assert.equal(r.code, 0, r.out);
    assert.doesNotMatch(r.out, /copy of one in Head Hunter|copies <.*> from Head Hunter/);
});

test('spacing next to punctuation in a value does not hide a copy, but joining two words makes a different value', async () => {
    await using x4 = await install();
    const spaced = await run(repo(`  <add sel="//cue[@name='Spawn']/actions"><set_value name="$f" exact="[2013, 2111, 5023]"/></add>`), x4);
    assert.equal(spaced.code, 1, spaced.out);
    assert.ok(spaced.out.includes(`<set_value> ${why}`), spaced.out);
    const joined = await run(repo(`  <add sel="//cue[@name='Spawn']/actions"><debug_text text="ab"/></add>`), x4);
    assert.equal(joined.code, 0, joined.out);
});
