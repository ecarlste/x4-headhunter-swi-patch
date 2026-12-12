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
    assert.ok(PATCH_FIX_IDS.length >= 19, `only ${PATCH_FIX_IDS.length} ids`);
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

// The port tickets (#80-#83) put every listed test on the harness (#86)
test('every patch-fix id is a test tests.xml declares in the universe tier', async () => {
    const tests = await declared();
    const missing = PATCH_FIX_IDS.filter((id) => !tests.has(id));
    assert.deepEqual(missing, [], `not in tests.xml: ${missing.join(', ')}`);
    const notUniverse = PATCH_FIX_IDS.filter((id) => !tests.get(id).includes('universe'));
    assert.deepEqual(notUniverse, [], `not in the universe tier: ${notUniverse.join(', ')}`);
});

// The patch-fix tests the patch-off run can't see, each re-proved instead by a targeted revert run
// on its own seen-to-fail branch (#86): r8b's fix (the 60 s player-hit guard) matters only with
// bug fix 1 in, which the stub takes out too; r19-no-hq runs in the showcase tier only
const REVERT_RUNS = { r8b: 'seen-to-fail/60-r8b', 'r19-no-hq': 'seen-to-fail/60-r19-no-hq' };

test("a test re-proved by a targeted revert run is off the patch-fix list, and its row names the run's branch", () => {
    const rows = fs.readFileSync(path.join(REPO, 'docs/verification.md'), 'utf8').split('\n').filter((l) => l.startsWith('| `'));
    for (const [id, branch] of Object.entries(REVERT_RUNS)) {
        assert.ok(!PATCH_FIX_IDS.includes(id), `${id} is in PATCH_FIX_IDS`);
        const row = rows.find((l) => l.split('|')[1].includes(`\`${id}\``));
        assert.ok(row, `${id}: no row in docs/verification.md`);
        assert.ok(row.includes(branch), `${id}: its row doesn't name ${branch}`);
    }
});
