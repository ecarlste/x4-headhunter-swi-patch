// Tests for tools/play/play.sh, the 90000401 play setup, run against temp dirs only:
// a fake install, a fake profile root and a stub in place of the game. Run: node --test tools/play/
import { suite, test as nodeTest } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const here = path.dirname(new URL(import.meta.url).pathname);
const script = path.join(here, 'play.sh');

// The script takes the shared game lock with A Pirate's Life's tools/game-lock.sh, from that
// repo's checkout (the same default as play.sh); without it, every test here is skipped
const gameLockSh = process.env.GAME_LOCK_SH || path.join(os.homedir(), 'workspace/x4-pirates-life-mod/tools/game-lock.sh');
const skip = !fs.existsSync(gameLockSh) &&
    `A Pirate's Life's game-lock script not found at ${gameLockSh}: clone that repo there or set GAME_LOCK_SH (see docs/play-setup.md)`;
// Each test runs play.sh in its own temp folders (its own install, so its own game lock), so they
// run concurrently: test() queues it, and the suite at the end of the file runs the queue. A test
// queued after that suite would never run, so test() refuses one
const tests = [];
let queueRun = false;
const test = (name, fn) => {
    if (queueRun) throw new Error(`test "${name}" comes after the suite at the end of play.test.mjs: move it above`);
    tests.push([name, fn]);
};

// A fake world: install with extensions, profile root with 90000401 and the other profiles
function world({ extensions = defaultExtensions(), profileConfig = defaultConfig() } = {}) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hh-play-'));
    const x4 = path.join(root, 'X4 Foundations - 8.00');
    const profiles = path.join(root, 'Egosoft', 'X4');
    for (const [folder, contentTag] of Object.entries(extensions)) {
        const dir = path.join(x4, 'extensions', folder);
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, 'content.xml'), `<?xml version="1.0" encoding="utf-8"?>\n${contentTag}\n</content>\n`);
    }
    const profile = path.join(profiles, '90000401');
    fs.mkdirSync(path.join(profile, 'extensions'), { recursive: true });
    if (profileConfig !== null) fs.writeFileSync(path.join(profile, 'config.xml'), profileConfig);
    for (const other of ['90000201', '90000301']) {
        fs.mkdirSync(path.join(profiles, other), { recursive: true });
        fs.writeFileSync(path.join(profiles, other, 'content.xml'), '<content/>\n');
    }
    fs.writeFileSync(path.join(profiles, 'content.xml'), '<content/>\n');
    fs.writeFileSync(path.join(profiles, 'config.xml'), '<root>\n  <uisafemode>true</uisafemode>\n</root>\n');
    // The stub game: records its args and whether the lock was held while it ran
    const stub = path.join(root, 'stub-game.sh');
    fs.writeFileSync(stub, `#!/usr/bin/env bash
printf '%s\\n' "$@" > "${root}/game-args"
[ -e "${x4}/game.lock" ] && cp "${x4}/game.lock" "${root}/lock-during-game"
pwd > "${root}/game-cwd"
exit \${STUB_EXIT:-0}
`, { mode: 0o755 });
    return { root, x4, profiles, profile, stub };
}

function defaultExtensions() {
    return {
        starwarsmod_m1: '<content id="SW Interworlds" name="SW Interworlds" enabled="0">',
        chillheadhunter: '<content id="ws_2992233767" name="Head Hunter" save="0" enabled="0" sync="false">',
        sn_mod_support_apis: '<content\n  id="ws_2042901274"\n  name="Mod Support APIs"\n  enabled="0">',
        hh_swi_patch: '<content id="hh_swi_patch" name="Head Hunter on SWI patch" save="0" enabled="0">',
        hh_swi_checks: '<content id="hh_swi_checks" name="Head Hunter on SWI check helper" save="0" enabled="0">',
        hh_swi_selftest_showcase: '<content id="hh_swi_selftest_showcase" name="x" save="0" enabled="0">',
        hh_swi_selftest_universe: '<content id="hh_swi_selftest_universe" name="x" save="0" enabled="0">',
        hh_swi_selftest_real_timings: '<content id="hh_swi_selftest_real_timings" name="x" save="0" enabled="0">',
        apirateslife: '<content id="apirateslife" name="A Pirate\'s Life" version="100">',
        starwars_rsp: '<content id="Reaper\'s Ship Pack (SWI)" enabled="0">',
        mycu_equipment_tooltips: '<content id="EquipmentTooltips">',
        ego_dlc_boron: '<content id="ego_dlc_boron" version="800">',
    };
}

