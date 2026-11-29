// Tests for the offline checker, on hand-written fixtures in temp dirs (never Head Hunter's files).
// Run: node --test tools/offline-check/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { applyDiff, checkBaseDiffs, checkContent, checkCopies, checkDiffs, checkCueConditions, checkOwnMd, checkTextParens, checkTextPlace, checkUnitLookups, checkWellFormed, parseXml, xsdElementNames } from './check.mjs';
import { tree } from './temp-tree.mjs';

test('every XML file in an extension must be well-formed', () => {
    const ext = tree({
        'content.xml': '<content id="x"/>',
        'extensions/target/md/good.xml': '<diff><add sel="/a"/></diff>',
        'extensions/target/md/broken.xml': '<diff><add sel="/a"></diff>',
        'libraries/latin1.xml': Buffer.from([0x3c, 0x61, 0x3e, 0xe9, 0x3c, 0x2f, 0x61, 0x3e]),
        'readme.txt': '<not xml',
    });
    const { notes, bad } = checkWellFormed(ext);
    assert.deepEqual(notes, ['4 XML files read']);
    assert.equal(bad.length, 2);
    assert.match(bad[0], /^extensions\/target\/md\/broken\.xml: /);
    assert.equal(bad[1], 'libraries/latin1.xml: not valid UTF-8');
});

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

test("each diff sel under extensions/<folder>/ must match exactly one node in that folder's installed file", () => {
    const target = tree({ 'md/fake.xml': targetScript });
    const ext = tree({
        'extensions/target/md/fake.xml': `<diff>
  <add sel="//cue[@name='Init']/actions"><debug_text text="'x'"/></add>
  <replace sel="//cue[@name='Other']/actions/set_value[@name='$a']/@exact">3</replace>
  <remove sel="//cue[@name=&quot;Other&quot;]/actions/do_if[@value=&quot;event.param.typename == 'Drone'&quot;]"/>
  <add sel="//set_value[@name='$a']" pos="after"/>
  <add sel="//cue[@name='Gone']"/>
  <add sel="//cue[@name='Init'"/>
</diff>
`,
    });
    const { notes, bad } = checkDiffs(ext, { target });
    assert.deepEqual(notes, [
        `extensions/target/md/fake.xml: <add sel="//cue[@name='Init']/actions"> matches 1 node in target/md/fake.xml`,
        `extensions/target/md/fake.xml: <replace sel="//cue[@name='Other']/actions/set_value[@name='$a']/@exact"> matches 1 node in target/md/fake.xml`,
        `extensions/target/md/fake.xml: <remove sel="//cue[@name="Other"]/actions/do_if[@value="event.param.typename == 'Drone'"]"> matches 1 node in target/md/fake.xml`,
    ]);
    assert.deepEqual(bad, [
        `extensions/target/md/fake.xml: <add sel="//set_value[@name='$a']"> matches 2 nodes in target/md/fake.xml`,
        `extensions/target/md/fake.xml: <add sel="//cue[@name='Gone']"> matches 0 nodes in target/md/fake.xml`,
        `extensions/target/md/fake.xml: <add sel="//cue[@name='Init'">: not a valid XPath`,
    ]);
});

test("the check helper's sels are counted on Head Hunter with the patch applied, and the patch's on unpatched Head Hunter", () => {
    const target = tree({ 'md/fake.xml': targetScript });
    const patch = tree({
        'extensions/target/md/fake.xml': `<diff>
  <add sel="//cue[@name='Init']/actions"><do_if value="true" comment="patch"/></add>
  <remove sel="//cue[@name='Other']/actions/do_if"/>
</diff>
`,
    });
    const helper = tree({
        'extensions/target/md/fake.xml': `<diff>
  <add sel="//cue[@name='Init']/actions/do_if[@comment='patch']" pos="after"/>
</diff>
`,
    });
    const own = checkDiffs(patch, { target });
    assert.deepEqual(own.bad, []);
    const patched = checkDiffs(helper, { target }, [patch]);
    assert.deepEqual(patched.bad, []);
    assert.deepEqual(patched.notes, [
        `extensions/target/md/fake.xml: <add sel="//cue[@name='Init']/actions/do_if[@comment='patch']"> matches 1 node in target/md/fake.xml patched by ${path.basename(patch)}`,
    ]);
    assert.equal(checkDiffs(helper, { target }).bad.length, 1, 'unpatched, the helper op has nothing to target');
});

