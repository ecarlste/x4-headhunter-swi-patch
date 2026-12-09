#!/usr/bin/env node
// npm run check: the offline check of the patch, the check helper and the self-test extensions,
// run in the repo root. The checks run on x4-modkit core (docs/adr/0002-checks-run-on-x4-modkit.md):
// core's patch check in every load order the dependencies allow (strict if comes from
// x4-allowlist.json), then core's layer-files check, on Head Hunter, SWI and vanilla as the
// install X4_PATH names has them (core's config: ~/.config/x4-modkit/x4.env, or the env).
// The stack is explicit: x4-modkit's discovery (its ADR 0005) doesn't fit this repo's layout.
// The check helper is stacked on the patch, and each self-test extension on the helper.
// Then the repo-specific checks, each Head Hunter's own or waiting on a named x4-modkit issue, all
// read through core: the copy check (hh-copy), the content.xml policy (until x4-modkit#185), the
// three load-error lints (until x4-modkit#191) and the hunter roster comparison.
// Exit: 0 pass, 1 fail, 2 couldn't check (no install configured or found). A failure wins over
// a couldn't-check, since it needs fixing either way.
// Run: node tools/offline-check/cli.mjs   (npm run check)
import fs from 'node:fs';
import path from 'node:path';
import { checkLayerFiles, checkPatches, formatReport, resolveConfig } from 'x4-modkit';
import { HELPER_DIR as HELPER, HELPER_ID, PATCH_DIR as PATCH, PATCH_ID } from '../ids.mjs';
import { REQUIRES, checkContent } from './check.mjs';
import { checkCopies, readHeadHunter } from './copies.mjs';
import { checkLoadErrorLints } from './lints.mjs';
import { compareRosters } from './roster.mjs';

const cwd = process.cwd();
const at = (rel) => path.join(cwd, rel);

// Every other extension under checks/ is a self-test extension, stacked on the helper
const selftests = fs.existsSync(at('checks'))
    ? fs.readdirSync(at('checks')).filter((name) => `checks/${name}` !== HELPER && fs.existsSync(at(`checks/${name}/content.xml`))).sort().map((name) => `checks/${name}`)
    : [];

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
    const checks = [];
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
// The three load-error lints (until x4-modkit#191), on each pass's judged layers. They run last:
// each pass ends with core's closeCatalogs(), which closes every catalog core has open.
for (const { stack, judge } of install ? passes : []) {
    const lints = await checkLoadErrorLints(install, stack, judge);
    if (lints.notChecked) {
        console.log(`load-error lints: couldn't check ${judge.join(', ')}: ${lints.notChecked}`);
        results.push('not-checked');
        continue;
    }
    for (const line of lints.notes) console.log(`ok  ${judge.join(', ')}: ${line}`);
    for (const line of lints.bad) console.log(`BAD ${line}`);
    bad += lints.bad.length;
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
