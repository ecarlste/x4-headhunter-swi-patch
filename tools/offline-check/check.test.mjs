// Tests for the repo-specific offline checks (core runs the rest), on hand-written fixtures in temp
// dirs (never Head Hunter's files).
// Run: node --test tools/offline-check/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { checkContent } from './check.mjs';
import { tree } from './temp-tree.mjs';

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
