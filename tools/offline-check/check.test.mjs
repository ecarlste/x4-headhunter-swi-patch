// Tests for the repo-specific offline checks (core runs the rest), on hand-written fixtures in temp
// dirs (never Head Hunter's files).
// Run: node --test tools/offline-check/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { checkContent, checkCopies, checkCueConditions, checkTextParens, checkUnitLookups } from './check.mjs';
import { tree } from './temp-tree.mjs';

// A stand-in for an installed target extension: hand-written, shaped like an MD script
const targetScript = `<?xml version="1.0" encoding="utf-8"?>
<mdscript name="Fake" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <cues>
    <cue name="Init">
      <actions>
        <set_value name="$a" exact="1"/>
      </actions>
    </cue>
    <cue name="Other">
      <actions>
        <set_value name="$a" exact="2"/>
        <do_if value="event.param.typename == 'Drone'"/>
      </actions>
    </cue>
  </cues>
</mdscript>
`;


test('content.xml: it ships off, and it requires each given id (not optionally)', () => {
    const parent = fs.mkdtempSync(path.join(os.tmpdir(), 'hh-offline-content-'));
    const write = (folder, xml) => {
        fs.mkdirSync(path.join(parent, folder));
        fs.writeFileSync(path.join(parent, folder, 'content.xml'), xml);
        return path.join(parent, folder);
    };
    const good = write('helper', `<content id="helper" name="x" enabled="0">
  <dependency version="800"/>
  <dependency id="the_patch" name="p"/>
</content>`);
    assert.deepEqual(checkContent(good, ['the_patch']), { notes: ['content.xml: id helper, off by default, requires the_patch'], bad: [] });

    const wrong = write('other', `<content id="helper" enabled="1">
  <dependency id="the_patch" optional="true"/>
</content>`);
    assert.deepEqual(checkContent(wrong, ['the_patch', 'sirnukes']).bad, [
        'content.xml: enabled="1": it must ship off (enabled="0")',
        'content.xml: the dependency on the_patch is optional; it must be required',
        'content.xml: no dependency on sirnukes',
    ]);

    const none = fs.mkdtempSync(path.join(os.tmpdir(), 'hh-offline-nocontent-'));
    assert.deepEqual(checkContent(none, []).bad, ['no content.xml']);
});


test("an element a diff adds or replaces must not equal one in Head Hunter (tag, attributes and children), unless an hh-copy comment above its op gives the reason", () => {
    const target = tree({
        'md/fake.xml': targetScript,
        'md/other.xml': '<mdscript name="Other"><cues><cue name="X"><conditions><event_cue_signalled/></conditions></cue></cues></mdscript>',
    });
    // Other's actions, as in targetScript; laid out and spaced differently, which doesn't matter
    const copied = `<actions><set_value name="$a" exact="2"/>
        <do_if value="event.param.typename=='Drone'"/></actions>`;
    const ext = tree({
        'extensions/target/md/fake.xml': `<diff>
  <!-- an ordinary comment is not a marker -->
  <add sel="//cue[@name='Init']">${copied}</add>
  <!-- hh-copy: re-states Head Hunter's actions -->
  <add sel="//cue[@name='Init']">${copied}</add>
  <add sel="//cue[@name='Init']">${copied.replace('exact="2"', 'exact="3"')}</add>
  <replace sel="//cue[@name='Init']"><cue name="New"><conditions><event_cue_signalled/></conditions><do_if value="true">${copied}</do_if><set_value name="$a" exact="1"/></cue></replace>
  <!-- hh-copy: -->
  <add sel="//cue[@name='Init']/actions">
    <set_value name="$a" exact="1"/>
  </add>
</diff>
`,
        'libraries/equipmentmods.xml': `<diff><add sel="/x"><set_value name="$a" exact="2"/></add></diff>`,
    });
    const why = 'is a copy of one in Head Hunter: write it here, or give the reason in an <!-- hh-copy: reason --> comment directly above the op';
    assert.deepEqual(checkCopies(ext, target), {
        notes: [`extensions/target/md/fake.xml: <add sel="//cue[@name='Init']">: copies <actions> from Head Hunter (hh-copy: re-states Head Hunter's actions)`],
        bad: [
            `extensions/target/md/fake.xml: <add sel="//cue[@name='Init']">: <actions> ${why}`,
            `extensions/target/md/fake.xml: <replace sel="//cue[@name='Init']">: <actions> ${why}`,
            `extensions/target/md/fake.xml: <add sel="//cue[@name='Init']/actions">: <set_value> ${why}`,
            `libraries/equipmentmods.xml: <add sel="/x">: <set_value> ${why}`,
        ],
    });
});

