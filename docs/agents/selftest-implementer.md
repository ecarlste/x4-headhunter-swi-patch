# Implementing a self-test ticket

For an agent handed a ticket that adds, fixes or ports self-tests, while an orchestrator runs the game. The orchestrator gives this file as the brief, with the ticket number, the integration branch and any run lines to fix.

Self-tests run on x4-mod-runner and x4-modkit's harness extension (spec #60): `checks/hh_swi_checks/tests.xml` declares each test, the harness starts it, owns its limit and SETA and quits the game, and the runner judges the run from its run record. The old runner in `hh_swi_tests.xml` (Tests.$list, Runner, Report, SETA_Waits, the menu row) stays until #85 deletes it; a test not yet ported still has its old form there.

## Read first

- Your ticket (`gh issue view <n>`) and its parent spec, `AGENTS.md`, `docs/agents/building.md`, `CODING_STANDARDS.md`, `docs/adr/0001-in-game-rows-are-self-tested.md`, `GLOSSARY.md`.
- `docs/agents/selftest-lessons.md`: every gotcha there was paid for with a run.
- The skill `x4-modkit:x4-ingame-selftest` (call the Skill tool with it): the harness interface and its rules for a test, its fixtures and its assertions. This file adds only what is this repo's own.
- `node_modules/x4-mod-runner/README.md` (tiers, `--only`, run records, exit codes) and the harness's own header, `node_modules/x4-mod-runner/harness/x4modkit_harness/md/x4modkit_harness.xml`.
- The header of `checks/hh_swi_checks/md/hh_swi_tests.xml`, its harness section (`Timing`, `Harness_Run`, `Harness_Report`), and the three tests already on the harness as worked examples: `HQ_Spike` (fixtures, phases, a Test_Ended listener, a setup failure), `Load_Check` and `Helper_Loads` (one report, no fixtures).

## Setup

You are in your own worktree. `git fetch`, then confirm the integration branch (`origin/<integration>`, or the local branch if the orchestrator says it isn't pushed) is an ancestor of HEAD; if it isn't, `git reset --hard` to it. Work on `ticket/<n>`. Run `npm ci` if `node_modules` is missing: the pre-commit hook needs it.

## Build

Call the Skill tool with `mattpocock-skills:tdd`. Host-side changes get offline tests first. A self-test's offline checks are `npm test` (`tools/runner/tests-xml.test.mjs` reads `tests.xml` with the runner's own reader) and `npm run check`.

A run costs the orchestrator minutes to hours, and you never see one until it's back, so each test is right before it leaves you:

- Verify every Head Hunter cue, variable and order name against the installed Head Hunter, and every MD element and attribute against X4 8.00's XSD, both read from the install `X4_PATH` names (`~/.config/x4-modkit/x4.env`; the x4-modkit MCP tools read them for you).
- A test that proves a patch fix must be **seen to fail** on the build without the fix. A port re-proves its patch-fix tests in #86's patch-off run, so a port needs no seen-to-fail run of its own; a new patch-fix test does (say which commit to run it on).
- Each phase logs its live state through `Info` (below), so a test that runs out its limit is diagnosed from one run.

## The harness rules for a test

Each test in `hh_swi_tests.xml`:

