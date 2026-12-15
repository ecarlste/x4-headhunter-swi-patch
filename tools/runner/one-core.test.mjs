// One x4-modkit copy (#96): x4-mod-runner pins x4-modkit exactly, so a bump of one package alone
// either lifts npm run check onto another core (a caret range in package.json lets npm do it
// silently) or nests a second core under the runner. Run: node --test tools/runner/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { checkOneCore } from './one-core.mjs';

const REPO = path.resolve(import.meta.dirname, '../..');

// A node_modules tree in a temp folder: core at coreVersion, the runner depending on runnerWants,
// and, when nested is set, a second core under the runner at that version
function fixture(t, { coreVersion, runnerWants, nested }) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'one-core-'));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const write = (dir, json) => {
        fs.mkdirSync(path.join(root, dir), { recursive: true });
        fs.writeFileSync(path.join(root, dir, 'package.json'), JSON.stringify(json));
    };
    write('node_modules/x4-modkit', { name: 'x4-modkit', version: coreVersion });
    write('node_modules/x4-mod-runner', { name: 'x4-mod-runner', version: '9.9.9', dependencies: { 'x4-modkit': runnerWants } });
    if (nested) write('node_modules/x4-mod-runner/node_modules/x4-modkit', { name: 'x4-modkit', version: nested });
    return root;
}

test("the repo's install has one core, the one the runner wants", () => {
    assert.equal(checkOneCore(REPO), null);
});

test('a core at the version the runner pins passes', (t) => {
    assert.equal(checkOneCore(fixture(t, { coreVersion: '1.4.1', runnerWants: '1.4.1' })), null);
});

test("a core lifted past the runner's pin fails, naming both versions and the fix", (t) => {
    const problem = checkOneCore(fixture(t, { coreVersion: '1.4.0', runnerWants: '1.3.0' }));
    assert.match(problem, /1\.4\.0/);
    assert.match(problem, /1\.3\.0/);
    assert.match(problem, /bump x4-modkit and x4-mod-runner together/);
});

test('a second core nested under the runner fails, naming both versions and the fix', (t) => {
    const problem = checkOneCore(fixture(t, { coreVersion: '1.3.0', runnerWants: '1.4.0', nested: '1.4.0' }));
    assert.match(problem, /node_modules\/x4-mod-runner\/node_modules\/x4-modkit/);
    assert.match(problem, /1\.3\.0/);
    assert.match(problem, /1\.4\.0/);
    assert.match(problem, /bump x4-modkit and x4-mod-runner together/);
});

test('a caret or tilde range in the runner is read as npm reads it', (t) => {
    assert.equal(checkOneCore(fixture(t, { coreVersion: '1.4.3', runnerWants: '^1.4.0' })), null);
    assert.equal(checkOneCore(fixture(t, { coreVersion: '1.4.3', runnerWants: '~1.4.1' })), null);
    assert.match(checkOneCore(fixture(t, { coreVersion: '1.5.0', runnerWants: '~1.4.1' })), /1\.5\.0/);
    assert.match(checkOneCore(fixture(t, { coreVersion: '2.0.0', runnerWants: '^1.4.0' })), /2\.0\.0/);
});