test('spacing next to punctuation or doubled in a value does not hide a copy, but joining two words makes a different value', () => {
    const target = tree({
        'md/fake.xml': `<mdscript name="Fake"><cues><cue name="A"><actions>
  <set_value name="$f" exact="[2013,2111,5023]"/>
  <set_value name="$g" exact="faction.a  faction.b"/>
  <debug_text text="a b"/>
  <debug_text>one two</debug_text>
</actions></cue></cues></mdscript>`,
    });
    const ext = tree({
        'extensions/target/md/fake.xml': `<diff>
  <add sel="/a"><set_value name="$f" exact="[2013, 2111, 5023]"/></add>
  <add sel="/b"><set_value name="$g" exact="faction.a faction.b"/></add>
  <add sel="/c"><debug_text text="ab"/></add>
  <add sel="/d"><set_value name="$g" exact="faction.afaction.b"/></add>
  <add sel="/e"><debug_text>onetwo</debug_text></add>
</diff>`,
    });
    const why = 'is a copy of one in Head Hunter: write it here, or give the reason in an <!-- hh-copy: reason --> comment directly above the op';
    assert.deepEqual(checkCopies(ext, target).bad, [
        `extensions/target/md/fake.xml: <add sel="/a">: <set_value> ${why}`,
        `extensions/target/md/fake.xml: <add sel="/b">: <set_value> ${why}`,
    ]);
});

// X4 refuses a property lookup straight on a value with a unit, "($x)Cr.formatted" (showcase run
// 9's parse error in the helper): it wants "(($x)Cr).formatted". Read in every MD and AI script,
// the extension's own and its diffs; quoted strings don't count.
test('a property lookup on a numeric unit expression needs its parentheses', () => {
    const ext = tree({
        'md/a.xml': `<mdscript name="a"><cues><cue name="C"><actions>
  <set_value name="$ok" exact="(($p.$reward)Cr).formatted.default"/>
  <set_value name="$ok2" exact="(($a)Cr - ($b)Cr).formatted.default + '(x)s.y'"/>
  <set_value name="$bad" exact="($p.$reward)Cr.formatted.default"/>
  <set_value name="$bad2" exact="[1, 100Cr.formatted.default]"/>
  <set_value name="$bad3" exact="($t)s.formatted"/>
</actions></cue></cues></mdscript>`,
        'extensions/target/md/b.xml': `<diff><add sel="/x"><set_value name="$b" exact="($y)km.x"/></add></diff>`,
        't/0001.xml': '<language><page id="1"><t id="1">($x)Cr.y</t></page></language>',
    });
    const why = 'a property lookup on a numeric unit expression needs parentheses';
    assert.deepEqual(checkUnitLookups(ext).bad, [
        `extensions/target/md/b.xml(1): ${why}: ($y)km.x`,
        `md/a.xml(4): ${why}: ($p.$reward)Cr.formatted.default`,
        `md/a.xml(5): ${why}: [1, 100Cr.formatted.default]`,
        `md/a.xml(6): ${why}: ($t)s.formatted`,
    ]);
    assert.deepEqual(checkUnitLookups(tree({ 'md/a.xml': '<mdscript name="a"/>' })).bad, []);
});

// X4's text files read "(...)" as a comment and drop it (showcase run 9: line 112 lost its
// parenthesis); the game's own files write \( and \). Read in the extension's text files and text
// diffs.
test("a game text in the extension's text files escapes its parentheses", () => {
    const ext = tree({
        't/0001-l044.xml': `<diff>
  <replace sel="/language/page[@id='1']/t[@id='2']"><t id="2">Good \\(A/B\\)</t></replace>
  <replace sel="/language/page[@id='1']/t[@id='3']"><t id="3">Bad (A/B)</t></replace>
</diff>`,
        'extensions/target/t/0001.xml': `<language><page id="1"><t id="4">Half \\(open)</t></page></language>`,
        'md/a.xml': '<mdscript name="a"><cues/><!-- (not text) --></mdscript>',
    });
    const why = 'has an unescaped parenthesis (X4 drops "(...)" as a comment; write \\( and \\))';
    assert.deepEqual(checkTextParens(ext).bad, [
        `extensions/target/t/0001.xml: t 4 ${why}: Half \\(open)`,
        `t/0001-l044.xml: t 3 ${why}: Bad (A/B)`,
    ]);
});


// X4 refuses a cue whose conditions are all non-event ones unless it is checked by time
// (checkinterval, checktime) or once (onfail): "Found non-event condition 'check_value', event
// condition required" (showcase runs 9 and 10). Every vanilla MD cue keeps to it.
test('a cue with only non-event conditions has checkinterval, checktime or onfail', () => {
    const ext = tree({
        'md/a.xml': `<mdscript name="a"><cues>
  <cue name="Ev"><conditions><event_cue_signalled/><check_value value="1"/></conditions></cue>
  <cue name="Polled" checkinterval="1s"><conditions><check_value value="1"/></conditions></cue>
  <cue name="Timed" checktime="5s"><conditions><check_value value="1"/></conditions></cue>
  <cue name="Once" onfail="cancel"><conditions><check_any><check_value value="1"/></check_any></conditions></cue>
  <cue name="None"><actions/></cue>
  <cue name="Bad"><conditions><check_value value="$hit"/></conditions><delay exact="1s"/></cue>
</cues></mdscript>`,
        'extensions/target/md/x.xml': '<diff><add sel="/x"><cue name="Diffed"><conditions><check_value value="1"/></conditions></cue></add></diff>',
    });
    assert.deepEqual(checkCueConditions(ext).bad, [
        "extensions/target/md/x.xml: cue Diffed has only non-event conditions: give it checkinterval, checktime or onfail (X4: event condition required)",
        "md/a.xml: cue Bad has only non-event conditions: give it checkinterval, checktime or onfail (X4: event condition required)",
    ]);
});
