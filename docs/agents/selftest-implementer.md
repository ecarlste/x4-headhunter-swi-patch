# Implementing a self-test ticket

For an agent handed a ticket that adds or fixes self-tests, while an orchestrator runs the game. The orchestrator gives this file as the brief, with the ticket number, the integration branch and any run lines to fix.

## Read first

Your ticket (`gh issue view <n>`) and its parent spec, `AGENTS.md`, `docs/agents/building.md`, `CODING_STANDARDS.md`, `docs/adr/0001-in-game-rows-are-self-tested.md`, `GLOSSARY.md`, and `docs/agents/selftest-lessons.md`: every gotcha there was paid for with a run. The header of `checks/hh_swi_checks/md/hh_swi_tests.xml` says how to add a test, and its shared fixtures (`Make_Ship`, `Weaken_And_Attack`, `Sure_Kill`, `Strike_Until_Hit`, `Player_Strike`) are the ones to use.

## Setup

You are in your own worktree. `git fetch`, then confirm the integration branch (`origin/<integration>`) is an ancestor of HEAD; if it isn't, `git reset --hard origin/<integration>`. Work on `ticket/<n>`. Run `npm ci` if `node_modules` is missing: the pre-commit hook needs it.

## Build

Call the Skill tool with `mattpocock-skills:tdd`. Host-side changes get offline tests first. Each new self-test goes in `hh_swi_tests.xml` with its line in `docs/verification.md`'s "Self-test runs" table, and its row's eyes-and-ears half on the manual list (or dropped where it only restates the state half), as the ticket says.

A run costs the orchestrator minutes to hours, and you never see one until it's back, so each test is right before it leaves you:

- Verify every Head Hunter cue, variable and order name against the installed Head Hunter, and every MD element and attribute against X4 8.00's XSD, both read from the install `X4_PATH` names (`~/.config/x4-modkit/x4.env`; the x4-modkit MCP tools read them for you).
- A test that proves a patch fix must be **seen to fail** on the build without the fix: say which commit to install for that run.
- A timeout's text says what the test was waiting for and the live state of each ship it needs, so one failing run is enough to diagnose it.

Other tickets add tests to the same files in parallel: keep your additions in their own blocks and append them.

## Hard rules

- The orchestrator runs the game. You never launch X4, never run `npm run install-patch` or `npm run selftest`, and never write to the game install or the profiles.
- You never push, merge into the integration branch, or comment on or close issues.

## Before reporting

`npm test` and `npm run check` pass. Commit. Then `git fetch && git merge origin/<integration>`, resolve any conflicts, and rerun both. Report in under 200 words:

- branch, worktree path and head commit;
- each test id you added or changed, its runs (showcase, universe) and expected verdict;
- the ids to re-run, for the orchestrator's `npm run selftest -- [--universe] --only="<id>,<id>"` check before the full runs;
- any seen-to-fail run needed, with the commit to install for it;
- any deviation from the ticket.
