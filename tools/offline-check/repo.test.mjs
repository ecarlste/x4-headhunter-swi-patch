// The real check: npm run check on this repo against the install X4_PATH names (core's config,
// ~/.config/x4-modkit/x4.env), with Head Hunter 2.0.8 in it. Skipped where that install isn't
// there, and under npm run test:fast (HH_SWI_SKIP_REAL_INSTALL, #72), which the pre-commit hook runs.
// It reads SWI's catalogs in every load order, so it takes minutes; the pre-push hook runs it with
// HH_SWI_REQUIRE_REAL_INSTALL, which makes a missing install a failure, not a skip.
// Run: node --test tools/offline-check/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { resolveConfig } from 'x4-modkit';

const REPO = path.resolve(import.meta.dirname, '../..');

const cli = path.join(path.dirname(new URL(import.meta.url).pathname), 'cli.mjs');
const install = resolveConfig(REPO).keys.X4_PATH?.value;
const hhContent = install && path.join(install, 'extensions', 'chillheadhunter', 'content.xml');
function skipReason() {
    if (process.env.HH_SWI_SKIP_REAL_INSTALL) return 'npm run test:fast skips the real-install check';
    if (!hhContent) return 'no install configured (X4_PATH)';
    if (!fs.existsSync(hhContent)) return `Head Hunter not installed at ${path.dirname(hhContent)}`;
    return false;
}
const missing = skipReason();
const skip = process.env.HH_SWI_REQUIRE_REAL_INSTALL ? false : missing;

function check() {
    const env = { ...process.env };
    delete env.NODE_TEST_CONTEXT;
    return new Promise((resolve) => {
        const child = spawn(process.execPath, [cli], { cwd: REPO, env });
        let out = '';
        child.stdout.on('data', (d) => (out += d));
        child.stderr.on('data', (d) => (out += d));
        child.on('close', (code) => resolve({ code, out }));
    });
}

test('the patch, the check helper and the self-test extensions pass on the installed Head Hunter 2.0.8 and SWI, in every load order', { skip }, async () => {
    assert.ok(!missing, `${missing}: HH_SWI_REQUIRE_REAL_INSTALL (the pre-push hook) needs the real-install check to run`);
    const version = /<content[^>]*\sversion="(\d+)"/.exec(fs.readFileSync(hhContent, 'utf8'))?.[1];
    assert.equal(version, '208', `the patch targets Head Hunter 2.0.8; ${path.dirname(hhContent)} is version ${version}`);
    const r = await check();
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /^patches check: PASS/m);
    assert.match(r.out, /^layer-files check: PASS/m);
    for (const id of ['hh_swi_patch > hh_swi_checks', 'hh_swi_checks > hh_swi_selftest_showcase', 'hh_swi_checks > hh_swi_selftest_universe']) {
        assert.match(r.out, new RegExp(`stack: .* > ${id} \\(game version`), `${id} isn't checked`);
    }
    assert.match(r.out, /^patches check: nothing to check in hh_swi_selftest_real_timings/m);
    // the content.xml policy: all five extensions ship off and require what they load after
    for (const rel of ['patch/hh_swi_patch', 'checks/hh_swi_checks', 'checks/hh_swi_selftest_showcase', 'checks/hh_swi_selftest_universe', 'checks/hh_swi_selftest_real_timings']) {
        assert.match(r.out, new RegExp(`^ok {2}${rel}: content\\.xml: id ${path.basename(rel)}, off by default, requires `, 'm'), `${rel}'s content.xml policy didn't pass`);
    }
    // the radar mod's guarded re-add (#25): skipped in the orders where Head Hunter's entry
    // survived SWI's replace, run in the rest, and never leaving the entry twice or not at all
    assert.match(r.out, /^info {6}if-false: hh_swi_patch libraries\/equipmentmods\.xml:\d+ .*\{order-/m);
    assert.doesNotMatch(r.out, /guarded-add|never-runs|ambiguous-if/);
    // the two intentional copies of Head Hunter's code (#33), each with its hh-copy reason
    assert.match(r.out, /^ok {2}patch\/hh_swi_patch: libraries\/equipmentmods\.xml: .*: copies <radarrange> from Head Hunter \(hh-copy: .+\)$/m);
    assert.match(r.out, /^ok {2}patch\/hh_swi_patch: extensions\/chillheadhunter\/md\/headhuntermd\.xml: <add sel="\/\/cue\[@name='Speaky'\]\/actions">: copies <start_script> from Head Hunter \(hh-copy: .+\)$/m);
});
