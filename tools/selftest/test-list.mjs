// The self-tests' ids and runs, read from the runner's test list (Tests.$list in
// checks/hh_swi_checks/md/hh_swi_tests.xml), and npm run selftest's --only list matched against
// them. An id is the text in its verdict line, "test <id>: PASS"; some hold ", " ("1, 4"), so a
// comma in --only splits ids only where the pieces aren't one id together.

// [{ id, cue, runs }] in the list's order (cue: the test's cue name, null if the entry names none)
export function readTestList(xml) {
    const list = /<cue name="Tests"[\s\S]*?<set_value name="\$list" exact="\[([\s\S]*?)\]"\/>/.exec(xml);
    if (!list) throw new Error('no Tests.$list in the test script');
    return [...list[1].matchAll(/table\[\$id = '([^']+)'([^\n]*?)\$runs = \[([^\]]*)\]/g)]
        .map(([, id, rest, runs]) => ({
            id,
            cue: /\$cue = (\w+)/.exec(rest)?.[1] ?? null,
            runs: [...runs.matchAll(/'([^']+)'/g)].map((m) => m[1]),
        }));
}

// The ids --only names, in the order of `valid` (the run's ids in list order), and the pieces
// that are no id. At each piece the longest run of pieces that is one id wins.
export function matchOnly(value, valid) {
    const pieces = value.split(',');
    const named = new Set();
    const unknown = [];
    for (let i = 0; i < pieces.length;) {
        let j = pieces.length;
        while (j > i && !valid.includes(pieces.slice(i, j).join(',').trim())) j--;
        if (j > i) {
            named.add(pieces.slice(i, j).join(',').trim());
            i = j;
        } else {
            if (pieces[i].trim()) unknown.push(pieces[i].trim());
            i++;
        }
    }
    return { ids: valid.filter((id) => named.has(id)), unknown };
}
