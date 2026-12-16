// The patch-fix list (spec #60, GLOSSARY's "Patch-fix list"): the tests the patch-off run
// (npm run selftest:patch-off, tools/runner/patch-off.mjs) must see FAIL (a PASS, SKIP or no
// verdict counts against it), the rows of docs/verification.md's self-test table with a
// seen-to-fail result. Other tests aren't judged in that run: without the patch much of Head
// Hunter is dead on SWI. Two patch-fix tests aren't listed, since the patch-off run can't see them
// fail; each is re-proved instead by a targeted revert run, the tip with only its fix taken out,
// on a throwaway branch (#86):
// - r19-no-hq is showcase only (the universe's HQs are real), so the universe run can't reach it;
//   re-proved on seen-to-fail/60-r19-no-hq.
// - r8b's fix, the 60 s player-hit guard on the S/M capture pay, matters only with bug fix 1 (the
//   pay itself) in, and the stub takes both out: unpaid either way, r8b PASSes there. Re-proved on
//   seen-to-fail/60-r8b (the guard out, the pay in).
export const PATCH_FIX_IDS = [
    'r19p-destroyed', 'r19p-changed-owner', 'r19p-bailed', 'rfix',
    'r15a', 'r15b', 'r8a',
    'r6-10-baddie-victims', 'r9-classic-baddies', 'r9-option-text',
    'r19-roster', 'r19-lost-sector',
    'r22a', 'r22b', 'r22c', 'r22d',
    'r23-1', 'r23-2', 'r23-3', 'rshield',
    'r29',
];
