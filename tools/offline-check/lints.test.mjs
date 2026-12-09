// Tests for the three load-error lints in npm run check (until x4-modkit#191 ships them in core),
// spawned as a user runs it, in a fixture repo over a fixture install from x4-modkit/testing.
// One hand-written failing fixture per lint; every file is hand-written, never Head Hunter's.
// Run: node --test tools/offline-check/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { contentXml, diff, fakeInstall, layer } from 'x4-modkit/testing';

const cli = path.join(path.dirname(new URL(import.meta.url).pathname), 'cli.mjs');

const HH = 'ws_2992233767';
const SWI = 'SW Interworlds';
const NUKES = 'ws_2042901274';
const HUNTED = 'extensions/chillheadhunter/md/headhunterhunted.xml';

// Head Hunter's hunted script as the fixtures have it: one event cue with one action
const hhHunted = `<mdscript name="HeadHunterHunted"><cues><cue name="Spawn"><conditions><event_cue_signalled/></conditions><actions><set_value name="$size" exact="1"/></actions></cue></cues></mdscript>`;

const install = () =>
    fakeInstall({
        vanilla: layer({ catalogs: [{ 'libraries/equipmentmods.xml': '<equipmentmods/>' }] }),
        extensions: {
            chillheadhunter: layer({ content: contentXml({ id: HH }), loose: { 'md/headhunterhunted.xml': hhHunted } }),
            starwarsmod_m1: layer({ content: contentXml({ id: SWI }) }),
            sn_mod_support_apis: layer({ content: contentXml({ id: NUKES }) }),
        },
    });

const content = (id, deps) =>
    `<content id="${id}" version="1" enabled="0">${deps.map(([dep, optional]) => `<dependency id="${dep}"${optional ? ' optional="true"' : ''}/>`).join('')}</content>`;

// The patch's own MD script and text, which the lints read, with the given lines in them
const patchMd = (actions) => `<mdscript name="HH_SWI_Patch"><cues><cue name="Init"><conditions><event_cue_signalled/></conditions><actions>${actions}</actions></cue></cues></mdscript>`;
const patchText = (text) => `<language id="44"><page id="8008575"><t id="1">${text}</t></page></language>`;

const temps = [];
process.on('exit', () => temps.forEach((dir) => fs.rmSync(dir, { recursive: true, force: true })));
const tempDir = (prefix) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
    temps.push(dir);
    return dir;
};

// A fixture repo: the patch and the check helper as they ship (off, requiring what they load
// after), strict if on, a clean patch MD script and text, and the given files over them
function repo(files = {}) {
    const root = tempDir('hh-lints-repo-');
    const all = {
        'x4-allowlist.json': JSON.stringify({ strictIf: true, entries: [] }),
        'patch/hh_swi_patch/content.xml': content('hh_swi_patch', [[HH], [SWI], [NUKES, true]]),
        'checks/hh_swi_checks/content.xml': content('hh_swi_checks', [['hh_swi_patch'], [HH], [NUKES]]),
        'patch/hh_swi_patch/md/hh_swi_patch.xml': patchMd('<set_value name="$cr" exact="(($p.$reward)Cr).formatted.default"/>'),
        'patch/hh_swi_patch/t/0001-l044.xml': patchText('Loaded \\(all of it\\)'),
        ...files,
    };
    for (const [rel, text] of Object.entries(all)) {
        fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
        fs.writeFileSync(path.join(root, rel), text);
    }
    return root;
}

function run(cwd, x4) {
    const empty = tempDir('hh-lints-home-');
    const env = { ...process.env, HOME: empty, XDG_CONFIG_HOME: empty, X4_PATH: x4.path };
    for (const key of ['X4_MOD_PATH', 'X4_LOG', 'NODE_TEST_CONTEXT']) delete env[key];
    return new Promise((resolve) => {
        const child = spawn(process.execPath, [cli], { cwd, env });
        let out = '';
        child.stdout.on('data', (d) => (out += d));
        child.stderr.on('data', (d) => (out += d));
        child.on('close', (code) => resolve({ code, out }));
    });
}

test('passes a patch whose unit-value lookups, text parentheses and cues keep to the three lints', async () => {
    await using x4 = await install();
    const r = await run(repo(), x4);
    assert.equal(r.code, 0, r.out);
    assert.doesNotMatch(r.out, /^BAD /m);
});

// X4 refuses "($x)Cr.formatted" at load (showcase run 9's parse error in the helper): it wants
// "(($x)Cr).formatted". Quoted strings don't count.
test('fails a property lookup straight on a unit value, naming the file and line', async () => {
    await using x4 = await install();
    const r = await run(repo({ 'patch/hh_swi_patch/md/hh_swi_patch.xml': patchMd(`\n<set_value name="$ok" exact="'(x)s.y'"/>\n<set_value name="$bad" exact="($p.$reward)Cr.formatted.default"/>`) }), x4);
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /^BAD hh_swi_patch: md\/hh_swi_patch\.xml:3: a property lookup on a numeric unit expression needs parentheses: \(\$p\.\$reward\)Cr\.formatted\.default$/m);
    assert.doesNotMatch(r.out, /\(x\)s\.y/);
});

// X4's text files read "(...)" as a comment and drop it (showcase run 9: line 112 lost its
// parenthesis); the game's own files write \( and \).
test('fails an unescaped parenthesis in a <t>, naming its page and id', async () => {
    await using x4 = await install();
    const r = await run(repo({ 'patch/hh_swi_patch/t/0001-l044.xml': patchText('Half \\(open)') }), x4);
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /^BAD hh_swi_patch: t\/0001-l044\.xml:1: t 8008575\/1 has an unescaped parenthesis \(X4 drops "\(\.\.\.\)" as a comment; write \\\( and \\\)\): Half \\\(open\)$/m);
});

// X4 refuses a cue whose conditions are all non-event ones unless it is checked by time or
// once: "Found non-event condition 'check_value', event condition required" (showcase runs 9
// and 10). Read on Head Hunter's script as the patch leaves it.
test('fails a cue the patch adds to Head Hunter with only non-event conditions, and passes one checked by time', async () => {
    await using x4 = await install();
    const cue = (attrs) => diff({ op: 'add', sel: '/mdscript/cues', content: `<cue name="Polled"${attrs}><conditions><check_value value="$hit"/></conditions></cue>` });
    const bad = await run(repo({ [`patch/hh_swi_patch/${HUNTED}`]: cue('') }), x4);
    assert.equal(bad.code, 1, bad.out);
    assert.match(bad.out, /^BAD hh_swi_patch: extensions\/chillheadhunter\/md\/headhunterhunted\.xml:3: cue Polled has only non-event conditions: give it checkinterval, checktime or onfail \(X4: event condition required\)$/m);
    const ok = await run(repo({ [`patch/hh_swi_patch/${HUNTED}`]: cue(' checkinterval="1s"') }), x4);
    assert.equal(ok.code, 0, ok.out);
});
