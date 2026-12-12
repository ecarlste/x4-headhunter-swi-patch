// The patch-fix list (PATCH_FIX_IDS in tools/ids.mjs, spec #60): the tests the patch-off run must
// see FAIL. Each listed id must be a test tests.xml declares in the universe tier, the tier the
// patch-off run runs, or the run can never see it fail. Run: node --test tools/runner/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { HELPER_DIR, PATCH_FIX_IDS } from '../ids.mjs';

const REPO = path.resolve(import.meta.dirname, '../..');

// Each test tests.xml declares, as id -> its tiers, read by the runner's own reader (as in
// tests-xml.test.mjs: x4-mod-runner exports no module)
async function declared() {
    const { readTestsXml } = await import(pathToFileURL(path.join(REPO, 'node_modules/x4-mod-runner/dist/tests-xml.js')).href);
    const { plan } = readTestsXml(path.join(REPO, HELPER_DIR, 'tests.xml'));
    return new Map(plan.tests.map((t) => [t.id, t.tiers]));
}

test("the reader sees tests.xml's tests and their tiers", async () => {
    assert.deepEqual((await declared()).get('rC2'), ['showcase', 'universe', 'real']);
});

test('the patch-fix list names each seen-to-fail test once, in the id scheme', () => {
    assert.ok(PATCH_FIX_IDS.length >= 20, `only ${PATCH_FIX_IDS.length} ids`);
    assert.equal(new Set(PATCH_FIX_IDS).size, PATCH_FIX_IDS.length, 'an id is listed twice');
    for (const id of PATCH_FIX_IDS) assert.match(id, /^r[0-9A-Za-z]+(-[0-9a-z]+)*$/, id);
});

test("every patch-fix id's row in docs/verification.md says it was seen to fail", () => {
    const rows = fs.readFileSync(path.join(REPO, 'docs/verification.md'), 'utf8').split('\n').filter((l) => l.startsWith('| `'));
    for (const id of PATCH_FIX_IDS) {
        const row = rows.find((l) => l.split('|')[1].includes(`\`${id}\``));
        assert.ok(row, `${id}: no row in docs/verification.md`);
        assert.match(row, /seen to fail/i, `${id}: its row has no seen-to-fail result`);
    }
});

// Red until the port tickets (#80-#83) add their tests to tests.xml: todo until then, so the
// failure names the missing ids without refusing every commit. The integrate-and-verify ticket
// (#86) drops the todo.
test('every patch-fix id is a test tests.xml declares in the universe tier', { todo: 'until the port tickets #80-#83 land; #86 drops this todo' }, async () => {
    const tests = await declared();
    const missing = PATCH_FIX_IDS.filter((id) => !tests.has(id));
    assert.deepEqual(missing, [], `not in tests.xml: ${missing.join(', ')}`);
    const notUniverse = PATCH_FIX_IDS.filter((id) => !tests.get(id).includes('universe'));
    assert.deepEqual(notUniverse, [], `not in the universe tier: ${notUniverse.join(', ')}`);
});
