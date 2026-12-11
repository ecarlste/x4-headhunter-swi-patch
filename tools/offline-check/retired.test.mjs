// The move onto x4-modkit (spec #58, then 1.3.0 in #71) left nothing of the old checker behind:
// no file names the retired path settings or the deleted modules (lints.mjs went when core's
// layer-files check took its three rules), and the dev dependencies are x4-modkit plus at most
// one XML library, with the reason it stays written next to it in package.json.
// The ADRs are a record of what was decided, so they may name what was retired.
// Run: node --test tools/offline-check/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const REPO = path.resolve(import.meta.dirname, '../..');
const SELF = path.relative(REPO, import.meta.filename);

// The repo's own text files: the tools, the docs, the hook and the root files
function files(rel = '') {
    const out = [];
    for (const entry of fs.readdirSync(path.join(REPO, rel), { withFileTypes: true })) {
        const child = path.join(rel, entry.name);
        if (entry.isDirectory()) {
            if (!['node_modules', '.git', '.scratch', '.claude', 'adr'].includes(entry.name)) out.push(...files(child));
        } else if (/\.(mjs|js|sh|md|json|xml|lua)$|^pre-commit$/.test(entry.name) && entry.name !== 'package-lock.json') out.push(child);
    }
    return out;
}

test('no file names a retired path setting or a deleted module of the old checker', () => {
    const retired = /\b(HH_PATH|SWI_PATH|X4_XSD_PATH|DEFAULT_EXTENSIONS)\b|paths\.mjs|temp-tree|known-harmless\.json|lints\.mjs|checkLoadErrorLints/;
    const hits = files()
        .filter((rel) => rel !== SELF)
        .flatMap((rel) => fs.readFileSync(path.join(REPO, rel), 'utf8').split('\n').map((line, i) => [rel, i + 1, line]))
        .filter(([, , line]) => retired.test(line))
        .map(([rel, n, line]) => `${rel}:${n}: ${line.trim()}`);
    assert.deepEqual(hits, []);
    for (const rel of ['tools/offline-check/paths.mjs', 'tools/offline-check/temp-tree.mjs', 'tools/offline-check/lints.mjs']) assert.ok(!fs.existsSync(path.join(REPO, rel)), `${rel} is still there`);
});

test('the dev dependencies are x4-modkit plus at most one XML library, with its reason next to it', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(REPO, 'package.json'), 'utf8'));
    const deps = Object.keys(pkg.devDependencies ?? {});
    assert.ok(deps.includes('x4-modkit'));
    const xml = deps.filter((name) => name !== 'x4-modkit');
    assert.ok(xml.length <= 1, `more than x4-modkit and one XML library: ${xml.join(', ')}`);
    assert.ok(xml.every((name) => ['@xmldom/xmldom', 'saxes', 'xpath'].includes(name)), `not an XML library: ${xml.join(', ')}`);
    for (const name of xml) assert.match(pkg['//devDependencies']?.[name] ?? '', /\w+ .*\w+ .*\w+/, `${name} has no reason in package.json's "//devDependencies"`);
});
