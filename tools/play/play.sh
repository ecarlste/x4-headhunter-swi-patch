#!/usr/bin/env bash
# Starts the Head Hunter play setup: profile 90000401 on the shared X4 8.00 install.
# How and why: docs/play-setup.md.
set -euo pipefail

X4_PATH=${X4_PATH:-'/mnt/e/SteamLibrary/steamapps/common/X4 Foundations - 8.00'}
X4_PROFILE_ROOT=${X4_PROFILE_ROOT:-'/mnt/c/Users/ecarl/OneDrive/Documents/Egosoft/X4'}
PROFILE_ID=90000401
PROFILE="$X4_PROFILE_ROOT/$PROFILE_ID"

# Usage: tools/play/play.sh [--checks] [--selftest[=showcase|universe] [--real-timings]]
#   --checks    also switch on the check helper hh_swi_checks (only while checks run, never in play)
#   --selftest  a self-test run (implies --checks): switch on one self-test gamestart, whose
#               autostart starts that game from the main menu; the helper runs every self-test and
#               quits X4. X4 is killed if the run outlasts its limit (HH_SELFTEST_LIMIT seconds;
#               the game is checked every HH_SELFTEST_POLL seconds, 1 by default).
#               showcase (the default) or universe; see docs/verification.md, "Self-test runs"
#   --real-timings  with --selftest: also switch on hh_swi_selftest_real_timings, so the run has
#               the helper's timing overrides off (Head Hunter's own timer, search and lifetime),
#               as the full pass needs (#30); its default limit is 12 h
#   --only=<id>  with --selftest, once per test: a partial run of the named tests (ids as in
#               Tests.$list in hh_swi_tests.xml; npm run selftest --only checks them); the rest
#               log SKIP. The ids go to the game in one generated MD script, ONLY_MD in the
#               installed helper, there only while the game runs

die() { echo "play: $*" >&2; exit 1; }
usage="usage: $0 [--checks] [--selftest[=showcase|universe] [--real-timings] [--only=<id>]...]"

CHECKS=''
SELFTEST=''
REAL=''
ONLY=()
for arg in "$@"; do
    case $arg in
        --checks) CHECKS=1 ;;
        --selftest|--selftest=showcase) CHECKS=1 SELFTEST=showcase ;;
        --selftest=universe) CHECKS=1 SELFTEST=universe ;;
        --real-timings) REAL=1 ;;
        --only=*) ONLY+=("${arg#--only=}") ;;
        *) die "unknown argument $arg ($usage)" ;;
    esac
