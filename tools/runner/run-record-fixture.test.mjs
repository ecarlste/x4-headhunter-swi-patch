// The hand-written run records (run-record-fixture.mjs) validate against x4-mod-runner's
// published run-summary schema, so the wrappers' tests read records shaped as the runner writes
// them. A small validator for the keywords the schema uses (no schema library in the repo).
// Run: node --test tools/runner/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { runRecord } from './run-record-fixture.mjs';

const REPO = path.resolve(import.meta.dirname, '../..');
const SCHEMA = JSON.parse(fs.readFileSync(path.join(REPO, 'node_modules/x4-mod-runner/schemas/run-summary.schema.json'), 'utf8'));

// The problems with value against schema, as "<path>: <problem>"
function validate(schema, value, at = '$') {
    if (schema.oneOf) {
        const fits = schema.oneOf.filter((s) => validate(s, value, at).length === 0).length;
        return fits === 1 ? [] : [`${at}: fits ${fits} of oneOf`];
    }
    const type = Array.isArray(value) ? 'array' : value === null ? 'null' : Number.isInteger(value) && schema.type === 'integer' ? 'integer' : typeof value;
    if (schema.type && schema.type !== type) return [`${at}: ${type}, not ${schema.type}`];
    if ('const' in schema && value !== schema.const) return [`${at}: not ${schema.const}`];
    if (schema.enum && !schema.enum.includes(value)) return [`${at}: ${value} not in ${schema.enum}`];
    if (type === 'array') return value.flatMap((v, i) => validate(schema.items ?? {}, v, `${at}[${i}]`));
    if (type !== 'object') return [];
    const problems = (schema.required ?? []).filter((k) => !(k in value)).map((k) => `${at}: no ${k}`);
    for (const [k, v] of Object.entries(value)) {
        const sub = schema.properties?.[k] ?? (schema.additionalProperties === false ? null : schema.additionalProperties ?? {});
        problems.push(...(sub === null ? [`${at}: extra ${k}`] : validate(sub, v, `${at}.${k}`)));
    }
    return problems;
}

test('the validator refuses a record the schema refuses', () => {
    const { kind, ...noKind } = runRecord();
    assert.deepEqual(validate(SCHEMA, noKind), ['$: no kind']);
    assert.deepEqual(validate(SCHEMA, { ...runRecord(), extra: 1 }), ['$: extra extra']);
});

test('a hand-written run record fits the run-summary schema, every kind of verdict included', () => {
    for (const tier of ['showcase', 'universe', 'real']) {
        const record = runRecord({ tier, tests: [['r8a', 'FAIL'], ['r8b', 'PASS'], ['r15a', 'SKIP'], ['r15b', null]] });
        assert.deepEqual(validate(SCHEMA, record), []);
    }
});
