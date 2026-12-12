// Hand-written run records (summary.json, as x4-mod-runner's `run --json` prints it) for the
// runner wrappers' tests (spec #60), shaped by x4-mod-runner/schemas/run-summary.schema.json.
//   runRecord({ tier: 'universe', tests: [['r8a', 'FAIL'], ['r8b', null]] })
// Each [id, result] gives the game-tests check a test finding as core's judge writes it: a result
// word (FAIL and any word but PASS or SKIP unallowed, PASS and SKIP info), or null for a test that
// started and never reported (unallowed, no result). Each test also logs one Info line (a
// test-info finding, never a verdict).

const STACK = {
    install: '/x4',
    top: 'hh_swi_patch',
    gameVersion: '8.00',
    order: ['ws_2992233767', 'hh_swi_patch'],
    orderVerified: true,
    preferLooseFiles: false,
    layers: [{ id: 'hh_swi_patch', version: '1', folder: '/x4/extensions/hh_swi_patch', dependencies: [{ id: 'ws_2992233767', optional: false }], sources: [] }],
};

function check(name, findings) {
    const counts = { unallowed: 0, allowed: 0, info: 0, stale: 0, unused: 0, inactive: 0 };
    for (const f of findings) counts[f.verdict] += 1;
    return {
        check: name,
        status: counts.unallowed ? 'fail' : 'pass',
        modkit: { version: '1.3.1' },
        runs: [{ id: 'default', order: [] }],
        findings,
        entries: { stale: [], unused: [], inactive: [] },
        counts,
    };
}

export function runRecord({ tier = 'universe', tests = [], endReason = 'normal' } = {}) {
    let line = 100;
    const findings = tests.flatMap(([id, result]) => {
        const info = { verdict: 'info', subject: { kind: 'test', id, detail: 'progress', line: line++ }, why: 'test-info', runs: ['default'] };
        const verdict = result === null
            ? { verdict: 'unallowed', subject: { kind: 'test', id, detail: 'started and never reported a test result', line: line++ }, runs: ['default'] }
            : { verdict: ['PASS', 'SKIP'].includes(result) ? 'info' : 'unallowed', subject: { kind: 'test', id, result, detail: 'expected / saw', line: line++ }, runs: ['default'] };
        return [info, verdict];
    });
    return {
        schemaVersion: 1,
        kind: 'run',
        runId: '20261211-120000',
        profileId: '90000101',
        mod: 'hh_swi_patch',
        repo: { commit: '0123456789abcdef0123456789abcdef01234567', branch: 'ticket/84-final-patch-off', dirty: false },
        stack: STACK,
        gameVersion: '8.00',
        tier: { name: tier, gamestart: tier === 'showcase' ? 'hh_swi_test_showcase' : 'hh_swi_test_universe', timing: tier === 'real' ? 'real' : 'default' },
        endReason,
        started: '2026-12-11T12:00:00.000Z',
        ended: '2026-12-11T12:30:00.000Z',
        hold: 1800,
        checks: { log: check('log', []), gameTests: check('game-tests', findings) },
    };
}
