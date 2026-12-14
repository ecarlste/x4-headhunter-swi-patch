#!/usr/bin/env node
// The real-install key (#90): a fingerprint of everything the real-install check
// (tools/offline-check/repo.test.mjs, which runs npm run check) reads. .githooks/pre-push records
// it after a green npm test and skips the real check while it matches, so a push that changes
// none of these (docs, the other tests, the self-test runner) takes seconds.
// A missed input would let a broken patch through, so the list errs wide: an extra input only
// costs a slow push.
// - the repo, from the working tree (the hook checks the working tree): REPO_INPUTS, by content;
// - core's config as the check sees it: X4_PATH and X4_MOD_PATH, and the mod candidates and test
//   extensions core's discovery finds (a second content.xml in the repo changes the stack), with
//   the contents of any of those folders outside REPO_INPUTS;
// - the install: every file in it (vanilla's catalogs and loose files, Head Hunter, SWI, the DLCs,
//   SirNukes under extensions/), by path, size and mtime, and each content.xml by content;
// - the node that runs the check.
// Run in the repo root: node tools/hooks/real-install-key.mjs   (prints the key)
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { resolveConfig } from 'x4-modkit';

// The repo paths the check reads or runs: the extensions it checks, the allowlist, the pinned
// x4-modkit and x4-mod-runner (whose harness joins the references check) as locked and as
// installed, the npm scripts, the check's code (cli.mjs and what it imports, repo.test.mjs), and
// the hook and this key themselves
export const REPO_INPUTS = [
    'patch',
    'checks',
    'x4-allowlist.json',
    'package.json',
    'package-lock.json',
    'node_modules/.package-lock.json',
    'tools/offline-check',
    'tools/ids.mjs',
    'tools/runner/x4-mod-runner.mjs',
    'tools/hooks/real-install-key.mjs',
    '.githooks/pre-push',
];

// Every file under root (or root itself), sorted, as [path relative to base, stat]
function walk(root, base) {
    let st;
    try {
        st = fs.statSync(root);
    } catch {
        return [];
    }
    if (!st.isDirectory()) return [[path.relative(base, root), st]];
    return fs.readdirSync(root).sort().flatMap((name) => walk(path.join(root, name), base));
}

export function realInstallKey(repo) {
    const hash = crypto.createHash('sha256');
    const add = (...parts) => hash.update(parts.join('\0') + '\n');
    add('node', process.version);

    // every file under dir, by content, its path relative to the repo (absolute outside it)
    const hashFiles = (dir) => {
        const files = walk(dir, repo);
        if (!files.length) add('missing', path.relative(repo, dir));
        for (const [rel] of files) add('repo', rel, crypto.createHash('sha256').update(fs.readFileSync(path.resolve(repo, rel))).digest('hex'));
    };
    for (const input of REPO_INPUTS) hashFiles(path.join(repo, input));

    const config = resolveConfig(repo);
    const local = (p) => (p ? path.relative(repo, p) : '');
    add('X4_PATH', config.keys.X4_PATH?.value ?? '');
    add('X4_MOD_PATH', local(config.keys.X4_MOD_PATH?.value));
    add('mods', ...config.modCandidates.map(local).sort());
    add('tests', ...config.testExtensions.map(local).sort());
    // a discovered folder outside REPO_INPUTS (X4_MOD_PATH set elsewhere, a new test extension) is
    // read by the check too, so its contents count
    for (const dir of new Set([config.keys.X4_MOD_PATH?.value, ...config.modCandidates.map(path.dirname), ...config.testExtensions].filter(Boolean))) {
        if (REPO_INPUTS.some((input) => !path.relative(path.join(repo, input), dir).startsWith('..'))) continue;
        hashFiles(dir);
    }

    const install = config.keys.X4_PATH?.value;
    for (const [rel, st] of install ? walk(install, install) : []) {
        add('install', rel, st.size, st.mtimeMs);
        if (path.basename(rel) === 'content.xml') add('content', rel, fs.readFileSync(path.join(install, rel), 'utf8'));
    }
    return hash.digest('hex');
}

if (process.argv[1] && import.meta.filename === fs.realpathSync(process.argv[1])) console.log(realInstallKey(process.cwd()));
