// The known-harmless list has one copy, the log entries in x4-allowlist.json (core's allowlist
// file), each with its reason, and the checklist's failure rule runs the reader instead of
// holding its own list.
// Run: node --test tools/log-reader/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { loadAllowlist } from 'x4-modkit';

const REPO = path.resolve(import.meta.dirname, '../..');

const file = path.join(REPO, 'x4-allowlist.json');
const list = JSON.parse(fs.readFileSync(file, 'utf8')).entries.filter((entry) => entry.log);
const checklist = fs.readFileSync(path.join(REPO, 'docs/verification.md'), 'utf8');
const failureRule = /^## Failure rule\n([\s\S]*?)^## /m.exec(checklist)?.[1] ?? '';
// What core matches a pattern against: the line with its "[channel] time " prefix taken off
const text = (line) => line.replace(/^\[[^\]]*\]\s+\d+(\.\d+)?\s+/, '');

test('core loads the allowlist file (it rejects an entry whose pattern misses its own example)', () => {
    assert.doesNotThrow(() => loadAllowlist(file));
});

test('every known-harmless entry has a real example line its pattern matches, and a reason', () => {
    assert.ok(list.length > 0);
    for (const { log, reason } of list) {
        assert.match(log.example, /^\[[^\]]+\] \d+\.\d\d /, `${log.match}: the example is a whole log line`);
        assert.match(text(log.example), new RegExp(log.match), `${log.match} misses its example`);
        assert.equal(typeof reason, 'string', log.match);
        assert.ok(reason.trim(), `${log.match}: empty reason`);
    }
});

test('an entry for a Head Hunter error says where in Head Hunter it comes from, and a temporary one names its issue', () => {
    for (const entry of list.filter((e) => /HeadHunter|AI script headhunter/.test(e.log.match))) {
        assert.match(entry.reason, /^Where: .*\b(aiscripts|md)\/[a-z.]+\.xml\b/, entry.log.match);
        if (/Take this entry out when #\d+/.test(entry.reason)) assert.match(entry.issue ?? '', /\/issues\/\d+$/, entry.log.match);
    }
});

test("the checklist's failure rule says to run the reader and points at the list, holding no copy of it", () => {
    assert.match(failureRule, /npm run log/);
    assert.match(failureRule, /x4-allowlist\.json/);
    assert.doesNotMatch(failureRule, /known-harmless\.json/);
    for (const { reason } of list) assert.ok(!checklist.includes(reason), `docs/verification.md still holds: ${reason}`);
    assert.doesNotMatch(checklist, /Evaluated value 'null' is not a string/);
});

test('npm run log runs the reader', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(REPO, 'package.json'), 'utf8'));
    assert.equal(pkg.scripts.log, 'node tools/log-reader/cli.mjs');
});

// The helper's Lua writes its lines through DebugError, so they land on [=ERROR=] and no layer
// owns them: a self-test run's log check would fail each one unless a log entry allows it
test("every line the helper's Lua logs is allowed by a known-harmless entry", () => {
    const lua = fs.readFileSync(path.join(REPO, 'checks/hh_swi_checks/ui/hh_swi_checks.lua'), 'utf8');
    const prefix = /DebugError\("([^"]*)" \.\. text\)/.exec(lua)?.[1];
    assert.ok(prefix, 'no DebugError prefix in the helper Lua');
    const texts = [...lua.matchAll(/\blog\("([^"]*)"\)/g)].map(([, t]) => prefix + t);
    assert.ok(texts.length >= 2, `only ${texts.length} log() calls read`);
    for (const line of texts) assert.ok(list.some(({ log }) => new RegExp(log.match).test(line)), `no entry allows: ${line}`);
});
