#!/usr/bin/env bash
# Installs the patch, the check helper, the two self-test gamestarts and the real-timings switch
# in the shared X4 8.00 install: replaces extensions/hh_swi_patch/, hh_swi_checks/,
# hh_swi_selftest_showcase/, hh_swi_selftest_universe/ and hh_swi_selftest_real_timings/ with this repo's patch/hh_swi_patch/ and checks/*/, whole. `npm run install-patch` runs the offline check first.
# How and why: docs/play-setup.md ("Installing the patch").
set -euo pipefail

X4_PATH=${X4_PATH:-'/mnt/e/SteamLibrary/steamapps/common/X4 Foundations - 8.00'}
REPO=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)

# Usage: tools/install/install.sh

die() { echo "install: $*" >&2; exit 1; }

[ $# -eq 0 ] || die "unknown argument $1 (usage: $0)"

# Repo folder -> install folder name. The helper, the two self-test gamestarts and the
# real-timings switch are installed too: installed isn't loaded; each loads only with
# tools/play/play.sh --checks, --selftest or --real-timings
FOLDERS=('patch/hh_swi_patch:hh_swi_patch' 'checks/hh_swi_checks:hh_swi_checks'
    'checks/hh_swi_selftest_showcase:hh_swi_selftest_showcase' 'checks/hh_swi_selftest_universe:hh_swi_selftest_universe'
    'checks/hh_swi_selftest_real_timings:hh_swi_selftest_real_timings')

[ -d "$X4_PATH/extensions" ] || die "$X4_PATH/extensions not found: set X4_PATH to the X4 install"
for pair in "${FOLDERS[@]}"; do
    [ -f "$REPO/${pair%%:*}/content.xml" ] || die "$REPO/${pair%%:*}/content.xml not found"
done

# The shared game lock (<X4_PATH>/game.lock), as in tools/play/play.sh: no swapping files under a
# running game, and a game run waits for the install to finish
GAME_LOCK_SH=${GAME_LOCK_SH:-"$HOME/workspace/x4-pirates-life-mod/tools/game-lock.sh"}
[ -f "$GAME_LOCK_SH" ] || die "the game lock script $GAME_LOCK_SH not found: set GAME_LOCK_SH to A Pirate's Life's tools/game-lock.sh"
# shellcheck source=/dev/null
. "$GAME_LOCK_SH"
trap game_lock_release EXIT
game_lock_acquire "$X4_PATH/game.lock" "install hh_swi_patch" || exit 1

# Copies land outside extensions/ first, so a failed copy never leaves a half folder there that
# X4 would load
STAGE="$X4_PATH/.hh_swi_install"
rm -rf "$STAGE"
mkdir "$STAGE"
for pair in "${FOLDERS[@]}"; do
    cp -r "$REPO/${pair%%:*}" "$STAGE/${pair##*:}"
done
for pair in "${FOLDERS[@]}"; do
    src=${pair%%:*} name=${pair##*:}
    rm -rf "$X4_PATH/extensions/$name"
    mv "$STAGE/$name" "$X4_PATH/extensions/$name"
    diff -rq "$REPO/$src" "$X4_PATH/extensions/$name" >/dev/null \
        || die "extensions/$name doesn't match $src after the copy"
    echo "install: extensions/$name replaced from $src" >&2
done
rmdir "$STAGE"
echo "install: done, at commit $(git -C "$REPO" rev-parse --short HEAD 2>/dev/null || echo '?')$(git -C "$REPO" diff --quiet HEAD -- patch checks 2>/dev/null || echo ' plus uncommitted changes')" >&2