done
[ -z "$REAL" ] || [ -n "$SELFTEST" ] || die "--real-timings is for a self-test run only: add --selftest ($usage)"
[ ${#ONLY[@]} -eq 0 ] || [ -n "$SELFTEST" ] || die "--only is for a self-test run only: add --selftest ($usage)"
# An id goes in an MD string inside an XML attribute: none of ' " < > & \ or a line break
for id in "${ONLY[@]}"; do
    [ -n "$id" ] && [[ $id != *[\'\"\<\>\&\\$'\n\r']* ]] \
        || die "--only=$id: not a test id (one per --only, with none of ' \" < > & \\)"
done

# Extension ids (content.xml keys on ids, not folder names). hh_swi_patch is the patch
# (patch/hh_swi_patch/); hh_swi_checks is the check helper (checks/hh_swi_checks/), on only
# with --checks. hh_swi_selftest_showcase and hh_swi_selftest_universe
# (checks/hh_swi_selftest_*/) each hold one self-test gamestart and its autostart: at most one is
# on, with --selftest, since an autostart takes over the main menu. hh_swi_selftest_real_timings
# (checks/hh_swi_selftest_real_timings/) switches the helper's timing overrides off for the run,
# on only with --selftest --real-timings.
ON=('SW Interworlds' 'ws_2992233767' 'ws_2042901274' 'hh_swi_patch')
OFF=('apirateslife' "Reaper's Ship Pack (SWI)" 'EquipmentTooltips')
if [ -n "$CHECKS" ]; then ON+=('hh_swi_checks'); else OFF+=('hh_swi_checks'); fi
for run in showcase universe; do
    if [ "$SELFTEST" = "$run" ]; then ON+=("hh_swi_selftest_$run"); else OFF+=("hh_swi_selftest_$run"); fi
done
if [ -n "$REAL" ]; then ON+=('hh_swi_selftest_real_timings'); else OFF+=('hh_swi_selftest_real_timings'); fi
# The seconds a self-test run may take before X4 is killed: a showcase run loads in a minute or
# two, a universe run builds the whole galaxy first. With real timings, the tests that wait for
# Head Hunter's own 10-minute timer (a 25 percent pick each tick) take hours: about 5.5 h of game
# time for a universe run, 11 h if every such wait runs to its limit
case $SELFTEST in
    showcase) LIMIT=${HH_SELFTEST_LIMIT:-5400} ;;
    universe) LIMIT=${HH_SELFTEST_LIMIT:-7200} ;;
esac
[ -z "$REAL" ] || LIMIT=${HH_SELFTEST_LIMIT:-43200}
# How often, in seconds, a self-test run checks on the game (its exit, its log, its limit): once a
# second for a real run, which takes minutes or hours; the tests set a fraction of a second
POLL=${HH_SELFTEST_POLL:-1}
if [ -n "$SELFTEST" ]; then
    [[ $LIMIT =~ ^[1-9][0-9]*$ ]] \
        || die "HH_SELFTEST_LIMIT=$LIMIT: give the limit in whole seconds, more than 0"
    [[ $POLL =~ ^[0-9]+(\.[0-9]+)?$ ]] && [[ $POLL =~ [1-9] ]] \
        || die "HH_SELFTEST_POLL=$POLL: give the poll interval in seconds, more than 0 (such as 1 or 0.05)"
    # The limit is measured on EPOCHREALTIME's clock (bash 5): without it, X4 would never be killed
    [ -n "${EPOCHREALTIME:-}" ] || die "a self-test run needs bash 5 or later (EPOCHREALTIME), for its limit"
fi

[ ! -e "$X4_PATH/extensions/swibh_tests" ] \
    || die "$X4_PATH/extensions/swibh_tests is left over from a killed swibh run; it hijacks the main menu. Remove it (or finish the swibh run) first"

[ -d "$PROFILE" ] || die "$PROFILE not found"
# Profile extensions don't load Head Hunter's Lua or loose text, and with the mods in the shared
# extensions folder they would load twice
[ -z "$(ls -A "$PROFILE/extensions" 2>/dev/null)" ] \
    || die "$PROFILE/extensions isn't empty: the play mods live in the install's shared extensions folder only. Empty it first"
[ -f "$PROFILE/config.xml" ] \
    || die "$PROFILE/config.xml not found: start the game once with -personalfolderid $PROFILE_ID and quit, then run this again"

# One attribute of an installed extension's <content> element (it may span lines)
content_attr() {
    tr '\n\r\t' '   ' < "$1/content.xml" | grep -o '<content[[:space:]][^>]*' | head -n 1 \
        | grep -o "[[:space:]]$2=\"[^\"]*\"" | head -n 1 | sed 's/^[^"]*"//; s/"$//'
}

# Head Hunter and SirNukes must be off by default in the install, or they load in every profile
# with no entry for them (swibh's, A Pirate's Life's)
for folder in chillheadhunter sn_mod_support_apis; do
    dir="$X4_PATH/extensions/$folder"
    [ -f "$dir/content.xml" ] || die "$dir/content.xml not found: install it in the shared extensions folder"
    case $(content_attr "$dir" enabled) in
        0|false) ;;
        *) die "$dir/content.xml is on by default (a reinstall or update resets it): set enabled=\"0\" on its <content> element (docs/play-setup.md)" ;;
    esac
done

# Every installed extension other than Egosoft's DLCs must be listed, so none loads by its default
for dir in "$X4_PATH"/extensions/*/; do
    dir=${dir%/}
    [ -f "$dir/content.xml" ] || continue
    case ${dir##*/} in ego_dlc_*) continue ;; esac
    id=$(content_attr "$dir" id)
    listed=''
    for known in "${ON[@]}" "${OFF[@]}"; do [ "$known" = "$id" ] && listed=1; done
    [ -n "$listed" ] || die "extensions/${dir##*/} (id \"$id\") is in neither the on nor the off list in $0: add it to one"