test('a patch op that removes a node the check helper targets makes the helper check bad', () => {
    const target = tree({ 'md/fake.xml': targetScript });
    const patch = tree({ 'extensions/target/md/fake.xml': `<diff><remove sel="//cue[@name='Other']/actions/do_if"/></diff>` });
    const helper = tree({ 'extensions/target/md/fake.xml': `<diff><add sel="//cue[@name='Other']/actions/do_if" pos="before"/></diff>` });
    assert.deepEqual(checkDiffs(helper, { target }).bad, []);
    assert.deepEqual(checkDiffs(helper, { target }, [patch]).bad, [
        `extensions/target/md/fake.xml: <add sel="//cue[@name='Other']/actions/do_if"> matches 0 nodes in target/md/fake.xml patched by ${path.basename(patch)}`,
    ]);
});

test('a file under extensions/ must be a diff of a file that exists in a known, installed folder', () => {
    const target = tree({ 'md/fake.xml': targetScript });
    const op = `<diff><add sel="//cue[@name='Init']"/></diff>`;
    const ext = tree({
        'extensions/target/md/missing.xml': op,
        'extensions/target/md/fake.xml': `<mdscript name="NotADiff"/>`,
        'extensions/unknown/md/x.xml': op,
        'extensions/elsewhere/md/fake.xml': op,
        'md/own_script.xml': '<mdscript name="Own"/>',
        'libraries/equipmentmods.xml': op,
    });
    const { notes, bad } = checkDiffs(ext, { target, elsewhere: path.join(target, 'not-installed') });
    assert.deepEqual(notes, []);
    assert.deepEqual(bad, [
        `extensions/elsewhere/md/fake.xml: elsewhere isn't installed at ${path.join(target, 'not-installed')}`,
        'extensions/target/md/fake.xml: the root is <mdscript>, not <diff>: a file here only patches target/md/fake.xml',
        'extensions/target/md/missing.xml: no target/md/missing.xml to patch',
        'extensions/unknown/md/x.xml: no installed copy of unknown is known to the checker',
    ]);
});

test("an op's if must hold on the installed file: a path matches one node, a not(path) matches none", () => {
    const target = tree({ 'md/fake.xml': targetScript });
    const ext = tree({
        'extensions/target/md/fake.xml': `<diff>
  <add sel="//cue[@name='Init']/actions" if="//cue[@name='Other']"/>
  <add sel="//cue[@name='Init']/actions" if="not(//cue[@name='Gone'])"/>
  <add sel="//cue[@name='Init']/actions" if="//cue[@name='Gone']"/>
  <add sel="//cue[@name='Init']/actions" if="not(//cue[@name='Other'])"/>
  <add sel="//cue[@name='Init']/actions" if="//set_value"/>
</diff>
`,
    });
    const { bad } = checkDiffs(ext, { target });
    const head = `extensions/target/md/fake.xml: <add sel="//cue[@name='Init']/actions"`;
    assert.deepEqual(bad, [
        `${head} if="//cue[@name='Gone']">: if matches 0 nodes in target/md/fake.xml (the op would be skipped)`,
        `${head} if="not(//cue[@name='Other'])">: if's path matches 1 node in target/md/fake.xml (the op would be skipped)`,
        `${head} if="//set_value">: if matches 2 nodes in target/md/fake.xml (want exactly 1)`,
    ]);
});

test("content.xml: its id is the folder's name, it ships off, and it requires each given id (not optionally)", () => {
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
        'content.xml: id "helper" is not the folder\'s name "other"',
        'content.xml: enabled="1": it must ship off (enabled="0")',
        'content.xml: the dependency on the_patch is optional; it must be required',
        'content.xml: no dependency on sirnukes',
    ]);

    const none = fs.mkdtempSync(path.join(os.tmpdir(), 'hh-offline-nocontent-'));
    assert.deepEqual(checkContent(none, []).bad, ['no content.xml']);
});