function defaultConfig() {
    return '<?xml version="1.0" encoding="UTF-8"?>\n<root>\n  <fullscreen>false</fullscreen>\n  <uisafemode>true</uisafemode>\n  <gamespeed>0.5</gamespeed>\n</root>\n';
}

// A self-test run checks on the stub game every 50 ms here, not every second as for the real game.
// The child drops every GIT_* variable: under the pre-commit hook they would point game-lock.sh's
// git at this repo's commit (docs/agents/building.md, "The guardrail hooks")
const cleanEnv = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
function run(w, args = [], env = {}) {
    const child = spawn('bash', [script, ...args], {
        env: {
            ...cleanEnv,
            X4_PATH: w.x4,
            X4_PROFILE_ROOT: w.profiles,
            X4_LAUNCH: w.stub,
            X4_GAME_LOCK_WAIT: '0',
            HH_SELFTEST_POLL: '0.05',
            ...env,
        },
    });
    let out = '';
    let err = '';
    child.stdout.setEncoding('utf8').on('data', (d) => { out += d; });
    child.stderr.setEncoding('utf8').on('data', (d) => { err += d; });
    return new Promise((resolve, reject) => {
        child.on('error', reject);
        child.on('close', (code) => resolve({ code, out, err }));
    });
}

const read = (p) => fs.readFileSync(p, 'utf8');
const launched = (w) => fs.existsSync(path.join(w.root, 'game-args'));

test('refuses to launch while a leftover swibh_tests extension is in the install', async () => {
    const w = world();
    fs.mkdirSync(path.join(w.x4, 'extensions', 'swibh_tests'));
    const r = await run(w);
    assert.notEqual(r.code, 0);
    assert.match(r.err, /swibh_tests/);
    assert.equal(launched(w), false);
});

test("writes the profile's content.xml: the play mods on, the other mods off, by id", async () => {
    const w = world();
    const r = await run(w);
    assert.equal(r.code, 0, r.err);
    assert.equal(read(path.join(w.profile, 'content.xml')), `<?xml version="1.0" encoding="utf-8"?>
<content>
  <extension id="SW Interworlds" enabled="true" />
  <extension id="ws_2992233767" enabled="true" />
  <extension id="ws_2042901274" enabled="true" />
  <extension id="hh_swi_patch" enabled="true" />
  <extension id="apirateslife" enabled="false" />
  <extension id="Reaper's Ship Pack (SWI)" enabled="false" />
  <extension id="EquipmentTooltips" enabled="false" />
  <extension id="hh_swi_checks" enabled="false" />
  <extension id="hh_swi_selftest_showcase" enabled="false" />
  <extension id="hh_swi_selftest_universe" enabled="false" />
  <extension id="hh_swi_selftest_real_timings" enabled="false" />
</content>
`);
});

test('with --checks, switches the check helper on as well', async () => {
    const w = world();
    const r = await run(w, ['--checks']);
    assert.equal(r.code, 0, r.err);
    assert.equal(read(path.join(w.profile, 'content.xml')), `<?xml version="1.0" encoding="utf-8"?>
<content>
  <extension id="SW Interworlds" enabled="true" />
  <extension id="ws_2992233767" enabled="true" />
  <extension id="ws_2042901274" enabled="true" />
  <extension id="hh_swi_patch" enabled="true" />
  <extension id="hh_swi_checks" enabled="true" />
  <extension id="apirateslife" enabled="false" />
  <extension id="Reaper's Ship Pack (SWI)" enabled="false" />
  <extension id="EquipmentTooltips" enabled="false" />
  <extension id="hh_swi_selftest_showcase" enabled="false" />
  <extension id="hh_swi_selftest_universe" enabled="false" />
  <extension id="hh_swi_selftest_real_timings" enabled="false" />
</content>
`);
    assert.match(r.err, /check helper hh_swi_checks on/);
});

