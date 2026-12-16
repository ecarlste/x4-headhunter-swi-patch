# Implementing a self-test ticket

For an agent handed a ticket that adds or fixes self-tests, while an orchestrator runs the game. The orchestrator gives this file as the brief, with the ticket number, the integration branch and any run lines to fix.

Self-tests run on x4-mod-runner and x4-modkit's harness extension (spec #60): `checks/hh_swi_checks/tests.xml` declares each test, the harness starts it, owns its limit and SETA and quits the game, and the runner judges the run from its run record.

## Read first

- Your ticket (`gh issue view <n>`) and its parent spec, `AGENTS.md`, `docs/agents/building.md`, `CODING_STANDARDS.md`, `docs/adr/0001-in-game-rows-are-self-tested.md`, `GLOSSARY.md`.
- `docs/agents/selftest-lessons.md`: every gotcha there was paid for with a run.
- The skill `x4-modkit:x4-ingame-selftest` (call the Skill tool with it): the harness interface and its rules for a test, its fixtures and its assertions. This file adds only what is this repo's own.
- `node_modules/x4-mod-runner/README.md` (tiers, `--only`, run records, exit codes) and the harness's own header, `node_modules/x4-mod-runner/harness/x4modkit_harness/md/x4modkit_harness.xml`.
- The header of `checks/hh_swi_checks/md/hh_swi_tests.xml`, its harness section (`Timing`, `Harness_Run`, `Harness_Report`), and three tests as worked examples: `HQ_Spike` (fixtures, phases, a Test_Ended listener, a setup failure), `Load_Check` and `Helper_Loads` (one report, no fixtures).

## Setup