done

[ -z "$CHECKS" ] || [ -f "$X4_PATH/extensions/hh_swi_checks/content.xml" ] \
    || die "--checks, but the check helper isn't installed at $X4_PATH/extensions/hh_swi_checks: copy checks/hh_swi_checks/ there first"
[ -z "$SELFTEST" ] || [ -f "$X4_PATH/extensions/hh_swi_selftest_$SELFTEST/content.xml" ] \
    || die "--selftest=$SELFTEST, but hh_swi_selftest_$SELFTEST isn't installed at $X4_PATH/extensions/: run npm run install-patch first"
[ -z "$REAL" ] || [ -f "$X4_PATH/extensions/hh_swi_selftest_real_timings/content.xml" ] \
    || die "--real-timings, but hh_swi_selftest_real_timings isn't installed at $X4_PATH/extensions/: run npm run install-patch first"

write_content_xml() {
    local id
    {
        echo '<?xml version="1.0" encoding="utf-8"?>'
        echo '<content>'
        for id in "${ON[@]}"; do echo "  <extension id=\"$id\" enabled=\"true\" />"; done
        for id in "${OFF[@]}"; do echo "  <extension id=\"$id\" enabled=\"false\" />"; done
        echo '</content>'
    } > "$PROFILE/content.xml"
}

# Protected UI Mode blocks Head Hunter's Lua; it must be off before launch (switching it in a
# running game hung the UI)
write_uisafemode_off() {
    local config="$PROFILE/config.xml"
    if grep -q '<uisafemode>' "$config"; then
        sed -i 's|<uisafemode>[^<]*</uisafemode>|<uisafemode>false</uisafemode>|' "$config"
    else
        sed -i 's|^\([[:space:]]*\)</root>|  <uisafemode>false</uisafemode>\n\1</root>|' "$config"
    fi
    grep -q '<uisafemode>false</uisafemode>' "$config" || die "couldn't set <uisafemode>false</uisafemode> in $config"
}

