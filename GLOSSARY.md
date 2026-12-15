# Head Hunter on SWI

A patch that makes Chillmatica's Head Hunter mod work on X4 8.00 with Star Wars Interworlds, for the user's personal testing.

## The patch

**Patch**:
A separate small extension that depends on both Head Hunter and SWI and changes Head Hunter so the two work together. It holds only selectors and content written here, never Head Hunter's own files.
_Avoid_: fork, compat mod, port

**Advertised feature**:
Behaviour that Head Hunter's changelog or mod page promises. "Works as advertised" means it behaves the way Chillmatica describes it, in the Star Wars setting. It does not mean rebalanced for SWI.
_Avoid_: feature parity, 100% working

**hh-copy marker**:
A note on a patch change that knowingly repeats Head Hunter's own code, giving the reason no smaller change can do the job. Any other copy of Head Hunter's code is refused.
_Avoid_: copy exception, allowed copy

## Head Hunter's world

**The player's ships**:
Every ship the player owns, whether or not the player is flying it, including fleet subordinates and their drones. Anything they do counts as the player's doing.
_Avoid_: your ship (when it means only the one being flown)

**General bounty**:
The pay (and reputation) for a hostile ship that the player's ships attacked and that then died.
_Avoid_: kill bounty, kill reward

**Wanted ship**:
A ship that has killed others and so carries a wanted bounty that grows over time, listed on the wanted board.
_Avoid_: target, criminal

**Wanted bounty**:
The credits (and reputation) paid for claiming a wanted ship by destroying or capturing it.
_Avoid_: claim reward

**Hunter group**:
A group of ships that a faction sends after the player's wanted ships.
_Avoid_: hunters, bounty hunter fleet, headhunters

**Hunt target**:
The one wanted player ship a hunter group is sent after. It is picked when the group is sent and stays the same until the hunt ends, even if another of the player's ships becomes more wanted meanwhile; the payoff offer and the stand-down are about it.
_Avoid_: target (alone), victim, hunted ship (when it means the pick)

**Leader**:
The first ship of a hunter group. It carries the hunt's orders (where to search, when to give up), it is the one the player hails to pay the bounty off, and it speaks for the group when the hunt ends.
_Avoid_: flagship, commander, lead hunter

**Hunter roster**:
The list of factions that may send hunter groups.

