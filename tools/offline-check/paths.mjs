// The repo's own paths and the play profile's log. The install is core's config (X4_PATH in
// ~/.config/x4-modkit/x4.env), not a default here.
import path from 'node:path';

export const REPO = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');

// The X4 profiles folder (the same default as tools/play/play.sh); X4_PROFILE_ROOT overrides it.
// The play setup's profile is 90000401, and a session's log is its debuglog.txt.
export const DEFAULT_PROFILE_ROOT = '/mnt/c/Users/ecarl/OneDrive/Documents/Egosoft/X4';
export const PLAY_PROFILE_ID = '90000401';
export const playLogPath = (profileRoot = DEFAULT_PROFILE_ROOT) => path.join(profileRoot, PLAY_PROFILE_ID, 'debuglog.txt');

// The patch, the check helper (both diff Head Hunter under extensions/chillheadhunter/), and the
// two self-test gamestarts and the real-timings switch (#30)
export const DEFAULT_EXTENSIONS = ['patch/hh_swi_patch', 'checks/hh_swi_checks', 'checks/hh_swi_selftest_showcase', 'checks/hh_swi_selftest_universe', 'checks/hh_swi_selftest_real_timings']
    .map((p) => path.join(REPO, p));

// The content ids each of this repo's extensions must require, keyed by its folder (= its id).
// The patch loads after Head Hunter and SWI (SirNukes is optional for it); the helper after the
// patch, and it needs SirNukes for its menu. A self-test gamestart loads after SWI and needs the
// helper, which runs the self-tests.
export const REQUIRES = {
    hh_swi_patch: ['ws_2992233767', 'SW Interworlds'],
    hh_swi_checks: ['hh_swi_patch', 'ws_2992233767', 'ws_2042901274'],
    hh_swi_selftest_showcase: ['SW Interworlds', 'hh_swi_checks'],
    hh_swi_selftest_universe: ['SW Interworlds', 'hh_swi_checks'],
    hh_swi_selftest_real_timings: ['hh_swi_checks'],
};