# A partial run (--only): the named ids as global.$HHSWISelftestOnly, which the runner
# (hh_swi_tests.xml, Start_Run) reads in a run from a self-test gamestart. MD can't read the
# command line, so this one generated file in the installed helper's md/ (loaded with the helper)
# is how the ids reach the game; it is removed when play.sh exits
ONLY_MD="$X4_PATH/extensions/hh_swi_checks/md/hh_swi_selftest_only.xml"
[ ${#ONLY[@]} -eq 0 ] || [ -d "${ONLY_MD%/*}" ] \
    || die "--only, but the installed check helper has no md folder at ${ONLY_MD%/*}: run npm run install-patch first"
write_only_md() {
    local id list=''
    [ ${#ONLY[@]} -gt 0 ] || return 0
    for id in "${ONLY[@]}"; do list+="${list:+, }'$id'"; done
    cat > "$ONLY_MD" <<EOF
<?xml version="1.0" encoding="utf-8"?>
<!-- Generated by tools/play/play.sh for one partial self-test run (npm run selftest, its only option) and
     removed when it ends: the runner (hh_swi_tests.xml, Start_Run) runs only these tests -->
<mdscript name="HH_SWI_Selftest_Only" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:noNamespaceSchemaLocation="md.xsd">
  <cues>
    <cue name="Only">
      <actions>
        <set_value name="global.\$HHSWISelftestOnly" exact="[$list]"/>
      </actions>
    </cue>
  </cues>
</mdscript>
EOF
    echo "play: partial run (--only): ${#ONLY[@]} tests named in $ONLY_MD (removed when the run ends)" >&2
}

# The shared game lock (<X4_PATH>/game.lock, game.queue/): A Pirate's Life's implementation, which
# swibh adopts too; its rules are in that repo's tools/README.md ("The game lock")
GAME_LOCK_SH=${GAME_LOCK_SH:-"$HOME/workspace/x4-pirates-life-mod/tools/game-lock.sh"}
[ -f "$GAME_LOCK_SH" ] || die "the game lock script $GAME_LOCK_SH not found: set GAME_LOCK_SH to A Pirate's Life's tools/game-lock.sh"
# shellcheck source=/dev/null
. "$GAME_LOCK_SH"
trap game_lock_release EXIT
game_lock_acquire "$X4_PATH/game.lock" "play $PROFILE_ID" || exit 1
# From here, under the lock, the generated --only script is this session's: a leftover (a killed
# play.sh's) goes now, so a run without --only runs every test, and this run's goes at the end
since=''
# shellcheck disable=SC2329  # run by the trap
release() { rm -f "$ONLY_MD"; [ -z "$since" ] || rm -f "$since"; game_lock_release; }
trap release EXIT
if [ -e "$ONLY_MD" ]; then
    rm -f "$ONLY_MD"
    echo "play: removed a leftover $ONLY_MD (from a killed --only run)" >&2
fi

write_content_xml
write_uisafemode_off
write_only_md

ARGS=(-skipintro -debug all -logfile debuglog.txt -scriptlogfiles -personalfolderid "$PROFILE_ID")
cd "$X4_PATH"
if [ -n "$CHECKS" ]; then
    echo "play: check helper hh_swi_checks on (checks only, never play)" >&2
else
    echo "play: check helper hh_swi_checks off" >&2
fi
echo "play: starting X4 in profile $PROFILE_ID; the game lock is held until it exits" >&2
launch() {
    if [ -n "${X4_LAUNCH:-}" ]; then
        "$X4_LAUNCH" "${ARGS[@]}"
    else
        "./${X4_EXE:-X4_nonsteam.exe}" "${ARGS[@]}"
    fi
}
# Ends the game for a run past its limit: taskkill.exe ends the Windows process (killing the WSL
# side alone may leave it running); X4_KILL replaces it in the tests
kill_game() {
    if [ -n "${X4_KILL:-}" ]; then
        "$X4_KILL" || true
    else
        taskkill.exe /IM "${X4_EXE:-X4_nonsteam.exe}" /F >/dev/null 2>&1 || true
    fi
    kill "$1" 2>/dev/null || true
}
status=0
if [ -z "$SELFTEST" ]; then
    launch || status=$?
    exit "$status"
fi
echo "play: self-test run: hh_swi_selftest_$SELFTEST on; X4 is killed if it runs past $LIMIT s" >&2
[ -z "$REAL" ] || echo "play: real timings: hh_swi_selftest_real_timings on (the helper's timing overrides off)" >&2
# Why the run must end now, read from this session's log: the player died (X4 then starts a new
# game, and its autostart would run the whole queue again), or a second game started. A log
# older than the launch is an earlier session's.
LOG="$PROFILE/debuglog.txt"
since=$(mktemp)
run_ended() {
    [ -f "$LOG" ] && [ "$LOG" -nt "$since" ] || return 1
    if grep -q 'Game Over - Player has died' "$LOG"; then
        echo 'the player died during the self-test run'
    elif [ "$(grep -c "Starting new game using gamestart 'hh_swi_selftest_" "$LOG")" -gt 1 ]; then
        echo 'a new game started during the self-test run'
    else
        return 1
    fi
}
# Wall-clock microseconds, for the limit: the polls alone would undercount it
now_us() { echo "${EPOCHREALTIME/[.,]/}"; }
launch &
pid=$!
deadline=$(( $(now_us) + LIMIT * 1000000 ))
killed=''
ended=''
while kill -0 "$pid" 2>/dev/null; do
    if [ "$(now_us)" -ge "$deadline" ]; then
        kill_game "$pid"
        killed=1
        break
    fi
    if ended=$(run_ended); then
        kill_game "$pid"
        break
    fi
    sleep "$POLL"
done
wait "$pid" || status=$?
if [ -n "$killed" ]; then
    echo "play: the self-test run outlasted its limit of $LIMIT s: X4 killed" >&2
    exit 124
fi
if [ -n "$ended" ]; then
    echo "play: $ended: X4 killed (the log reader reads the first game's verdicts)" >&2
    exit 125
fi
exit "$status"
