// The content ids and repo folders the tools share: Head Hunter's id, the patch's and the check
// helper's ids and folders (each folder named after its id, relative to the repo root), the layers
// every self-test run judges besides the patch and the helper (JUDGED_IDS), the patch-off run's
// stub patch and patch-fix list (PATCH_OFF_DIR, PATCH_FIX_IDS), and selftestDirs, which finds the
// self-test extensions' folders.
import fs from 'node:fs';
import path from 'node:path';

export const HH_ID = 'ws_2992233767';
export const PATCH_ID = 'hh_swi_patch';
export const HELPER_ID = 'hh_swi_checks';
export const PATCH_DIR = `patch/${PATCH_ID}`;
export const HELPER_DIR = `checks/${HELPER_ID}`;

// The layers npm run selftest passes to x4-mod-runner's --judge (spec #60): Head Hunter, whose
// files the patch changes, and the patch itself, so their log lines fail a run whatever the mod
// under test is (the patch-off run's stub included)
export const JUDGED_IDS = [HH_ID, PATCH_ID];

// The patch-off run (spec #60, npm run selftest:patch-off): the universe tier with X4_MOD_PATH on
// a stub patch, PATCH_OFF_DIR (the patch's content.xml id and dependencies, no diffs), so the
// helper's required dependency on the patch still resolves. Inside a dot-folder, so core's mod
// discovery (which skips dot-folders) never takes it for a mod candidate.
export const PATCH_OFF_DIR = `tools/patch-off/.stub/${PATCH_ID}`;

// The patch-fix list: the tests the patch-off run must see FAIL (a PASS, SKIP or no verdict counts
// against it), the rows of docs/verification.md's self-test table with a seen-to-fail result.
// Other tests aren't judged in that run: without the patch much of Head Hunter is dead on SWI.
// r19-no-hq is a patch-fix test too, but showcase only (the universe's HQs are real), so the
// universe run can't see it; it isn't listed.
export const PATCH_FIX_IDS = [
    'r19p-destroyed', 'r19p-changed-owner', 'r19p-bailed', 'rfix',
    'r15a', 'r15b', 'r8a', 'r8b',
    'r6-10-baddie-victims', 'r9-classic-baddies', 'r9-option-text',
    'r19-roster', 'r19-lost-sector',
    'r22a', 'r22b', 'r22c', 'r22d',
    'r23-1', 'r23-2', 'r23-3',
];

// The self-test extensions: every folder under checks/ with a content.xml except the check
// helper's, as repo-relative folders (checks/<id>), sorted; none when checks/ is missing
export const selftestDirs = (repo) => {
    const checks = path.join(repo, 'checks');
    if (!fs.existsSync(checks)) return [];
    return fs
        .readdirSync(checks)
        .filter((name) => name !== HELPER_ID && fs.existsSync(path.join(checks, name, 'content.xml')))
        .sort()
        .map((name) => `checks/${name}`);
};
