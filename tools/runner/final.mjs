#!/usr/bin/env node
// npm run selftest:final: the final verification (spec #60, was #53's --final). Runs the showcase,
// universe and real tiers in that order through the selftest wrapper (tools/runner/selftest.mjs),
// each a whole tier on this checkout's patch, and stops at the first that fails, so a showcase
// failure doesn't cost a universe load. Other runner flags (--json, --junit ...) pass through to
// every tier; --tier and --only are refused (exit 2), since a final verification is the three
// whole tiers. Exits 0 when all three pass, else with the failing tier's code (1 tests or the log
// failed, 2 couldn't run).
// Run: node tools/runner/final.mjs [runner flags]   (npm run selftest:final)
import { spawnSync } from 'node:child_process';
import path from 'node:path';

const TIERS = ['showcase', 'universe', 'real'];
const args = process.argv.slice(2);

if (args.some((a) => /^--(tier|only)(=|$)/.test(a))) {
    console.error('selftest:final runs the three whole tiers: use npm run selftest -- --tier <tier> [--only=<id>,...] for one tier or a few tests');
    process.exit(2);
}

for (const tier of TIERS) {
    const r = spawnSync(process.execPath, [path.join(import.meta.dirname, 'selftest.mjs'), '--tier', tier, ...args], { stdio: 'inherit' });
    if (r.signal) process.kill(process.pid, r.signal);
    const code = r.error ? 2 : (r.status ?? 2);
    if (code !== 0) {
        console.error(`selftest:final: the ${tier} tier failed (exit ${code}); ${TIERS.slice(TIERS.indexOf(tier) + 1).join(' and ') || 'no tier'} not run`);
        process.exit(code);
    }
}
console.error(`selftest:final: ${TIERS.join(', ')} passed`);