// A self-test run (spec #42): exactly one of the two self-test gamestarts on, with the helper
for (const [args, on, off] of [
    [['--checks', '--selftest'], 'hh_swi_selftest_showcase', 'hh_swi_selftest_universe'],
    [['--checks', '--selftest=universe'], 'hh_swi_selftest_universe', 'hh_swi_selftest_showcase'],
    [['--selftest=showcase'], 'hh_swi_selftest_showcase', 'hh_swi_selftest_universe'],
]) {
    test(`with ${args.join(' ')}, switches on the helper and ${on} only`, async () => {
        const w = world();
        const r = await run(w, args);
        assert.equal(r.code, 0, r.err);
        const content = read(path.join(w.profile, 'content.xml'));
        assert.match(content, /<extension id="hh_swi_checks" enabled="true" \/>/);
        assert.match(content, new RegExp(`<extension id="${on}" enabled="true" />`));
        assert.match(content, new RegExp(`<extension id="${off}" enabled="false" />`));
        assert.match(r.err, new RegExp(`self-test run: ${on} on`));
    });
}

// The full pass (#30): a self-test run with the helper's timing overrides off
for (const args of [['--selftest=universe', '--real-timings'], ['--real-timings', '--selftest']]) {
    test(`with ${args.join(' ')}, also switches on hh_swi_selftest_real_timings`, async () => {
        const w = world();
        const r = await run(w, args);
        assert.equal(r.code, 0, r.err);
        assert.match(read(path.join(w.profile, 'content.xml')), /<extension id="hh_swi_selftest_real_timings" enabled="true" \/>/);
        assert.match(r.err, /real timings: hh_swi_selftest_real_timings on/);
    });
}

test('a self-test run without --real-timings keeps hh_swi_selftest_real_timings off', async () => {
    const w = world();
    const r = await run(w, ['--selftest=universe']);
    assert.equal(r.code, 0, r.err);
    assert.match(read(path.join(w.profile, 'content.xml')), /<extension id="hh_swi_selftest_real_timings" enabled="false" \/>/);
});

test('refuses --real-timings without --selftest, without touching anything', async () => {
    for (const args of [['--real-timings'], ['--checks', '--real-timings']]) {
        const w = world();
        const r = await run(w, args);
        assert.notEqual(r.code, 0);
        assert.match(r.err, /--real-timings/);
        assert.equal(launched(w), false);
        assert.equal(fs.existsSync(path.join(w.profile, 'content.xml')), false);
    }
});

test('refuses --real-timings while hh_swi_selftest_real_timings is not installed', async () => {
    const ext = defaultExtensions();
    delete ext.hh_swi_selftest_real_timings;
    const w = world({ extensions: ext });
    const r = await run(w, ['--selftest=universe', '--real-timings']);
    assert.notEqual(r.code, 0);
    assert.match(r.err, /hh_swi_selftest_real_timings/);
    assert.equal(launched(w), false);
});

// Head Hunter's own timings make a run hours long: its default limit is longer
for (const [args, limit] of [[['--selftest'], 5400], [['--selftest=universe'], 7200], [['--selftest', '--real-timings'], 43200], [['--selftest=universe', '--real-timings'], 43200]]) {
    test(`with ${args.join(' ')}, X4 is killed past ${limit} s by default`, async () => {
        const w = world();
        const r = await run(w, args);
        assert.equal(r.code, 0, r.err);
        assert.match(r.err, new RegExp(`X4 is killed if it runs past ${limit} s`));
    });
}

test('refuses an unknown self-test run without touching anything', async () => {
    const w = world();
    const r = await run(w, ['--selftest=galaxy']);
    assert.notEqual(r.code, 0);
    assert.match(r.err, /--selftest=galaxy/);
    assert.equal(launched(w), false);
    assert.equal(fs.existsSync(path.join(w.profile, 'content.xml')), false);
});