// A stand-in for X4's md.xsd and common.xsd: hand-written, declaring a few element names
const fakeXsd = () => tree({
    'md.xsd': `<xs:schema xmlns:xs="http://www.w3.org/2001/XMLSchema"><xs:include schemaLocation="common.xsd"/>
  <xs:element name="mdscript"/><xs:element name="cues"/><xs:element name="cue"/><xs:element name="conditions"/>
  <xs:element name="actions"/><xs:element name="event_cue_signalled"/></xs:schema>`,
    'common.xsd': `<xs:schema xmlns:xs="http://www.w3.org/2001/XMLSchema"><xs:element name="debug_text"/></xs:schema>`,
});

test('xsdElementNames reads every element name md.xsd and common.xsd declare', () => {
    assert.deepEqual([...xsdElementNames(fakeXsd())].sort(),
        ['actions', 'conditions', 'cue', 'cues', 'debug_text', 'event_cue_signalled', 'mdscript']);
});

test("the extension's own MD scripts: named after their file, unique cue names, only elements X4's schema knows", () => {
    const known = xsdElementNames(fakeXsd());
    const ext = tree({
        'md/my_checks.xml': `<mdscript name="My_Checks"><cues>
  <cue name="Log" instantiate="true"><conditions><event_cue_signalled/></conditions><actions><debug_text text="'x'"/></actions></cue>
</cues></mdscript>`,
        'extensions/target/md/x.xml': '<diff/>',
    });
    assert.deepEqual(checkOwnMd(ext, known), { notes: ['md/my_checks.xml: mdscript My_Checks, 1 cue'], bad: [] });

    const broken = tree({
        'md/my_checks.xml': `<mdscript name="Other"><cues>
  <cue name="A"><actions><debug_txt text="'x'"/></actions></cue>
  <cue name="A"><actions/></cue>
</cues></mdscript>`,
        'md/notmd.xml': '<diff/>',
    });
    assert.deepEqual(checkOwnMd(broken, known).bad, [
        'md/my_checks.xml: mdscript name "Other" is not the file\'s name "my_checks"',
        'md/my_checks.xml: cue name "A" is used 2 times',
        'md/my_checks.xml: <debug_txt> is not an element in X4\'s md.xsd or common.xsd',
        'md/notmd.xml: the root is <diff>, not <mdscript>',
    ]);
});

// Hand-written stand-ins for a base-game library and two mods' diffs of it, shaped like
// equipmentmods.xml: one mod adds an entry, the other replaces the whole file
const baseLibrary = '<equipmentmods><weapon/><ship><hull ware="mod_a"/></ship></equipmentmods>';
const addsEntry = `<diff><add sel="//equipmentmods/ship"><radar ware="mod_x" min="2"/></add></diff>`;
const replacesAll = `<diff><replace sel="/equipmentmods"><equipmentmods><ship><hull ware="mod_b"/></ship></equipmentmods></replace></diff>`;

test('applyDiff applies add (append, before, after, prepend), element and attribute replace, remove, and skips an op whose if fails', () => {
    const doc = parseXml('<a><b x="1"/><c/></a>');
    applyDiff(doc, parseXml(`<diff>
  <add sel="/a"><d/></add>
  <add sel="/a/c" pos="before"><e/></add>
  <add sel="/a/c" pos="after"><f/></add>
  <add sel="/a" pos="prepend"><g/></add>
  <replace sel="/a/b/@x">2</replace>
  <replace sel="/a/d"><h/></replace>
  <remove sel="/a/e"/>
  <add sel="/a/c" if="not(/a/h)"><never/></add>
</diff>`).documentElement);
    assert.equal(doc.documentElement.toString(), '<a><g/><b x="2"/><c/><f/><h/></a>');
});

