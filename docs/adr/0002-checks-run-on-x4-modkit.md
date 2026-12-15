# The offline checks run on x4-modkit

`npm run check` used to be this repo's own checker: its own well-formed, sel, base-diff (with a hand-kept load-order table), content id, own-MD and text-place checks, reading pinned, unpacked copies of vanilla and SWI. Three sibling mod repos each built the same tooling in their own way, so a bug found in one was fixed in one. The published `x4-modkit` package (core) now does that job, with each of this repo's past checker bugs pinned as a regression case. So the checks run on core: `npm run check` is a thin command that runs core's patch check over every load order the dependencies allow, with strict `if` from `x4-allowlist.json`, then core's layer-files check, on Head Hunter, SWI and vanilla read from the install `X4_PATH` names (core's config, `~/.config/x4-modkit/x4.env`), the one the game plays.

Only named repo-specific checks stay here, and each is either Head Hunter's own business or waiting on a named x4-modkit issue:

- the **copy check** and its hh-copy marker: the standing rule is this repo's;
- the **hunter roster comparison**: the patch's and the check helper's rosters are this repo's;
- the **content.xml policy** (each extension ships off; the dependencies that fix the load order are required, not optional): core checks only the id, and the required-dependency rule waits on x4-modkit#185;
- **three load-error lints** (a property lookup on a unit value, an unescaped `<t>` parenthesis, a cue with only non-event conditions): until x4-modkit#191 ships them in core.

The stack is passed explicitly: the check helper on top with the patch as an extra layer, both judged, and each self-test extension stacked on the helper and judged alone. Core's discovery (x4-modkit's ADR 0005) doesn't fit this layout: with no `X4_MOD_PATH` it finds five mod candidates and no test extension, since `hh_swi_checks` has no `tests.xml`.

Update, #52: the **`@`-with-`?` check** (an MD or AI script expression term combining `@` with `?`, which X4 refuses at load) is a repo check until x4-modkit#232 ships it in core. It moved out of `tools/selftest/repo.test.mjs`, so `npm run check`, `install-patch` and pre-push run it, over the patch's diffs too.

Update, x4-modkit 1.3.0 (#71): core's layer-files check took the three load-error lints (x4-modkit#191), so the repo's went. The required-dependency rule stays on another ground: x4-modkit#185 showed an optional dependency orders the load too, but a required one also keeps X4 from loading an extension whose dependency is missing (#70).

Update, #61: `npm run check` also runs core's reference check (`checkReferences`), which the old local checker never had: the ids the patch, the check helper and the self-test extensions use, against the merged install, over the same stacks as the patch check, judged in one report, each in its own load order only. Resolving a reference doesn't depend on the order the way a sel does, and every allowed order ran for over ten minutes on the real install. Each self-test extension keeps its own stack, at about 25 s an index build, because they never load together: one stack for all would resolve an id one defines for the others.

Update, spec #60 (#85): **discovery fits now, so the explicit stack went.** With the self-tests on x4-mod-runner, the three self-test extensions are deleted and the check helper is the one test extension (it has `tests.xml`, so it is never a mod candidate). Core's discovery (x4-modkit's ADR 0005) then finds the patch as the one mod and stacks the helper on it, both judged: the stack `npm run check` used to pass by hand. So `npm run check`, `npm run log` and the x4-modkit MCP tools use discovery, with no `X4_MOD_PATH` and no folder list in the repo; the reference check adds only the runner's harness extension, which the helper's tests name. The patch-off run's stub patch sits in a dot-folder, which discovery skips. A second extension folder would end discovery (two mod candidates) and the check would say it couldn't check, so one needs a decision first. A self-test run's own log check is the runner's, judging Head Hunter, the patch and the helper.

Update, #89: on x4-mod-runner 1.4.0 **a self-test run's log check leaves a line no layer owns as `info`** (x4-modkit#233), as the log reader already did: SWI's and the engine's start-up noise no longer fails a run, and the helper's own Lua lines need no allowlist entry. An error from a judged layer that names none of its layer's names isn't failed either; that trade-off is the runner's, accepted there. The repo's own `x4-modkit` moved to 1.4.1 with it, whose `at-optional` rule (x4-modkit#232, an operator ending a term since x4-modkit#242) agrees with the repo's `@`-with-`?` check on every case the repo tests. Both run for now; retiring the repo check is its own change.

Update, #95: **the repo's `@`-with-`?` check is retired.** Core's `at-optional` covers it, so `npm run check` fails an `@`-with-`?` term through core's layer-files check alone, tested on the repo check's own cases beside core's other load-error rules (`tools/offline-check/load-errors.test.mjs`). Core reads attribute values and the text of a diff op that sets one, not other element text, which holds no MD or AI script expression. That leaves the copy check, the content.xml policy and the hunter roster comparison as the repo-specific checks.

## Considered options

- **Keep the local checker and fix it alongside core.** Every fix would be made twice, and the local base-diff check only knew the load orders its table listed.
- **Let core discover the stack.** Before #85 it couldn't pick between five candidates, and pinning `X4_MOD_PATH` to one would have left the helper or the self-test extensions unchecked. Taken in #85, once the helper was the one test extension and the patch the one mod.

## Consequences

- The check judges whatever SWI version is installed, not a pinned one, because that's the version the game plays. The reference unpacks and `HH_PATH`, `SWI_PATH` and `X4_XSD_PATH` are retired.
- With no install configured or found, the check says it couldn't check (exit 2), distinct from a failure (exit 1).
- A self-test extension that ships no diff (the real-timings switch) has nothing for the patch check; its own files are still judged by the layer-files check.
- The command, the MCP `check_patches` tool and the patch-reviewer agent judge `if` the same way, because strict `if` lives in the allowlist file, not in an option.
