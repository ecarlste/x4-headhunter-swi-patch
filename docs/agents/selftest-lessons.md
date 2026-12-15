# Self-test lessons

What X4 and MD did to spec #42's self-tests in game, and the rule each one left. Read before writing, fixing or porting a self-test in `checks/hh_swi_checks/md/hh_swi_tests.xml`. Each lesson names the run that showed it; the fix commits on `spec/42-self-test-runner` name the same runs. Where a repo test or `npm run check` already enforces the rule, the lesson keeps only the reason, so a failing check makes sense.

How a test waits on X4's AI (kills, flight, contact) is a review rule: `CODING_STANDARDS.md`, "Self-tests that wait on X4's AI". How a test meets the harness (report, `Info`, limits, speed, `Test_Ended`) is `docs/agents/selftest-implementer.md`, "The harness rules for a test"; the lessons about it are in "On the harness" below.

## On the harness (spec #60)

The self-tests moved onto x4-mod-runner's harness in #87. These rules were set before the first harness run; the run that proves or breaks one gets named here.

### A test reports once, through `Harness_Report`, as the last action

The harness counts only the running test's first report (a second one, or one after the test ended, is logged `run info: late report` and not counted), so a test cancels or ends whatever else could report. The harness signals `Test_Ended` inside the report call, and the test's listener cancels the test's instance there, so nothing after `Harness_Report` in the same cue is sure to run.

### Sub-cues start after the root cue's actions

A test's `Test_Ended` listener is a sub-cue, so it isn't listening yet while the root cue's own actions run. A test that fails in its root cue (a fixture it couldn't make) clears its fixtures itself, reports, and cancels itself (`HQ_Spike`).

### The harness isn't there in play

The helper loads in play too, where nothing deploys the harness, so it depends on `x4modkit_harness` optionally and no cue that runs by itself names `md.X4Modkit_Harness`: `Harness_Run` starts only on the tiers' gamestarts, and a library outside a test reads the harness with `@` (`Run_Kind`). `tools/runner/tests-xml.test.mjs` enforces it for cues.

### A script's name must sit in its first 4 KB

x4-modkit reads an MD or AI script's name from its first 4096 bytes. A script it can't name owns no log line, so an error in it isn't judged and a run with a broken test can pass the log check (#87: `hh_swi_tests.xml`'s header grew past it, and the log reader's test that an MD error in a test fails the log broke). Keep a script's header comment short. `tools/runner/tests-xml.test.mjs` enforces it.

### Its own marker

The harness logs under `[hh-swi-test]`, not the helper's `[hh-swi-check]`, so a helper line such as `test <id>: PASS: ...` through `md.HH_SWI_Checks.Log` never reads as a harness verdict.

### SETA is per test, at every timing

`speed="seta"` puts SETA on for the whole test, in the default-timing tiers too, not only during a real-timings wait. A fight under SETA lands about a third of its damage, so a seta test's kills end through `Sure_Kill` or `Player_Strike`.

## Cue timing

### A cue that resets itself fires again in the same frame

A cue that runs `reset_cue cue="this"` while its conditions still hold fires again at once, so game time never moves on and X4 freezes (the first showcase run). Every self-resetting cue has a `<delay>` after its `<conditions>`. `tools/runner/tests-md.test.mjs` enforces it.

### `reset_cue` misses events raised in its own frame

A listener reset in the same frame as the action whose event it must catch never hears it (showcase run 6, 19+). Reset it seconds before that action. `set_owner` and `eject_npcs` raise their events at once; `destroy_object` raises them a frame later.

### `reset_cue` on a plain sub-cue of an instantiating cue fails

Inside an instantiated test, `reset_cue` on a sub-cue that isn't itself instantiated is refused ("Trying to perform `<reset_cue>` on non-instance cue ..., descendant of instantiating cue"), and the sub-cue stays done (showcase run 10: `BK_Died`, so 6/10's and 9's second kills went unheard). A sub-cue that must listen more than once is `instantiate="true"`.

### A sub-cue's delay starts with its parent's

A sub-cue activates when its parent fires, so its `<delay>` counts from then, not from whatever the parent's later actions set up (showcase run 10: H7's 1 s attack ran before the Black Sun spawn and shot the Rebel wreck). A sub-cue that needs something to exist waits on it in its conditions.

### Check-only cues need `checkinterval`, `checktime` or `onfail`

X4 refuses a cue whose conditions are all non-event ones ("Found non-event condition 'check_value', event condition required!", showcase run 10, `BP_Attack`). `npm run check` enforces it.

### A Hunter_Pick listener ends its test a second later

Head Hunter's SpawnHunters signals `Hunter_Pick` instantly, mid-pick. A listener that ends the test in that frame runs `Clear_Fixtures` under SpawnHunters, which then looks up a ship already gone (partial real-timings run p4: B left the wanted table, the difficulty lookup failed twice). A Hunter_Pick listener only notes the pick; the verdict comes a second later. `repo.test.mjs` enforces it.

## Ships and state

### A wreck still `exists`: read `isoperational`

