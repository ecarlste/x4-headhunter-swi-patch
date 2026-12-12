// Reading x4-mod-runner's run record (summary.json, as `run --json` prints it; spec #60), so the
// runner wrappers don't walk its shape themselves.
//   testVerdicts(record).get('r8a')  ->  [{ result: 'FAIL', detail: '<expected> / <saw>' }]

// Each test's verdict lines from the run's game-tests check, by id in the order they came: the
// result word (PASS, FAIL, SKIP ...), or undefined for a test that started and never reported,
// and the detail. Info lines aren't verdicts and are left out.
export function testVerdicts(record) {
    const findings = (record.checks?.gameTests?.findings ?? []).filter((f) => f.subject?.kind === 'test' && f.why !== 'test-info');
    const verdicts = new Map();
    for (const { subject } of findings) {
        if (!verdicts.has(subject.id)) verdicts.set(subject.id, []);
        verdicts.get(subject.id).push({ result: subject.result, detail: subject.detail });
    }
    return verdicts;
}