1. **Is started by the harness.** Its cue is `instantiate="true"`, `namespace="this"`, fires on `event_cue_signalled`, and reads `event.param.$id` and its params (`event.param.$<name>`, from `tests.xml`).
2. **Reports once**, through the library `Harness_Report` with `Result` (`'PASS'`, `'FAIL'` or `'SKIP'`), `Expected` and `Saw`: the harness logs `test <id>: <result>: <expected> / <saw>`, the same detail the old runner logged. The harness signals `Test_Ended` inside that call, so `Harness_Report` is the last action of the cue that reports.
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
5. **Owns no timeout and no SETA.** No `*_Timeout` cue, no `delay` that reports a FAIL, no `toggle_timewarp`, no `Runner.$wait`, no `quit_to_desktop`. Its limits and speed are in `tests.xml`.
6. **Reads the run kind from `Run_Kind`** ('showcase' on the showcase tier's gamestart, else 'universe') and the timing switch's units from `Timing.$timer` (HunterTimer's interval: 1 min on fast timings, 10 min on real) and `Timing.$lifetime` (10 min or 45 min), for its own phases. `Runner.*` is the old runner's: don't read it.

## Porting a test

A port changes how a test reports, times out and waits, never what it asserts. For each test:

1. **Its id** is in the table below (the old runner's `Tests.$list` and the "Self-test runs" table of `docs/verification.md` already use it). Leave `Tests.$list` as it is; #85 deletes it.
2. **Its entry in `tests.xml`**, at the end of your ticket's block (before the block's end comment), in the old list's order:

   ```xml
   <test id="r19p-destroyed" cue="md.HH_SWI_Tests.Stand_Down" tiers="showcase universe real" speed="seta">
     <limit timing="default" value="16min"/>
     <limit timing="real" value="2h"/>
     <param name="ending" value="'destroyed'"/>
   </test>
   ```

   (values only to show the shape). `cue` is `md.HH_SWI_Tests.<its cue>`. Each field of its old `Tests.$list` entry other than `$id`, `$row`, `$cue` and `$runs` becomes a `<param>` with the same name (no `$`) and the same MD expression as its value (a string keeps its quotes: `value="'destroyed'"`; `class.ship_m`, `[...]`, `table[...]` and `100000Cr` as written), so the cue still reads `event.param.$<name>`.
3. **Its tiers** are its old `$runs`: `['showcase']` is `tiers="showcase"`; `['universe']` is `tiers="universe real"`; both is `tiers="showcase universe real"`. The split is also in the "Tiers" column of `docs/verification.md`'s "Self-test runs" table.
4. **Its limits**: one `<limit>` per timing its tiers run at: `default` for showcase and universe, `real` for real (a showcase-only test has no real limit). Work each out from the old test's timeout:
   - Find what ended it: its `*_Timeout` cue's `delay`, or the `$deadline`/`$limit` it set, in multiples of `Runner.$timer` and `Runner.$lifetime` (now spelled `Timing.$timer`, `Timing.$lifetime`), sometimes `(if Fast.$on then 3 else 12)` intervals or the give-up search (3 min or 20 min).
   - Evaluate it at both timings: **default** (fast timings on) `$timer` 1 min, `$lifetime` 10 min, the `if` multiplier 3, search 3 min; **real** (fast timings off) `$timer` 10 min, `$lifetime` 45 min, the multiplier 12, search 20 min.
   - A test whose phases each restarted `$deadline` gets the sum of its phases' budgets, worst case, since the limit runs from the test's start.
   - Add the fixed delays between its start and its report that the old timeout raced or didn't count (`HQ_Spike`: 1 min plus `HQ_Spike_Pass`'s 5 s is `65s`), and a fixed limit of its own (`Sure_Kill`'s 10 min to the end of a kill) where its phase waits on one.
   - Write it as an MD time (`65s`, `16min`, `2h`). A test that only reads state gets `10s`.
   - Say each test's working in your report.
5. **Its speed**: `speed="seta"` for a test that set `Runner.$wait` (it waited on Head Hunter's own timer or search under SETA in a real-timings run); `speed="realtime"` for every other one (write it: the schema's default is seta). SETA applies to the whole test at every timing, and a fight under SETA lands about a third of its damage, so a seta test's kills must end through `Sure_Kill` or `Player_Strike`; name any seta test that fights in your report.
6. **Its cue**: replace each `signal_cue_instantly cue="Report"` (and `Finish`, `HG_End`) with `Harness_Report`; move the clean-up that followed it (`Clear_Fixtures`, `HG_Clear`, `Hear` off, the spawn dropdown's faction, `General_Bounty_Clear`, ...) into the `XX_Ended` listener; delete the timeout cue and the `Runner.$wait` lines; and add an `Info` line where each phase starts, carrying the live state the old timeout's text gave. `HG_End`'s clean-up half is `HG_Clear` (same params less the report's); `Finish` stays for the tests not yet ported. A deadline that is part of what the row asserts (19+'s "the group empties within the lifetime plus two ticks") stays as the test's own check and reports FAIL with its reason; one that only stopped a stuck test goes.
7. **Its section's heading** in `hh_swi_tests.xml` says it is on the harness (`<!-- ===== ...; on the harness since #<n> ===== -->`), and `docs/verification.md`'s rows for it keep their text unless it named the old runner.

Other tickets port tests in the same files in parallel: change only your tests' sections, your block in `tests.xml` and your rows; leave the shared libraries, the harness section and `Tests.$list` alone (say in your report if one needs a change).

## Test ids

`r<row>[-<variant>]`: `r`, the row in `docs/verification.md` (`+` as `p`, `/` and `, ` as `-`, its letters' case kept), then a short lowercase variant where a row has several tests; `hq-spike` keeps its name. Typed unquoted in `--only` (no space, no `,` or `:`).

| Old id | New id | Ticket |
|---|---|---|
| `hq-spike` | `hq-spike` | #87 |
| `C2` | `rC2` | #87 |
| `H1` | `rH1` | #87 |
| `1, 4` | `r1-4` | #80 |
| `2` | `r2` | #80 |
| `3 at 2.0x` | `r3-2x` | #80 |
| `3 at 0x` | `r3-0x` | #80 |
| `5` | `r5` | #80 |
| `15a` | `r15a` | #80 |
| `15b` | `r15b` | #80 |
| `7 claim` | `r7-claim` | #80 |
| `8a hit then bailed` | `r8a` | #80 |
| `8b bailed unhit` | `r8b` | #80 |
| `8c L captured` | `r8c` | #80 |
| `6/10 lawful kills` | `r6-10-lawful` | #80 |
| `6/10 baddie victims` | `r6-10-baddie-victims` | #80 |
| `9 Classic Baddies` | `r9-classic-baddies` | #80 |
| `9 option text` | `r9-option-text` | #80 |
| `27` | `r27` | #81 |
| `28` | `r28` | #81 |
| `fix` | `rfix` | #81 |
| `H3` | `rH3` | #81 |
| `H4` | `rH4` | #81 |
| `H5` | `rH5` | #81 |
| `H6` | `rH6` | #81 |
| `H7` | `rH7` | #81 |
| `11, 12` | `r11-12` | #81 |
| `13` | `r13` | #81 |
| `14` | `r14` | #81 |
| `16, 17` | `r16-17` | #81 |
| `18` | `r18` | #81 |
| `19 roster` | `r19-roster` | #82 |
| `19 no HQ` | `r19-no-hq` | #82 |
| `19 lost sector` | `r19-lost-sector` | #82 |
| `22a lone M trader` | `r22a` | #82 |
| `22b fighters near` | `r22b` | #82 |
| `22c fighters out of range` | `r22c` | #82 |
| `22d lone M fighter` | `r22d` | #82 |
| `23 difficulty 1` | `r23-1` | #82 |
| `23 difficulty 2` | `r23-2` | #82 |
| `23 difficulty 3` | `r23-3` | #82 |
| `carrier` | `rcarrier` | #82 |
| `19+ destroyed` | `r19p-destroyed` | #83 |
| `19+ changed owner` | `r19p-changed-owner` | #83 |
| `19+ bailed` | `r19p-bailed` | #83 |
| `20 follow` | `r20-follow` | #83 |
| `20 give-up` | `r20-give-up` | #83 |
| `21` | `r21` | #83 |
| `24` | `r24` | #83 |
| `25 enabled` | `r25-enabled` | #83 |
| `25 disabled` | `r25-disabled` | #83 |
| `26 en` | `r26-en` | #83 |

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
- each test id you added, ported or changed: its tiers, speed, limits (with the working) and expected verdict;
- the exact run lines for the orchestrator, one per tier your tests need, e.g. `npm run selftest -- --tier showcase --only=r1-4,r2` and `npm run selftest -- --tier real --only=r15a`;
- any seen-to-fail run needed (a new patch-fix test), with the commit to run it on;
- any shared code you needed changed, and any deviation from the ticket.
