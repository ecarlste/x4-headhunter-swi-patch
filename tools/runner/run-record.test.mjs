// The run record reader (run-record.mjs): what the runner wrappers read from x4-mod-runner's
// summary.json, against the hand-written records of run-record-fixture.mjs. Run: node --test tools/runner/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { testVerdicts } from './run-record.mjs';
import { runRecord } from './run-record-fixture.mjs';

test("testVerdicts gives each test's verdict lines by id, a result word or none, never its Info lines", () => {
    const verdicts = testVerdicts(runRecord({ tests: [['r8a', 'FAIL'], ['r8b', null], ['r15a', 'PASS']] }));
    assert.deepEqual([...verdicts.keys()], ['r8a', 'r8b', 'r15a']);
    assert.deepEqual(verdicts.get('r8a'), [{ result: 'FAIL', detail: 'expected / saw' }]);
    assert.deepEqual(verdicts.get('r8b'), [{ result: undefined, detail: 'started and never reported a test result' }]);
    assert.deepEqual(verdicts.get('r15a'), [{ result: 'PASS', detail: 'expected / saw' }]);
});

test('testVerdicts reads a record with no game-tests check as no verdicts', () => {
    assert.equal(testVerdicts({ checks: {} }).size, 0);
    assert.equal(testVerdicts({}).size, 0);
});
