// One x4-modkit copy (#96). x4-mod-runner pins x4-modkit exactly, and npm run check runs on the
// repo's own x4-modkit: the two must be the same core, or a bump of one package silently moves
// the check onto another core (1.4.0's runner lifted the check off 1.3.0 in #89).
import fs from 'node:fs';
import path from 'node:path';

const FIX = 'bump x4-modkit and x4-mod-runner together, to the core the runner pins';

const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

// The problem with root's node_modules as a sentence, or null when there is one core and it is
// the one x4-mod-runner wants
export function checkOneCore(root) {
    const modules = path.join(root, 'node_modules');
    const core = readJson(path.join(modules, 'x4-modkit', 'package.json')).version;
    const wants = readJson(path.join(modules, 'x4-mod-runner', 'package.json')).dependencies['x4-modkit'];
    const nestedFile = path.join(modules, 'x4-mod-runner', 'node_modules', 'x4-modkit', 'package.json');
    if (fs.existsSync(nestedFile)) {
        const nested = readJson(nestedFile).version;
        return `node_modules/x4-mod-runner/node_modules/x4-modkit is a second core (${nested}) beside the check's (${core}): ${FIX}`;
    }
    if (!satisfies(core, wants)) {
        return `x4-modkit ${core} doesn't satisfy x4-mod-runner's x4-modkit ${wants}: ${FIX}`;
    }
    return null;
}

// Whether version satisfies range, for the ranges a runner's package.json uses: an exact
// version, ^x.y.z or ~x.y.z (npm's meaning; no prerelease versions). Any other range throws.
function satisfies(version, range) {
    const parse = (v) => {
        const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(v);
        if (!m) throw new Error(`one-core: can't read version or range "${v}"`);
        return m.slice(1).map(Number);
    };
    const op = /^[\^~]/.test(range) ? range[0] : '';
    const [a, b, c] = parse(version);
    const [x, y, z] = parse(range.slice(op.length));
    const atLeast = a > x || (a === x && (b > y || (b === y && c >= z)));
    if (op === '') return a === x && b === y && c === z;
    if (op === '~') return atLeast && a === x && b === y;
    // ^: the leftmost non-zero part stays
    if (x > 0) return atLeast && a === x;
    if (y > 0) return atLeast && a === 0 && b === y;
    return a === 0 && b === 0 && c === z;
}
