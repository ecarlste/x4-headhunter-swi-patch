# Building the patch and the check helper

What the repo can't tell you when you change `patch/hh_swi_patch/` or `checks/hh_swi_checks/`. Commands are in `package.json`.

## Configuration and the checks

The offline check runs on the `x4-modkit` package (core), as `docs/adr/0002-checks-run-on-x4-modkit.md` records. Configuration is core's:

- `X4_PATH`, the game install, is set once for every mod repo in `~/.config/x4-modkit/x4.env`. Head Hunter (its loose files), SWI (its catalogs) and vanilla are read from there; there are no path defaults in this repo and no reference unpacks.
- The repo's own `x4.env` (git-ignored, written by hand) may hold `X4_LOG` (the play profile's `debuglog.txt`) and `X4_MOD_PATH=patch/hh_swi_patch`, so the x4-modkit MCP tools resolve without arguments. No command needs the file: `npm run log` with no path reads `X4_LOG` from it or from the env (and exits 2 if neither sets it), so a path or the env does as well; `npm run check` passes its stack itself. `X4_PROFILE_ROOT` is the play and log-copy scripts' own setting (`docs/play-setup.md`), not core's. The MCP tools default to the patch alone: pass the stack when you want the check helper too.
- `x4-allowlist.json` at the repo root is core's allowlist file. Its `"strictIf": true` makes `npm run check`, the MCP `check_patches` tool and the patch-reviewer agent judge `if` the same way.