test('refuses a self-test poll interval or limit that is not a positive number, without touching anything', async () => {
    for (const env of [{ HH_SELFTEST_POLL: '0' }, { HH_SELFTEST_POLL: 'fast' }, { HH_SELFTEST_POLL: '-1' }, { HH_SELFTEST_POLL: '.5' },
        { HH_SELFTEST_LIMIT: '1.5' }, { HH_SELFTEST_LIMIT: '0' }, { HH_SELFTEST_LIMIT: '010' }]) {
        const w = world();
        const r = await run(w, ['--selftest'], env);
        const [name] = Object.keys(env);
        assert.notEqual(r.code, 0, `${name}=${env[name]}`);
        assert.match(r.err, new RegExp(name));
        assert.equal(launched(w), false);
        assert.equal(fs.existsSync(path.join(w.profile, 'content.xml')), false);
    }
});

test("refuses --selftest while that run's extension is not installed", async () => {
    const ext = defaultExtensions();
    delete ext.hh_swi_selftest_universe;
    const w = world({ extensions: ext });
    const r = await run(w, ['--selftest=universe']);
    assert.notEqual(r.code, 0);
    assert.match(r.err, /hh_swi_selftest_universe/);
    assert.equal(launched(w), false);
});

// The stub game for a run that never quits by itself: it sleeps until killed. The kill command
// stands in for taskkill.exe and records that it ran.
function hangingGame(w) {
    const stub = path.join(w.root, 'hanging-game.sh');
    fs.writeFileSync(stub, `#!/usr/bin/env bash\necho $$ > "${w.root}/game-pid"\nexec sleep 60\n`, { mode: 0o755 });
    const kill = path.join(w.root, 'kill-game.sh');
    fs.writeFileSync(kill, `#!/usr/bin/env bash\necho killed >> "${w.root}/kill-ran"\nkill "$(cat "${w.root}/game-pid")"\n`, { mode: 0o755 });
    return { X4_LAUNCH: stub, X4_KILL: kill, HH_SELFTEST_LIMIT: '1' };
}

test('kills X4 once a self-test run outlasts its limit, fails, and releases the game lock', async () => {
    const w = world();
    const started = Date.now();
    const r = await run(w, ['--selftest'], hangingGame(w));
    assert.notEqual(r.code, 0);
    assert.ok(Date.now() - started < 30000, 'it waited for the game instead of killing it');
    assert.ok(Date.now() - started >= 1000, 'it killed the game before the limit');
    assert.match(r.err, /self-test run outlasted its limit of 1 s: X4 killed/);
    assert.equal(read(path.join(w.root, 'kill-ran')), 'killed\n');
    assert.equal(fs.existsSync(path.join(w.x4, 'game.lock')), false);
});

test('a self-test run that quits in time is not killed, and passes on the exit code', async () => {
    const w = world();
    const kill = hangingGame(w).X4_KILL;
    const r = await run(w, ['--selftest'], { X4_KILL: kill, HH_SELFTEST_LIMIT: '30' });
    assert.equal(r.code, 0, r.err);
    assert.equal(fs.existsSync(path.join(w.root, 'kill-ran')), false);
});

// The stub game writes the session's log in the profile, as X4 does with -logfile, then hangs
function loggingGame(w, lines) {
    const env = hangingGame(w);
    const log = path.join(w.profile, 'debuglog.txt');
    fs.writeFileSync(env.X4_LAUNCH, `#!/usr/bin/env bash\necho $$ > "${w.root}/game-pid"\nprintf '%s\\n' ${lines.map((l) => JSON.stringify(l)).join(' ')} > "${log}"\nexec sleep 60\n`, { mode: 0o755 });
    return { ...env, HH_SELFTEST_LIMIT: '30' };
}

// Showcase run 9: the player died mid-run, X4 started a new game and its autostart ran the whole
// queue again until the limit. A death ends the run there instead.
test('kills X4 when the player dies mid-run, and fails', async () => {
    const w = world();
    const started = Date.now();
    const r = await run(w, ['--selftest'], loggingGame(w, [
        "[Init   ] 0.00 Starting new game using gamestart 'hh_swi_selftest_showcase' in 8.00 (590967)",
        '[General] 4134.98 Game Over - Player has died (killmethod=suffocated) at 01:08:54 (4135.0s)',
    ]));
    assert.notEqual(r.code, 0);
    assert.ok(Date.now() - started < 20000, 'it waited for the limit instead');
    assert.match(r.err, /the player died during the self-test run: X4 killed/);
    assert.equal(read(path.join(w.root, 'kill-ran')), 'killed\n');
});