test('a base-game diff is checked on every load order of the files it patches: its sel matches one node, a guarded add leaves exactly one entry', () => {
    const lib = tree({ 'base.xml': baseLibrary, 'adds.xml': addsEntry, 'replaces.xml': replacesAll });
    const at = (n) => path.join(lib, n);
    const orders = {
        'libraries/equipmentmods.xml': [
            { label: 'adder first', files: [at('base.xml'), at('adds.xml'), at('replaces.xml')] },
            { label: 'replacer first', files: [at('base.xml'), at('replaces.xml'), at('adds.xml')] },
        ],
    };
    const guarded = `<diff><add sel="/equipmentmods/ship" if="not(//radar[@ware='mod_x'])"><radar ware="mod_x" min="2"/></add></diff>`;
    const good = tree({ 'libraries/equipmentmods.xml': guarded });
    const head = `libraries/equipmentmods.xml: <add sel="/equipmentmods/ship" if="not(//radar[@ware='mod_x'])">`;
    assert.deepEqual(checkBaseDiffs(good, orders), {
        notes: [
            `${head} matches 1 node in adder first; after it, //radar[@ware='mod_x'] matches 1 node`,
            `${head}: skipped in replacer first (its if is false); //radar[@ware='mod_x'] matches 1 node`,
        ],
        bad: [],
    });

    // a sel for a node no order has misses in each; a guard that never holds means the op never runs
    const broken = tree({ 'libraries/equipmentmods.xml': `<diff>
  <add sel="/equipmentmods/engine"><radar ware="mod_y"/></add>
  <add sel="/equipmentmods/ship" if="not(//hull)"><hull ware="mod_c"/></add>
</diff>` });
    assert.deepEqual(checkBaseDiffs(broken, orders).bad, [
        'libraries/equipmentmods.xml: <add sel="/equipmentmods/engine"> matches 0 nodes in adder first',
        'libraries/equipmentmods.xml: <add sel="/equipmentmods/engine"> matches 0 nodes in replacer first',
        'libraries/equipmentmods.xml: <add sel="/equipmentmods/ship" if="not(//hull)">: its if is false in every load order, so it never runs',
    ]);

    // a guarded add whose guard path still misses after it ran (the added entry doesn't match it)
    const mismatch = tree({ 'libraries/equipmentmods.xml': `<diff><add sel="/equipmentmods/ship" if="not(//radar[@ware='mod_z'])"><radar ware="mod_q"/></add></diff>` });
    assert.match(checkBaseDiffs(mismatch, orders).bad[0], /after it, \/\/radar\[@ware='mod_z'\] matches 0 nodes in adder first \(want exactly 1\)$/);

    // a library with no known load orders, or a missing file in one
    const unknown = tree({ 'libraries/wares.xml': '<diff/>' });
    assert.deepEqual(checkBaseDiffs(unknown, orders).bad, ['libraries/wares.xml: no base-game file and load orders are known to the checker']);
    const missing = { 'libraries/equipmentmods.xml': [{ label: 'gone', files: [at('nope.xml')] }] };
    assert.deepEqual(checkBaseDiffs(good, missing).bad, [`libraries/equipmentmods.xml: gone: ${at('nope.xml')} isn't there`]);
});

test("a base-game file or earlier diff that starts with a byte-order mark (as SWI's gamestarts.xml does) is read like any other", () => {
    const lib = tree({ 'base.xml': '<gamestarts><gamestart id="a"/></gamestarts>', 'swi.xml': '﻿<?xml version="1.0" encoding="utf-8"?>\n<diff><replace sel="//gamestarts"><gamestarts><gamestart id="b"/></gamestarts></replace></diff>' });
    const orders = { 'libraries/gamestarts.xml': [{ label: 'after SWI', files: [path.join(lib, 'base.xml'), path.join(lib, 'swi.xml')] }] };
    const ours = tree({ 'libraries/gamestarts.xml': '<diff><add sel="/gamestarts/gamestart[@id=\'b\']" pos="after"><gamestart id="c"/></add></diff>' });
    assert.deepEqual(checkBaseDiffs(ours, orders).bad, []);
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

// Showcase run 10 loaded each extension's t/ files and none under extensions/<id>/t/: a text
// "diff" of another extension there is never read
test("text files sit in the extension's own t/ folder, not under extensions/<id>/t/", () => {
    const ext = tree({
        't/0001-l044.xml': '<language id="44"><page id="1"><t id="1">a</t></page></language>',
        'extensions/target/t/0001.xml': '<diff/>',
        'extensions/target/md/x.xml': '<diff/>',
    });
    assert.deepEqual(checkTextPlace(ext).bad, [
        "extensions/target/t/0001.xml: X4 reads text only from an extension's own t/ folder; give the text in t/ instead",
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
