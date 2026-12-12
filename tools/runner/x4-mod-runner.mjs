// x4-mod-runner's package as the repo's tools reach into it (spec #60). The package exports no
// entry point or module, so its bin, its tests.xml reader, its harness extension and its schemas
// are found from its folder, resolved once here.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// The installed package's folder (node_modules/x4-mod-runner)
export const RUNNER_DIR = path.dirname(fileURLToPath(import.meta.resolve('x4-mod-runner/package.json')));

// The harness: the runner's extension (x4modkit_harness) it deploys for a self-test run, which
// the check helper's tests talk to (md.X4Modkit_Harness)
export const HARNESS_DIR = path.join(RUNNER_DIR, 'harness', 'x4modkit_harness');

// The runner's bin, from its package.json; X4_MOD_RUNNER_BIN overrides it (the tests use a fake one)
export function runnerBin() {
    if (process.env.X4_MOD_RUNNER_BIN) return process.env.X4_MOD_RUNNER_BIN;
    const { bin } = JSON.parse(fs.readFileSync(path.join(RUNNER_DIR, 'package.json'), 'utf8'));
    return path.join(RUNNER_DIR, typeof bin === 'string' ? bin : bin['x4-mod-runner']);
}

// The runner's own tests.xml reader on file: { plan: { tiers, marker, tests }, problems }, the
// same check `x4-mod-runner preflight` makes, without the game lock or an install
export async function readTestsXml(file) {
    const { readTestsXml: read } = await import(pathToFileURL(path.join(RUNNER_DIR, 'dist', 'tests-xml.js')).href);
    return read(file);
}