test('kills X4 when a second game starts mid-run, and fails', async () => {
    const w = world();
    const start = "[Init   ] 0.00 Starting new game using gamestart 'hh_swi_selftest_showcase' in 8.00 (590967)";
    const r = await run(w, ['--selftest'], loggingGame(w, [start, '[Scripts] 5.01 *** test hq-spike: start', start]));
    assert.notEqual(r.code, 0);
    assert.match(r.err, /a new game started during the self-test run: X4 killed/);
    assert.equal(read(path.join(w.root, 'kill-ran')), 'killed\n');
});

test("a dead player in an earlier session's log doesn't end the run", async () => {
    const w = world();
    const log = path.join(w.profile, 'debuglog.txt');
    fs.writeFileSync(log, '[General] 9.00 Game Over - Player has died (killmethod=suffocated)\n');
    fs.utimesSync(log, new Date(Date.now() - 60000), new Date(Date.now() - 60000));
    const env = hangingGame(w);
    // The game runs for 20 polls, each of which would end the run on that old log
    fs.writeFileSync(env.X4_LAUNCH, '#!/usr/bin/env bash\nsleep 1\n', { mode: 0o755 });
    const r = await run(w, ['--selftest'], { ...env, HH_SELFTEST_LIMIT: '30' });
    assert.equal(r.code, 0, r.err);
    assert.equal(fs.existsSync(path.join(w.root, 'kill-ran')), false);
});

test('a play session (no --selftest) is never killed', async () => {
    const w = world();
    const env = hangingGame(w);
    // The game outlasts a self-test run's limit
    fs.writeFileSync(env.X4_LAUNCH, '#!/usr/bin/env bash\nsleep 2\n', { mode: 0o755 });
    const r = await run(w, ['--checks'], { ...env, HH_SELFTEST_LIMIT: '1' });
    assert.equal(r.code, 0, r.err);
    assert.equal(fs.existsSync(path.join(w.root, 'kill-ran')), false);
});

test('without --checks, the check helper stays off even when it is not installed', async () => {
    const ext = defaultExtensions();
    delete ext.hh_swi_checks;
    const w = world({ extensions: ext });
    const r = await run(w);
    assert.equal(r.code, 0, r.err);
    assert.match(read(path.join(w.profile, 'content.xml')), /<extension id="hh_swi_checks" enabled="false" \/>/);
});

test('refuses --checks while the check helper is not installed', async () => {
    const ext = defaultExtensions();
    delete ext.hh_swi_checks;
    const w = world({ extensions: ext });
    const r = await run(w, ['--checks']);
    assert.notEqual(r.code, 0);
    assert.match(r.err, /hh_swi_checks/);
    assert.equal(launched(w), false);
});

test('refuses an unknown argument without touching anything', async () => {
    const w = world();
    const r = await run(w, ['--check']);
    assert.notEqual(r.code, 0);
    assert.match(r.err, /--check/);
    assert.equal(launched(w), false);
    assert.equal(fs.existsSync(path.join(w.profile, 'content.xml')), false);
});

test('refuses when an installed mod is in neither list, so nothing loads just by its default', async () => {
    const w = world({ extensions: { ...defaultExtensions(), newmod: '<content id="some_new_mod" enabled="1">' } });
    const r = await run(w);
    assert.notEqual(r.code, 0);
    assert.match(r.err, /some_new_mod/);
    assert.equal(launched(w), false);
    assert.equal(fs.existsSync(path.join(w.profile, 'content.xml')), false);
});

test("turns Protected UI Mode off in the profile's config.xml before launch, keeping the other settings", async () => {
    const w = world();
    const r = await run(w);
    assert.equal(r.code, 0, r.err);
    assert.equal(read(path.join(w.profile, 'config.xml')),
        defaultConfig().replace('<uisafemode>true</uisafemode>', '<uisafemode>false</uisafemode>'));
});