`npm run check` (`tools/offline-check/cli.mjs`) runs core's `checkPatches` in every allowed load order, then `checkLayerFiles`, on an explicit stack: the check helper on top with the patch under it, both judged; then each other extension under `checks/` (the self-test extensions) stacked on the helper and judged alone. Core's layer-files check also fails three load errors that each cost an in-game run (`unit-lookup`, `text-paren`, `nonevent-cue`, since x4-modkit 1.3.0, #71). It reads a cue a diff adds whole, but not a diff that only adds conditions to, or removes `checkinterval` from, a cue Head Hunter already has. Then core's reference check (`checkReferences`, #61) resolves the ids the patch, the helper and the self-test extensions use (macros, wares, factions, text, cues) against the merged install, once over the same stacks with x4-mod-runner's harness extension added (the helper's tests name its cues, #87), judged in one report, each stack in its own load order only (every allowed order ran for over ten minutes). Each self-test extension keeps its own stack, though each is one index build of about 25 s on the real install: they never load together, so an id one defines mustn't resolve another's. A fixture id the check must resolve is defined in the fixture install (`fixture-repo.mjs` defines the rosters' factions in vanilla). Then it runs the repo-specific checks, each Head Hunter's own business or waiting on core: the copy check (hh-copy), the `@`-with-`?` check (`tools/offline-check/at-optional.mjs`, until x4-modkit#232, #52), the content.xml policy (`enabled="0"`, required dependencies) and the hunter roster comparison (`tools/offline-check/roster.mjs`). The roster comparison checks the patch's `$HunterFactions` (Head Hunter's script as the patch leaves it, through core's merged view) against the check helper's `Roster` cue, so the self-tests check the factions the patch names; a faction only one side names fails. Exit 0 is a pass, 1 a failure, 2 couldn't check (no install configured or found). The real-install run takes minutes. Its command tests (`cli`, `copies`, `load-errors` and `at-optional`) share one fixture harness, `tools/offline-check/fixture-repo.mjs`: a fixture install from `x4-modkit/testing`, a fixture repo laid out as this one (with a minimal hand-written hunter roster), and the command spawned with only that install configured (`tools/isolated-env.mjs`, which the log reader's tests share). Head Hunter's id, the patch's and the helper's ids and folders, and `selftestDirs` (the self-test extensions' folders, which the check and the log reader share) live in `tools/ids.mjs`.

The MD and AI script errors the offline check catches, so they fail before a run: a file that isn't well-formed XML (a `--` in a comment included), an MD element `md.xsd`/`common.xsd` doesn't declare (names only, not attributes), a script not named after its file, duplicate cue names, a property lookup on a unit value without parentheses (`unit-lookup`), a cue with only non-event conditions and no `checkinterval`, `checktime` or `onfail` (`nonevent-cue`, within the limit above), an expression term that combines `@` with `?` (the repo's `@`-with-`?` check), and an id no layer defines, such as a missing cue or faction (core's reference check). It doesn't catch MD logic errors, such as a `Hunter_Pick` listener that ends its test inside Head Hunter's `SpawnHunters` frame (`docs/agents/selftest-lessons.md`), or the `--only` script `play.sh` generates, which isn't shipped (until #60).

A change to what `npm run check` or `npm run log` judges (a rule, a layer, the stack, the allowlist) updates, in the same change: `docs/verification.md`'s "Offline check" (for the check) and "Failure rule" (for the log), GLOSSARY's "Judged layer", and ADR 0002 (`docs/adr/0002-checks-run-on-x4-modkit.md`). In #71 two of these were missed until review.

The content.xml policy (`checkContent` in `tools/offline-check/check.mjs`, on core's `parseContentXml`) covers the patch, the check helper and the self-test extensions. Core checks only each `content.xml` id against its folder; the rest is the play setup's own assumption. Each extension ships `enabled="0"`, since only the play profile turns it on (`tools/play/play.sh`). The dependencies that fix its load order (`REQUIRES` in `tools/offline-check/check.mjs`) are required, not optional. An optional dependency would order the load as well while it's installed (x4-modkit#185), but a required one also stops X4 loading the extension when Head Hunter, SWI or the patch is missing (#70).

`npm run log` (`tools/log-reader/cli.mjs`) runs core's `checkLog` on the helper over the patch with the self-test extensions beside it, judging Head Hunter, the patch, the helper and the self-test extensions, with the known-harmless list as the `log` entries in `x4-allowlist.json`. With no argument it reads the log `X4_LOG` names. It needs the configured install (`X4_PATH`) as well, because core's `checkLog` builds the stack to know which layer owns a line: without one it exits 2 even when given a log. A line no layer owns, mostly the game's and other mods' noise, is info (core's `unowned: "info"`), counted and not failed; so a self-test extension must be in the stack for its errors to fail the log (#71). It judges the self-test verdicts itself, on core's `readLog`, until #60 moves the self-tests onto `x4-mod-runner`. Exit 0 / 1 / 2 as for the check. A change to the reader is compared against real logs, not only the fixtures: the play log `X4_LOG` names, and the self-test runs' copies in `.scratch/logs/runN-debuglog.txt`.

## Only our own work

The repo holds selectors and content written here, never Head Hunter's files, whole or in part. Read Head Hunter from the install at run time, and write test fixtures by hand. `CODING_STANDARDS.md` has the rule and the judgement a review applies. The copy check in `npm run check` (`tools/offline-check/copies.mjs`) flags exact copies unless an `hh-copy` marker gives the reason. It reads Head Hunter from the install `X4_PATH` names through core's stack and source readers (loose files and catalogs alike). It stays in this repo because the standing rule is Head Hunter's own business; a generic "identical to a lower layer" helper in core waits until a second repo wants one. Core doesn't expose a diff's ops or the comment above one, so the check parses the repo's diffs with `@xmldom/xmldom`.

## The install and the profiles are read-only

The game install and the X4 profile folders belong to the user. Read them; leave every byte as it is. A script that writes there (such as `tools/play/play.sh` or `tools/install/install.sh`) is tested against temp folders passed in through its env overrides, as `tools/play/play.test.mjs` does. The one exception: when the user asks, run `npm run install-patch` to install the patch and the check helper, then check the installed folders against the repo. Launching and playing are the user's steps.

## A new in-game row comes with a self-test

A change that adds or changes an in-game row in `docs/verification.md` adds or changes that row's self-test in the same change (decision in `docs/adr/0001-in-game-rows-are-self-tested.md`). The row's state half passes when its self-test logs PASS in a run the user launched, and the log has no failing line under the failure rule in `docs/verification.md`. Its eyes-and-ears half, if it has one, goes on the manual list and passes only when the user saw or heard it. A self-test that proves a patch fix must also be seen to FAIL once on the build without the fix. Launching a run is the user's step, or yours when they ask. Leave a new row's run cell empty until a run has proved it, and hand over the self-tests your change must pass.

## Self-tests and a self-test run

**Moving onto x4-mod-runner (spec #60; #85 rewrites this section).** `npm run selftest -- --tier <showcase|universe|real> [--only=<id>,<id>]` now runs the tests `checks/hh_swi_checks/tests.xml` declares through x4-mod-runner and its harness, which deploys the patch and the helper itself (no `npm run install-patch`) and leaves a run record; the helper holds the tiers' gamestarts (`libraries/gamestarts.xml`) and depends on SWI and, optionally, the harness. A test on the harness follows `docs/agents/selftest-implementer.md`; the rest of this section is the old runner's, now `npm run selftest:old`, until the port tickets (#80-#83) and #85.

Self-tests live in `checks/hh_swi_checks/md/hh_swi_tests.xml`; its header says how to add one (an entry in `Tests.$list`, a cue that signals `Report` once, its own fixtures and a limit in multiples of the timing switch).

- Writing or fixing a self-test, or reading why one failed in game: read `docs/agents/selftest-lessons.md` first, the MD and X4 gotchas earlier runs hit.
- Handing self-test tickets to implementer agents while you run the game: brief them with `docs/agents/selftest-implementer.md`.

`docs/verification.md`, "Self-test runs", says how to run and read one; in short:

- `npm run install-patch` (when the user asks), then `npm run selftest` (showcase run) or `npm run selftest -- --universe`. It launches X4, which runs the tests and quits; then it copies the log to `.scratch/logs/runN-debuglog.txt` and ends with `npm run log`'s result. Run it as a background command: a showcase run takes minutes, a universe run much longer.
- Read the end of the reader's output: `self-tests: N passed, M failed, K skipped`, one line per verdict (`<expected> / <saw>`), then `N failing`. Exit 0 is a pass; a `FAIL`, a test with no verdict, a missing `test run:` line or a failing error line is not.
- To retry a few tests after a fix, `npm run selftest -- [--universe] --only="<id>,<id>"` runs only those in one launch (ids from `Tests.$list`). A partial run is never a verdict: the final commit needs full runs.
- A new run kind or self-test gamestart is a new extension id: it goes in `play.sh`'s lists (below), `install.sh`'s `FOLDERS`, and `REQUIRES` in `tools/offline-check/check.mjs` (`npm run check` finds it under `checks/` itself).
- Head Hunter's cue, variable and order names a test relies on come from the installed Head Hunter (under `X4_PATH`), and every MD element and attribute from X4 8.00's `md.xsd`/`common.xsd` (the x4-modkit `schema` tool reads them from the install); `npm run check` checks element names only, so read the attributes there.

## Research notes

Earlier tickets' findings live on `research/<name>` branches, each as `research/<name>.md`, never merged. List them with `git branch --list 'research/*'` and read one with `git show research/<name>:research/<name>.md`.

## Text goes in the extension's own t/

X4 reads an extension's text only from its own `t/` folder, never from `extensions/<id>/t/` (showcase run 10's log loads no file there), so a change to Head Hunter's text gives the line again in `patch/hh_swi_patch/t/`, on Head Hunter's page and id. Write a parenthesis as `\(` `\)`: X4 drops an unescaped `(...)` as a comment. `npm run check` checks both: core fails a file the game never reads (`unread`), and core's layer-files check fails an unescaped parenthesis (`text-paren`).

## A new extension id goes in the play lists

When a change adds an extension or changes an id in a `content.xml`, update `ON` and `OFF` at the top of `tools/play/play.sh` in the same commit; the script checks the lists itself.

## The guardrail hooks

`docs/verification.md`, "The pre-commit guardrail", says what `.githooks/pre-commit` (the fast tests, seconds) and `.githooks/pre-push` (the whole `npm test`, the real-install check included, minutes) do and how to enable them. Enable them in this repo's config only, never globally. Keep the pre-commit hook to seconds: a check that reads the real install belongs in pre-push. A test that spawns a child passes it a cleaned environment:

- a child `git` drops every `GIT_*` variable, which the hook inherits from the commit and would point the child at this repo, as `tools/hooks/hooks.test.mjs` does. The exception is a child `git` that reads this repo itself: it keeps them, so that `GIT_INDEX_FILE` points it at the index being committed, as `tools/offline-check/retired.test.mjs`'s scan does;
- a child `node --test` drops `NODE_TEST_CONTEXT`, which would send its report to the outer runner, as `tools/play/skip.test.mjs` does.
