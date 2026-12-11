// The content ids and repo folders the tools share: Head Hunter's id, the patch's and the check
// helper's ids and folders (each folder named after its id, relative to the repo root), and
// selftestDirs, which finds the self-test extensions' folders.
import fs from 'node:fs';
import path from 'node:path';

export const HH_ID = 'ws_2992233767';
export const PATCH_ID = 'hh_swi_patch';
export const HELPER_ID = 'hh_swi_checks';
export const PATCH_DIR = `patch/${PATCH_ID}`;
export const HELPER_DIR = `checks/${HELPER_ID}`;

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
