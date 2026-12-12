#!/usr/bin/env node
// npm run check: the offline check of the patch, the check helper and the self-test extensions,
// run in the repo root. The checks run on x4-modkit core (docs/adr/0002-checks-run-on-x4-modkit.md):
// core's patch check in every load order the dependencies allow (strict if comes from
// x4-allowlist.json), then core's layer-files check (which also fails three load errors X4 refuses
// or mangles: an unescaped <t> parenthesis, a property lookup on a unit value and a cue with only
// non-event conditions), then core's reference check (each id used is defined), on Head Hunter, SWI and vanilla as the install X4_PATH names has them
// (core's config: ~/.config/x4-modkit/x4.env, or the env).
// The stack is explicit: x4-modkit's discovery (its ADR 0005) doesn't fit this repo's layout.
// The check helper is stacked on the patch (and, for the references check, the runner's harness), and each self-test
// extension on the helper.
// Then the repo-specific checks, each Head Hunter's own business or waiting on core: the copy
// check (hh-copy, reading Head Hunter through core), the '@' with '?' check (at-optional.mjs,
// until x4-modkit#232), the content.xml policy and the hunter roster comparison.
// Exit: 0 pass, 1 fail, 2 couldn't check (no install configured or found). A failure wins over
// a couldn't-check, since it needs fixing either way.
// Run: node tools/offline-check/cli.mjs   (npm run check)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkLayerFiles, checkPatches, checkReferences, formatReport, resolveConfig } from 'x4-modkit';
import { HELPER_DIR as HELPER, HELPER_ID, PATCH_DIR as PATCH, PATCH_ID, selftestDirs } from '../ids.mjs';
import { checkAtOptional } from './at-optional.mjs';
import { REQUIRES, checkContent } from './check.mjs';
import { checkCopies, readHeadHunter } from './copies.mjs';
import { compareRosters } from './roster.mjs';

const cwd = process.cwd();
const at = (rel) => path.join(cwd, rel);

// Every other extension under checks/ is a self-test extension, stacked on the helper
const selftests = selftestDirs(cwd);

// The harness x4-mod-runner deploys for a self-test run (spec #60), which the helper's tests
// talk to (md.X4Modkit_Harness): an optional dependency of the helper, never installed, so it
// joins each stack the helper is in, from the runner's package, for the references check to
// resolve it. Only there: it has no dependencies, so in the patches check it would multiply the
// load orders
const harness = path.join(path.dirname(fileURLToPath(import.meta.resolve('x4-mod-runner/package.json'))), 'harness', 'x4modkit_harness');

const passes = [
    { stack: { top: at(HELPER), extraLayers: [at(PATCH)] }, judge: [HELPER_ID, PATCH_ID] },
    ...selftests.map((rel) => ({ stack: { top: at(rel), extraLayers: [at(HELPER), at(PATCH)] }, judge: [path.basename(rel)] })),
];

const results = [];
for (const { stack, judge } of passes) {
    const patches = await checkPatches({ cwd, stack, judge, orders: 'all' });
    if (patches.status === 'not-checked' && patches.reason?.code === 'nothing-to-check') {
        // a self-test extension that ships no diff (the real-timings switch): its own files are
        // still judged by the layer-files check
        console.log(`patches check: nothing to check in ${judge.join(', ')} (no diff, definition or text)`);
    } else {
        console.log(formatReport(patches));
        results.push(patches.status);
    }
    const files = await checkLayerFiles({ cwd, stack, judge });
    console.log(formatReport(files));
    results.push(files.status);
    if (results.includes('not-checked')) break; // the install is missing: the other passes can't run either
}

// Core's reference check: the ids the patch, the check helper and the self-test extensions use
// (macros, wares, factions, text, cues) against the merged install, over the passes' stacks judged
// in one report. Each stack in its own load order only: resolving a reference doesn't depend on
// the order, and every allowed order runs for over ten minutes on the real install. Each self-test
// extension keeps its own stack (one index build, about 25 s on the real install), since they never
// load together: an id one defines doesn't resolve another's.
if (!results.includes('not-checked')) {
    const stacks = passes.map(({ stack }) => ({ ...stack, extraLayers: [...stack.extraLayers, harness] }));
    const judge = passes.flatMap((pass) => pass.judge);
    const references = await checkReferences({ cwd, stack: stacks, judge });
    if (references.status === 'not-checked' && references.reason?.code === 'nothing-to-check') {
        console.log(`references check: nothing to check in ${judge.join(', ')} (no reference)`);
    } else {
        console.log(formatReport(references));
        results.push(references.status);
    }
}

// The repo-specific checks, on each extension folder there is
// The copy check reads Head Hunter from the install through core (copies.mjs)
const install = resolveConfig(cwd).keys.X4_PATH?.value;
let headHunter = null;
if (!install) console.log("copy check: couldn't check: no install configured (X4_PATH)");
else {
    try {
        headHunter = await readHeadHunter(install);
        console.log(`copy check: ${headHunter.files} Head Hunter XML files read from ${headHunter.folder}`);
    } catch (e) {
        console.log(`copy check: couldn't check: Head Hunter isn't installed at ${install} (${e.code ?? e.message})`);
    }
}
if (!headHunter) results.push('not-checked');
let bad = 0;
for (const rel of [PATCH, HELPER, ...selftests]) {
    const ext = at(rel);
    if (!fs.existsSync(ext)) continue;
    const checks = [checkAtOptional(ext)];
    if (headHunter) checks.push(checkCopies(ext, headHunter));
    const requires = REQUIRES[path.basename(rel)];
    if (requires) checks.push(checkContent(ext, requires));
    for (const { notes, bad: lines } of checks) {
        for (const line of notes) console.log(`ok  ${rel}: ${line}`);
        for (const line of lines) console.log(`BAD ${rel}: ${line}`);
        bad += lines.length;
    }
}
// The hunter roster comparison: the patch's roster, as the game sees it, against the helper's
if (headHunter) {
    try {
        const { shared, patchOnly, helperOnly } = await compareRosters({ install, patch: at(PATCH), helper: at(HELPER) });
        if (!patchOnly.length && !helperOnly.length) console.log(`ok  roster: the patch and the check helper name the same ${shared.length} hunter factions`);
        for (const f of patchOnly) console.log(`BAD roster: only the patch names ${f}`);
        for (const f of helperOnly) console.log(`BAD roster: only the check helper names ${f}`);
        bad += patchOnly.length + helperOnly.length;
    } catch (e) {
        // A roster that can't be found means a sel broke (Head Hunter moved it, or the helper's
        // Roster cue went), so it fails
        console.log(`BAD roster: ${e.message}`);
        bad++;
    }
}
console.log(`repo checks: ${bad} bad`);
results.push(bad ? 'fail' : 'pass');

if (results.includes('fail')) {
    console.log('npm run check: FAIL');
    process.exit(1);
}
if (results.includes('not-checked')) {
    console.log("npm run check: couldn't check (see NOT CHECKED above)");
    process.exit(2);
}
console.log('npm run check: pass');
