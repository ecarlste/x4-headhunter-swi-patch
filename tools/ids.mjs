// The content ids and repo folders the tools share: Head Hunter's id, the patch's and the check
// helper's ids and folders (each folder named after its id, relative to the repo root), the layers
// every self-test run judges besides the patch and the helper (JUDGED_IDS) and the patch-off run's
// stub patch folder (PATCH_OFF_DIR). The patch-fix list, test ids, is tools/runner/patch-fix-list.mjs.
// The stack the offline tools check is core's discovery (x4-modkit's ADR 0005), not a list here.

export const HH_ID = 'ws_2992233767';
export const PATCH_ID = 'hh_swi_patch';
export const HELPER_ID = 'hh_swi_checks';
export const PATCH_DIR = `patch/${PATCH_ID}`;
export const HELPER_DIR = `checks/${HELPER_ID}`;

// The layers npm run selftest passes to x4-mod-runner's --judge (spec #60): Head Hunter, whose
// files the patch changes, and the patch itself, so their log lines fail a run whatever the mod
// under test is (the patch-off run's stub included)
export const JUDGED_IDS = [HH_ID, PATCH_ID];

// The patch-off run's stub patch (spec #60, npm run selftest:patch-off): the universe tier with
// X4_MOD_PATH on this folder, the patch's content.xml id and dependencies with no diffs, so the
// helper's required dependency on the patch still resolves. Inside a dot-folder, not the spec's
// tools/patch-off/hh_swi_patch/, so core's mod discovery (which skips dot-folders) never takes it
// for a second mod candidate, which would leave npm run check unable to check (exit 2).
export const PATCH_OFF_DIR = `tools/patch-off/.stub/${PATCH_ID}`;