test('adds uisafemode to a config.xml that has none', async () => {
    const w = world({ profileConfig: '<?xml version="1.0" encoding="UTF-8"?>\n<root>\n  <gamespeed>0.5</gamespeed>\n</root>\n' });
    const r = await run(w);
    assert.equal(r.code, 0, r.err);
    assert.equal(read(path.join(w.profile, 'config.xml')),
        '<?xml version="1.0" encoding="UTF-8"?>\n<root>\n  <gamespeed>0.5</gamespeed>\n  <uisafemode>false</uisafemode>\n</root>\n');
});

test('refuses while the profile has no config.xml yet', async () => {
    const w = world({ profileConfig: null });
    const r = await run(w);
    assert.notEqual(r.code, 0);
    assert.match(r.err, /config\.xml/);
    assert.equal(launched(w), false);
});

test("refuses while the profile's own extensions folder isn't empty (it would load Head Hunter twice)", async () => {
    const w = world();
    fs.mkdirSync(path.join(w.profile, 'extensions', 'chillheadhunter'));
    const r = await run(w);
    assert.notEqual(r.code, 0);
    assert.match(r.err, /90000401.extensions/);
    assert.equal(launched(w), false);
});

test('starts the game in profile 90000401 from the install folder, holding the game lock while it runs', async () => {
    const w = world();
    const r = await run(w);
    assert.equal(r.code, 0, r.err);
    assert.deepEqual(read(path.join(w.root, 'game-args')).trim().split('\n'),
        ['-skipintro', '-debug', 'all', '-logfile', 'debuglog.txt', '-scriptlogfiles', '-personalfolderid', '90000401']);
    assert.equal(read(path.join(w.root, 'game-cwd')).trim(), w.x4);
    const lock = read(path.join(w.root, 'lock-during-game'));
    assert.match(lock, /^token=./m);
    assert.match(lock, /^what=play 90000401$/m);
});

test('releases the game lock when the game ends, and passes on its exit code', async () => {
    const w = world();
    const r = await run(w, [], { STUB_EXIT: '3' });
    assert.equal(r.code, 3);
    assert.equal(launched(w), true);
    assert.equal(fs.existsSync(path.join(w.x4, 'game.lock')), false);
});

test('waits its turn: with the lock held elsewhere it neither launches nor touches the profile', async () => {
    const w = world();
    const held = `token=someone-else\nwhat=game-test\nrepo=x4-swi-bounty-hunter\nbranch=main\npid=1\nhost=wsl\nstarted=2026-11-23T09:00:00Z\nheartbeat=0 2026-11-23T09:00:00Z\n`;
    fs.writeFileSync(path.join(w.x4, 'game.lock'), held);
    const r = await run(w);
    assert.notEqual(r.code, 0);
    assert.match(r.err, /game lock/);
    assert.equal(launched(w), false);
    assert.equal(read(path.join(w.x4, 'game.lock')), held);
    assert.equal(fs.existsSync(path.join(w.profile, 'content.xml')), false);
    assert.equal(read(path.join(w.profile, 'config.xml')), defaultConfig());
});

test("leaves swibh's, A Pirate's Life's and the root profile alone", async () => {
    const w = world();
    const r = await run(w);
    assert.equal(r.code, 0, r.err);
    for (const other of ['90000201', '90000301']) {
        assert.deepEqual(fs.readdirSync(path.join(w.profiles, other)), ['content.xml']);
        assert.equal(read(path.join(w.profiles, other, 'content.xml')), '<content/>\n');
    }
    assert.equal(read(path.join(w.profiles, 'content.xml')), '<content/>\n');
    assert.equal(read(path.join(w.profiles, 'config.xml')), '<root>\n  <uisafemode>true</uisafemode>\n</root>\n');
});

for (const [folder, id] of [['chillheadhunter', 'ws_2992233767'], ['sn_mod_support_apis', 'ws_2042901274']]) {
    test(`refuses while ${folder}'s installed content.xml is on by default (a reinstall reset it)`, async () => {
        const ext = defaultExtensions();
        ext[folder] = `<content id="${id}" name="x"${folder === 'chillheadhunter' ? ' enabled="1"' : ''}>`;
        const w = world({ extensions: ext });
        const r = await run(w);
        assert.notEqual(r.code, 0);
        assert.match(r.err, new RegExp(`${folder}.*enabled="0"`));
        assert.equal(launched(w), false);
    });
}

