// Tests for the repo-specific offline checks (core runs the rest), on hand-written fixtures in temp
// dirs (never Head Hunter's files).
// Run: node --test tools/offline-check/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { checkContent, checkCopies } from './check.mjs';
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