You are in your own worktree. `git fetch`, then confirm the integration branch (`origin/<integration>`, or the local branch if the orchestrator says it isn't pushed) is an ancestor of HEAD; if it isn't, `git reset --hard` to it. Work on `ticket/<n>`. Run `npm ci` if `node_modules` is missing: the pre-commit hook needs it.

## Build

Call the Skill tool with `mattpocock-skills:tdd`. Host-side changes get offline tests first. A self-test's offline checks are `npm test` (`tools/runner/tests-xml.test.mjs` reads `tests.xml` with the runner's own reader; `tools/runner/tests-md.test.mjs` holds the script's own rules) and `npm run check`.

A run costs the orchestrator minutes to hours, and you never see one until it's back, so each test is right before it leaves you:

- Verify every Head Hunter cue, variable and order name against the installed Head Hunter, and every MD element and attribute against X4 8.00's XSD, both read from the install `X4_PATH` names (`~/.config/x4-modkit/x4.env`; the x4-modkit MCP tools read them for you).
- A test that proves a patch fix must be **seen to fail** on a build without only that fix: a commit that reverts the fix, run from a detached worktree (say which commit to run it on). If the patch-off run can see it fail (it runs in the universe tier, and its fix still matters with every other fix out: `r8b`'s guard doesn't, and isn't listed), its id also goes in `PATCH_FIX_IDS` (`tools/runner/patch-fix-list.mjs`), the list the patch-off run (`npm run selftest:patch-off`) must see fail; the patch-off run re-proves many tests at once, after a rewrite, but can't prove a new one alone.
- Each phase logs its live state through `Info` (below), so a test that runs out its limit is diagnosed from one run.

## The harness rules for a test

Each test in `hh_swi_tests.xml`:

1. **Is started by the harness.** Its cue is `instantiate="true"`, `namespace="this"`, fires on `event_cue_signalled`, and reads `event.param.$id` and its params (`event.param.$<name>`, from `tests.xml`).
2. **Reports once**, through the library `Harness_Report` with `Result` (`'PASS'`, `'FAIL'` or `'SKIP'`), `Expected` and `Saw`: the harness logs `test <id>: <result>: <expected> / <saw>`. The harness signals `Test_Ended` inside that call, so `Harness_Report` is the last action of the cue that reports.
3. **Logs progress through `Info`**: `<signal_cue_instantly cue="md.X4Modkit_Harness.Info" param="'<phase>: <live state>'"/>` at each phase, with each needed ship's live state (operational, hull, order, distance). The shared fixtures (`Make_Ship`, `Hunt_Fixture`, `HG_Fixture`, `Weaken_And_Attack`, `Sure_Kill`) already log theirs through `Info`.
4. **Cleans up on `Test_Ended`.** Its first sub-cue listens for its own end and clears what it made and cancels its instance:

   ```xml
   <cue name="XX_Ended">
     <conditions>
       <event_cue_signalled cue="md.X4Modkit_Harness.Test_Ended"/>
       <check_value value="event.param.$id == $id"/>
     </conditions>
     <actions>
       <run_actions ref="Clear_Fixtures"> ... </run_actions>
       <cancel_cue cue="$Test"/>
     </actions>
   </cue>
   ```

   It runs both after the test's own report and when its limit passes. `After_Test` (the harness section) then destroys a hunter group left over and puts back the run's pin, fast-timings switch and Head Hunter's hunters option, so a test restores only what else it changed (relations, money, the board option, the spawn dropdown's faction). Sub-cues start only after the root cue's actions, so a test that fails during setup, in its root cue, clears its fixtures itself, reports, then `<cancel_cue cue="this"/>` (as `HQ_Spike` does).
5. **Owns no timeout and no SETA.** No `*_Timeout` cue, no `delay` that reports a FAIL, no `toggle_timewarp`, no `quit_to_desktop`. Its limits and speed are in `tests.xml`.
6. **Reads the run kind from `Run_Kind`** ('showcase' on the showcase tier's gamestart, else 'universe') and the timing switch's units from `Timing.$timer` (HunterTimer's interval: 1 min on fast timings, 10 min on real) and `Timing.$lifetime` (10 min or 45 min), for its own phases.

## Adding a test

1. **Its id**: `r<row>[-<variant>]`: `r`, the row in `docs/verification.md` (`+` as `p`, `/` and `, ` as `-`, its letters' case kept), then a short lowercase variant where a row has several tests; `hq-spike` keeps its name. Typed unquoted in `--only` (no space, no `,` or `:`). The row's line in the "Self-test runs" table of `docs/verification.md` names it (`tools/runner/tests-xml.test.mjs` checks).
2. **Its entry in `tests.xml`**, at the end of the block of its row's kind (before the block's end comment):

   ```xml
   <test id="r19p-destroyed" cue="md.HH_SWI_Tests.Stand_Down" tiers="showcase universe real" speed="seta">
     <limit timing="default" value="16min"/>
     <limit timing="real" value="2h"/>
     <param name="ending" value="'destroyed'"/>
   </test>
   ```

   (values only to show the shape). `cue` is `md.HH_SWI_Tests.<its cue>`. Each `<param>` value is an MD expression (a string keeps its quotes: `value="'destroyed'"`; `class.ship_m`, `[...]`, `table[...]` and `100000Cr` as written), and the cue reads it as `event.param.$<name>`.
3. **Its tiers**: `tiers="showcase"` for a test that needs the showcase galaxy (a made HQ, an empty sector), `tiers="universe real"` for one that needs the full galaxy (`tiers="universe"` when it also reads state that Head Hunter's timings don't touch, so the real tier would only repeat it, as `rdistance`), `tiers="showcase universe real"` for the rest. The split is also in the "Tiers" column of `docs/verification.md`'s "Self-test runs" table.
4. **Its limits**: one `<limit>` per timing its tiers run at: `default` for showcase and universe, `real` for real (a showcase-only test has no real limit). Work each out from the test's own phases:
   - Evaluate each wait at both timings: **default** (fast timings on) `Timing.$timer` 1 min, `Timing.$lifetime` 10 min, `(if Fast.$on then 3 else 12)` intervals 3, the search 3 min; **real** (fast timings off) 10 min, 45 min, 12 intervals, 20 min.
   - Sum the phases' budgets, worst case, since the limit runs from the test's start, plus its fixed delays (`HQ_Spike`: 1 min plus `HQ_Spike_Pass`'s 5 s is `65s`) and a fixed limit it waits on (`Sure_Kill`'s 10 min to the end of a kill).
   - Write it as an MD time (`65s`, `16min`, `2h`). A test that only reads state gets `10s`.
   - Say the working in a comment above the entry and in your report.
5. **Its speed**: `speed="seta"` for a test that waits on Head Hunter's own timer or search (a real-timings wait); `speed="realtime"` for every other one (write it: the schema's default is seta). SETA applies to the whole test at every timing, and a fight under SETA lands about a third of its damage, so a seta test's kills must end through `Sure_Kill` or `Player_Strike`; name any seta test that fights in your report.
6. **Its cue** follows the harness rules above, with an `Info` line where each phase starts carrying the live state a timeout needs. A deadline that is part of what the row asserts (19+'s "the group empties within the lifetime plus two ticks") is the test's own check and reports FAIL with its reason; the test's limit is in `tests.xml`.
7. **Its section's heading** in `hh_swi_tests.xml` names its row, and its key goes in the header's cue-prefix table.

Change only your tests' sections, your entries in `tests.xml` and your rows; leave the shared libraries and the harness section alone (say in your report if one needs a change).

## How the orchestrator runs it

```
npm run selftest -- --tier <showcase|universe|real> --only=<id>,<id>
```

`npm run selftest` (`tools/runner/selftest.mjs`) runs `x4-mod-runner run` with `--judge ws_2992233767,hh_swi_patch` added. The runner takes the game lock, deploys the patch, the helper and the harness from the working tree (no `npm run install-patch`), runs the tier on its test profile, cleans up, and writes a run record (`summary.json` and the whole `debuglog.txt`) to its archive. `--only` runs are partial: never a tier's verdict, at best exit 1. A test with tiers in more than one timing needs a run of each (`showcase` or `universe`, and `real`).

## Hard rules

- The orchestrator runs the game. You never launch X4, never run `npm run selftest`, `npm run install-patch` or any `x4-mod-runner` command but `--help` (even `preflight` takes the game lock, a file in the install), and never write to the game install or the profiles.
- You never push, merge into the integration branch, or comment on or close issues.

## Before reporting

`npm test` and `npm run check` pass. Commit. Then `git fetch && git merge` the integration branch, resolve any conflicts, and rerun both. Report in under 300 words:

- branch, worktree path and head commit;
- each test id you added or changed: its tiers, speed, limits (with the working) and expected verdict;
- the exact run lines for the orchestrator, one per tier your tests need, e.g. `npm run selftest -- --tier showcase --only=r1-4,r2` and `npm run selftest -- --tier real --only=r15a`;
- any seen-to-fail run needed (a new patch-fix test), with the commit to run it on;
- any shared code you needed changed, and any deviation from the ticket.