**Classic Baddies**:
The option that limits wanted bounties to outlaw factions only (in vanilla: Xenon, Kha'ak, Scale Plate, Buccaneers; on SWI: Unknown Threat, Yuuzhan Vong, the Sith and the four pirate factions). Killing an outlaw faction's ship never makes the killer wanted.
_Avoid_: pirates-only, no-faction-wanted

## Playing it

**Play setup**:
The game profile and mods used to play Head Hunter on SWI, kept apart from `swibh`'s test install so neither leaks into the other.
_Avoid_: test install, HH install

## Checking it

**Full pass**:
One run of every check on the checklist, covering all advertised features, not just the ones the patch changes. It is how "works as advertised" gets signed off, and it is run again after Head Hunter or SWI updates.
_Avoid_: regression run, test suite

**Focused check**:
A check on a feature the patch changes or that was dead before it: what to do, what to see on screen, and what the log shows.

**Smoke check**:
A short check on a feature the patch doesn't touch: one action with one stated expected result. It still runs in every full pass, so an upstream update that breaks the feature gets caught.
_Avoid_: sanity check, spot check

**Upstream bug**:
A feature that fails on vanilla X4 too, not only with SWI. It is Chillmatica's to fix, not the patch's, unless a decision says otherwise.

**Check helper**:
A test-only extension, separate from the patch and off in normal play, that adds log lines, shorter timings and shortcut buttons so checks are quick to run and their results can be seen. It is ours and holds the self-tests; the **harness** that starts them is x4-mod-runner's.
_Avoid_: test harness (that is the runner's extension), debug mode, test mod

**Self-test**:
A check the game runs on itself: it sets up a check's scenario, reads the game's state, and writes a pass or fail verdict to the log. It proves a check's state half.
_Avoid_: game test, automated check, unit test

**Harness**:
x4-mod-runner's own extension (`x4modkit_harness`), deployed by the runner for a self-test run: it starts each self-test the check helper declares, owns its limit and game speed, takes its verdict and quits the game. The check helper talks to it but doesn't ship it.
_Avoid_: test harness (for the check helper), runner (for the extension alone)

**Tier**:
A named set of self-tests run together in one game, as the check helper's `tests.xml` declares it: `showcase` (the showcase run), `universe` (the universe run) and `real` (the universe tests with the check helper's timing overrides off). A run of a whole tier is what proves a row; a run of a few of its tests (`--only`) never is.
_Avoid_: full tier, suite, level

**Run record**:
What x4-mod-runner writes for each self-test run: its summary (`summary.json`: the verdict, each test's result and detail, the log check, the end reason, and the checkout's `commit` and `dirty`) and the run's whole game log. It is the proof a run cell cites, by its run id.
_Avoid_: run log, results file, report

**Eyes-and-ears check**:
The part of a check that only the screen or the speakers can show (voice, notifications, map and menu text), and so is done by hand once per full pass.
_Avoid_: manual row, visual check

**Showcase run**:
A run of the self-tests in a one-sector test game with nothing else in it, quick to load, for the checks that don't need the real galaxy.
_Avoid_: quick tier, light tests

**Universe run**:
A run of every self-test in a full SWI game on a standard start. The full pass is a universe run with the check helper's timing overrides off.
_Avoid_: full tier, slow tests

**Patch-off run**:
A universe run of the current self-tests with the patch's fixes taken out. Every self-test that proves a patch fix and runs in a universe game must fail in it, unless its fix matters only with another fix in (`r8b`), which the run takes out too: that one, and a showcase-only patch-fix test, is re-proved by a targeted revert run instead; the others aren't judged, since without the patch much of Head Hunter is dead on SWI. It re-proves many patch-fix tests at once, as after a rewrite; a new fix's test is still seen failing on a build without only that fix.
_Avoid_: seen-to-fail run, baseline run

**Stub patch**:
The stand-in the patch-off run loads instead of the patch: the patch's `content.xml` alone (its id and dependencies, no diffs), so the check helper's required dependency on the patch still resolves. It sits at `tools/patch-off/.stub/hh_swi_patch/`, in a dot-folder that core's discovery skips, so it is never taken for a second patch.
_Avoid_: empty patch, dummy mod, patch-off patch

**Patch-fix list**:
The self-tests the patch-off run must see fail (`PATCH_FIX_IDS`): each patch-fix test with a seen-to-fail result that the universe run reaches and whose fix still matters with every other fix out. A PASS, a SKIP or no verdict for one of them fails the patch-off run.
_Avoid_: fail list, expected failures

**Targeted revert run**:
A self-test run on the tip with only one fix taken out, one commit on a throwaway `seen-to-fail/` branch run from a detached worktree, that shows that fix's self-test fail; the run record's `commit` and `dirty: false` prove the build. It proves a new patch-fix test, and re-proves a patch-fix test the patch-off run can't see fail (`r8b`, `r19-no-hq`).
_Avoid_: revert build, seen-to-fail build (for one fix alone)

**Log reader**:
The tool that reads a session's game log and says which errors from Head Hunter, the patch or the check helper fail the checklist and which are known harmless.
_Avoid_: log parser, log checker

**Known-harmless list**:
The errors in a session's game log that are known not to break anything, each with a note saying why. The log reader passes them; every other error fails. It covers log errors only, not findings of the offline check. It is kept as the `log` entries in `x4-allowlist.json`; that file name is core's word, not this repo's.
_Avoid_: allowlist, ignore list

**Core**:
The `x4-modkit` package the offline check and the log reader run on. It reads the game install and the mods in it, and its checks are shared with other X4 mod repos; this repo keeps only the checks that are Head Hunter's own or wait on a named x4-modkit issue.
_Avoid_: modkit, the library

**Stack**:
The layers the game loads, in order: vanilla, the installed mods the checked extensions depend on, then the checked extensions themselves (the patch, the check helper over it). The checks read every file as the stack merges it.
_Avoid_: load list, mod list

**Judged layer**:
A layer of the stack whose problems a check fails: the patch and the check helper in the offline check, and Head Hunter, the patch and the check helper in the log reader and in a self-test run's log check. Problems in the other layers, such as SWI's or the game's own, are reported but don't fail. A log line no layer owns is counted, not failed, in the log reader and, since x4-mod-runner 1.4.0, in a self-test run (#89), so a judged layer's error that names none of its folder, content id or script names doesn't fail either.
_Avoid_: own layer, checked mod

**Pre-commit guardrail**:
The rule that a commit is refused while the repo's fast offline tests fail, and a push while any offline test fails, the real-install check included unless its **real-install key** matches its last green run.
_Avoid_: commit hook, CI

**Real-install key**:
A fingerprint of everything the real-install check reads (the patch, the check helper, the allowlist, the pinned packages, the check's code, core's config and the install's files), which a green pre-push run records so a later push with the same key skips the real-install check.
_Avoid_: cache, fingerprint (alone)