// --only (a partial self-test run, from npm run selftest --only): the named test ids reach the
// game's MD as one generated script in the installed helper, there only while the game runs
const onlyFile = (w) => path.join(w.x4, 'extensions', 'hh_swi_checks', 'md', 'hh_swi_selftest_only.xml');
// The stub game copies the generated script, if there is one, while it runs
function onlyWorld() {
    const w = world();
    fs.mkdirSync(path.dirname(onlyFile(w)), { recursive: true });
    const stub = fs.readFileSync(w.stub, 'utf8').replace(/^exit .*$/m,
        `[ -f "${onlyFile(w)}" ] && cp "${onlyFile(w)}" "${w.root}/only-during-game"\n$&`);
    fs.writeFileSync(w.stub, stub);
    return w;
}
const onlyDuringGame = (w) => {
    const p = path.join(w.root, 'only-during-game');
    return fs.existsSync(p) ? read(p) : null;
};

test('with --selftest and --only, the game runs with the named ids in a generated MD script, removed after', async () => {
    const w = onlyWorld();
    const r = await run(w, ['--selftest=universe', '--only=19+ bailed', '--only=6/10 baddie victims', '--only=11, 12']);
    assert.equal(r.code, 0, r.err);
    assert.equal(onlyDuringGame(w), `<?xml version="1.0" encoding="utf-8"?>
<!-- Generated by tools/play/play.sh for one partial self-test run (npm run selftest, its only option) and
     removed when it ends: the runner (hh_swi_tests.xml, Start_Run) runs only these tests -->
<mdscript name="HH_SWI_Selftest_Only" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:noNamespaceSchemaLocation="md.xsd">
  <cues>
    <cue name="Only">
      <actions>
        <set_value name="global.$HHSWISelftestOnly" exact="['19+ bailed', '6/10 baddie victims', '11, 12']"/>
      </actions>
    </cue>
  </cues>
</mdscript>
`);
    // XML forbids '--' inside a comment, and X4 then refuses the whole file (universe partial run 1)
    for (const c of onlyDuringGame(w).match(/<!--[\s\S]*?-->/g)) assert.doesNotMatch(c.slice(4, -3), /--/);
    assert.equal(fs.existsSync(onlyFile(w)), false);
    assert.match(r.err, /partial run \(--only\): 3 tests/);
});

test('without --only, no generated script, and one left by a killed run is removed before launch', async () => {
    const w = onlyWorld();
    fs.writeFileSync(onlyFile(w), '<mdscript/>\n');
    const r = await run(w, ['--selftest']);
    assert.equal(r.code, 0, r.err);
    assert.equal(onlyDuringGame(w), null);
    assert.equal(fs.existsSync(onlyFile(w)), false);
});

test('the generated script is removed when X4 is killed past the limit too', async () => {
    const w = onlyWorld();
    const env = hangingGame(w);
    const r = await run(w, ['--selftest', '--only=27'], env);
    assert.notEqual(r.code, 0);
    assert.match(r.err, /outlasted its limit/);
    assert.equal(fs.existsSync(onlyFile(w)), false);
});

test('refuses --only without --selftest, or an id MD or XML would misread, without touching anything', async () => {
    for (const args of [['--only=27'], ['--checks', '--only=27'], ['--selftest', "--only=it's"], ['--selftest', '--only=a"b'],
        ['--selftest', '--only=a<b'], ['--selftest', '--only=a&b'], ['--selftest', '--only=a\\b'], ['--selftest', '--only=']]) {
        const w = onlyWorld();
        const r = await run(w, args);
        assert.notEqual(r.code, 0, args.join(' '));
        assert.match(r.err, /--only/);
        assert.equal(launched(w), false);
        assert.equal(fs.existsSync(onlyFile(w)), false);
        assert.equal(fs.existsSync(path.join(w.profile, 'content.xml')), false);
    }
});

// 8 at a time: as fast as all at once, with less load on the test files that run beside it
suite('play.sh', { concurrency: 8 }, () => {
    queueRun = true;
    for (const [name, fn] of tests) nodeTest(name, { skip }, fn);
});