A destroyed ship stays a wreck for a while, and `.exists` is true for it (showcase run 9: 14 never saw its wanted ship die). Test life and death with `isoperational`. A wreck also takes no orders: an order to one is a script error (showcase run 10, `Hold_Still` on H7's Rebel wreck), and so is one to a ship with no pilot.

### A player-owned SWI fixture has no engines

Under SWI a ship made with a level loadout for the player faction comes without engines, so it never reaches its victim (showcase run 9: 6/10's and 9's killers). A player-owned ship that must fly or fight is made as a faction's ship, then `set_owner` to the player: `Make_Ship`'s `Handover`. A hunt target that only sits there can be player-owned from the start.

### `destroy_object` without a killer leaves the killer null

A ship destroyed by `destroy_object` with no hit landed reports a null killer, so Head Hunter sees no one to credit or blame (showcase run 11: 9's and 14's kills read "killed by null"). A kill that Head Hunter must credit ends with the killer's own strike: `Player_Strike` (`apply_attackstrength` with the killer as attacker), or `Sure_Kill`, which finishes that way. `repo.test.mjs` holds rows 1-5 to it.

### A hunter group's orders: the leader's default order and the queue

With hunters out, a hunter's `order.id` is `Attack`, `Escort` or `HeadHunter`. HuntersCreated puts the leader's `HeadHunter` order in its default order; `.orders` is the queue only (showcase run 9: fix read the queue and saw no HeadHunter order). Read `.defaultorder` for the hunt's order, `.orders` for what is queued (Session 8 saw MoveDie queued).

### MoveDie: far from the player at once, in sight only by the orphan check

A hunter under MoveDie out of the player's sight is destroyed at once, with no killer, before a sampling cue sees the order (a universe run on a seen-to-fail build: 20 give-up). In the showcase sector, in sight, the group empties only when HunterTimer's orphan check clears it, about 10 min after the spawn on fast timings (showcase run 6, 19+). So a give-up counts "destroyed with no killer" as the give-up, and a test waiting for an empty group has HunterTimer on and waits the lifetime plus two timer ticks.

### An S pilot can bail on the lethal strike

At 1 % hull under a player hit, an S ship's pilot may eject before the kill. The bail takes Head Hunter's SCapturedHandler path instead of the claim (universe run 3 and seen-to-fail build 3: 7 claim paid with no relation step), and the bailed ship turns ownerless, so a later kill records an ownerless last victim (seen-to-fail build 2: H7). A victim whose kill is the point is `set_object_capturable` `false`; a test that can't do that names any bail in its verdict and gives the ship back to its faction. A fixture that only has to sit there as a player-owned wanted ship can bail too, with no lethal strike of the test's own (universe run 20261214-124729, #94: 19+'s B, an S ship made with no engines, bailed before the pick, nothing was left to pick and the test ran out its limit), so it gets a hull floor and `set_object_capturable` `false`, and a cue that fails the test at once, by name, if it's lost all the same.

### Head Hunter spawns hunters at the HQ sector's centre

LIB_Create_Ships places hunters at position 0,0,0 of the HQ's sector, not at the HQ. In a universe run the HQ can sit far from the centre, out of radar range of the spawn (universe run 7: 21's target 10 km from the HQ, no contact in 180 s). A target the hunters must find sits still near the sector centre, 5 km from it in 21.

### Head Hunter groups made at universe generation can be stale in a new game

`PapaCue` re-creates `global.$HHAllPlayerWanted` on `event_universe_generated`, after `TargetClaimed` may have bound to the old group. In play each HunterTimer tick resets `TargetClaimed`; a test that turns hunters off (`global.$HeadHunterHuntersEnabled`) resets `md.HeadHunterHunted.TargetClaimed` itself, as SD_Spawned does (showcase run 6). Any Head Hunter cue listening on a group made at universe generation may need the same.

## Expressions and files

### '@' can't be combined with '?'

X4 refuses `@$x?` at load ("'@' cannot be combined with '?'"), and the log reader fails the run on the error (showcase run 14: 15a/15b's timeout text). `?` alone already tolerates a missing value. `npm run check` enforces it (core's `at-optional`, #95).

### A property lookup on a unit value needs parentheses

`($p.$reward)Cr.formatted.default` is refused at load ("Property lookup on numeric unit expression not allowed, parentheses required", showcase run 9). Wrap the whole unit value: `(($p.$reward)Cr).formatted`. `npm run check` enforces it.

### A missing text id is a script error

`readtext.{page}.{id}` on an id that doesn't exist logs "Property lookup failed", and the log reader fails the run on it (showcase run 11: 18 read a missing id on purpose). A test reads only ids that exist. Written with a literal id, the same lookup is refused at load (showcase run 10); reading the id from a variable moves it to run time.

### '--' inside an XML comment makes X4 refuse the file

XML forbids `--` inside a comment, and X4 then refuses the whole file and every cue in it (universe partial run 1: a script the old runner generated for a partial run named its flag in a comment). `npm run check`'s well-formed check catches it in every file of the patch and the check helper, which are all the game loads from the repo now that no repo script writes MD (x4-mod-runner selects tests through `tests.xml`). A script that writes XML for the game, as `tools/play/play.sh` writes `content.xml`, needs its own test for it. Name a flag in a comment without its dashes.

### Text goes in the patch's own t/, parentheses escaped

`docs/agents/building.md`, "Text goes in the extension's own t/" (showcase runs 9 and 10).
