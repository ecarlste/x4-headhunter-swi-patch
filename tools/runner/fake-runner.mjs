// A fake x4-mod-runner bin for the runner wrappers' tests (spec #60): no game, no install. Each
// start appends what it was started with (arguments, working folder, X4_MOD_PATH) to calls(),
// prints the run record it is given for its tier on stdout (as `run --json` does), and exits with
// the code it is given for its tier (0 by default).
//   const fake = fakeRunner({ exits: { universe: 1 }, records: { universe: summary } });
//   spawn the wrapper with X4_MOD_RUNNER_BIN=fake.bin, then read fake.calls()
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const SCRIPT = `import fs from 'node:fs';
import path from 'node:path';
const dir = import.meta.dirname;
const args = process.argv.slice(2);
const tier = args[args.indexOf('--tier') + 1];
fs.appendFileSync(path.join(dir, 'calls.jsonl'), JSON.stringify({ args, cwd: process.cwd(), modPath: process.env.X4_MOD_PATH ?? null }) + '\\n');
const { exits, records } = JSON.parse(fs.readFileSync(path.join(dir, 'plan.json'), 'utf8'));
if (records[tier] !== undefined) process.stdout.write(JSON.stringify(records[tier]) + '\\n');
process.exit(exits[tier] ?? 0);
`;

export function fakeRunner({ exits = {}, records = {} } = {}) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hh-fake-runner-'));
    const bin = path.join(dir, 'bin.mjs');
    fs.writeFileSync(bin, SCRIPT);
    fs.writeFileSync(path.join(dir, 'plan.json'), JSON.stringify({ exits, records }));
    const calls = () => {
        const file = path.join(dir, 'calls.jsonl');
        if (!fs.existsSync(file)) return [];
        return fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line));
    };
    return { bin, calls, remove: () => fs.rmSync(dir, { recursive: true, force: true }) };
}
