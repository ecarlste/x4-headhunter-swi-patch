# Verification

The checklist for the patch: one row per check, one dated column per run. "Works as advertised" is signed off by a **full pass** (every row, focused and smoke) with the check helper's timing overrides **off**. The decisions behind it are in #13 and the spec, #18 (Testing Decisions). Terms are in [GLOSSARY.md](../GLOSSARY.md).

Nothing here is marked passed unless a run in game saw it. An empty run cell means not run.

## The patch

- **Extension id and folder: `hh_swi_patch`.** In this repo it lives at `patch/hh_swi_patch/`; installed, at `extensions\hh_swi_patch\`. The id and the folder are the same string, so a dependency (by id) and a path (by folder) can't be confused. It pairs with the check helper `hh_swi_checks` (`checks/hh_swi_checks/`), and the `patch/` and `checks/` folders keep the two extensions side by side at the repo root.
- `content.xml`: `<dependency version="800"/>`; `ws_2992233767` (Head Hunter) and `SW Interworlds` (SWI) required; `ws_2042901274` (SirNukes) optional. Content ids, not folder names, so the patch loads after all three. It ships `enabled="0"`; `tools/play/play.sh` turns it on in `90000401`.
- Its diffs of Head Hunter go under `patch/hh_swi_patch/extensions/chillheadhunter/...`, Head Hunter's **folder** name. That this reaches Head Hunter's loose (non-`.cat`) files is what C1 settles.
- Its own cues, written here, are in `patch/hh_swi_patch/md/hh_swi_patch.xml` (mdscript `HH_SWI_Patch`), such as the player-hit stamp behind S/M capture pay (#28).

## Offline check

Before every install of the patch or the helper:

```
npm install        # once
npm run check      # or: node tools/offline-check/cli.mjs [extension folder ...]
npm test           # every test under tools/, including the same check as a test
```

### The pre-commit guardrail

`.githooks/pre-commit` runs `npm test` and `npm run check` before every commit and refuses the commit when either fails, showing that command's output. Without `node_modules` it refuses with "run npm install". Enable it once per clone:

```
git config core.hooksPath .githooks
```

It checks the working tree, not only what is staged. Its tests are in `tools/hooks/`.

It checks `patch/hh_swi_patch/` and `checks/hh_swi_checks/`:

- every XML file is well-formed (strict UTF-8, then a strict parser: X4 skips a file it can't parse);
- every file under `extensions/chillheadhunter/` is a `<diff>` of a file that exists in the installed Head Hunter, and each op's `sel` matches **exactly one** node there (X4 silently skips an op whose `sel` matches nothing);
- an op's `if`, when it has one, holds on the installed file: a path matches exactly one node, a `not(path)`'s path matches none;
- every base-game diff (`libraries/*.xml`, such as the patch's `libraries/equipmentmods.xml`, #25) on vanilla 8.00 (+ Timelines) patched by Head Hunter's and SWI's diffs, in **both** orders (they don't depend on each other, #5): each op that runs matches exactly one node, and a guarded add (`if="not(path)"`) leaves its path matching exactly one node whether it ran or was skipped, so the radar mod entry exists once either way. Vanilla and SWI are read from their unpacked copies (`X4_PATH`, default `/mnt/e/x4-dev/reference/x4-8.00`; `SWI_PATH`, default `/mnt/e/x4-dev/reference/mods/swi-0.91hf1/ext02`);
- the extension's own MD scripts (`md/*.xml`, such as the helper's cues): each is an `<mdscript>` named after its file, its cue names are unique, and every element is one X4's `md.xsd`/`common.xsd` declares (catches a misspelt action). The schema is read from the unpacked vanilla game (`X4_XSD_PATH`, default `/mnt/e/x4-dev/reference/x4-8.00/base/libraries`);
- `content.xml`: the id is the folder's name, it ships `enabled="0"`, and it requires (not optionally) what it loads after: the patch requires Head Hunter and SWI; the helper requires the patch, Head Hunter and SirNukes.

Head Hunter is read from the install at run time (`HH_PATH`, default `/mnt/e/SteamLibrary/steamapps/common/X4 Foundations - 8.00/extensions/chillheadhunter`), never copied into the repo. The test `tools/offline-check/repo.test.mjs` also requires that install to be version 2.0.8 (`version="208"`), and is skipped where Head Hunter isn't installed. The checker's own tests use hand-written fixtures only.

It can't tell whether an op does what it should. Only the rows below can.

## Setup

- **Install and profile:** the play setup in [play-setup.md](play-setup.md): profile `90000401` on the shared X4 8.00 install, the mods in the install's shared `extensions\` with their default off, launched with `tools/play/play.sh`. The log is `…\Egosoft\X4\90000401\debuglog.txt`.
- **Mods:** SWI 0.91 HF1, Head Hunter 2.0.8, SirNukes Mod Support APIs 1.95, and the patch at the commit under test (copy `patch/hh_swi_patch/` to `extensions\hh_swi_patch\`, replacing the old folder). Reaper's Ship Pack, A Pirate's Life and Mycu's tooltips stay off.
- **Start:** a fresh SWI new game on a standard SWI start (not a custom start) in `90000401`. Write the start's name in the run's column. `swibh`'s series saves are never used.
- **Saves:** save before each group of checks (general bounties, wanted bounties, hunter groups, UI), named after the group and the run, so a failed check can be retried from there.
- **The check helper:** `hh_swi_checks` is on only while checks run, never in play. See [The check helper](#the-check-helper) below. Its timing overrides are on for quick runs and **off** for the signing-off full pass. Fast timings are **on** in every new game the helper is in, so before the full pass, and before any check that needs Head Hunter's real timings, press "Fast timings on/off" once and check the log says `[hh-swi-check] fast timings off: …`, then save.

## The check helper

`hh_swi_checks` (`checks/hh_swi_checks/`, #22) is a test-only extension: `[hh-swi-check]` log lines and shortcut buttons, so checks are quick and their results visible. It holds only content written here. Its `content.xml` ships `enabled="0"` and requires the patch (`hh_swi_patch`), Head Hunter and SirNukes (its menu is a SirNukes Simple Menu API options menu).

- **Install:** copy `checks/hh_swi_checks/` to the install's `extensions\hh_swi_checks\`, replacing the whole folder each time it changes (run `npm run check` first). It stays installed between check runs; being installed doesn't load it.
- **Switch it on** for a check run: `tools/play/play.sh --checks`. That writes `hh_swi_checks` as on in `90000401`'s `content.xml` (and refuses if it isn't installed).
- **Switch it off** for play: `tools/play/play.sh` with no flag writes it as off. The script rewrites the profile's `content.xml` at every launch, so the last launch's flag decides; there's nothing to undo by hand. No other profile has an entry for it, and its default is off, so it loads nowhere else.
- **Its menu:** Options > Extension Options > **HH SWI checks**. Each line is one button ("Run"). Buttons that act on "the targeted ship" use your current target (`player.target`).
- **Its log lines** start with `[hh-swi-check]`. The log reader (`npm run log`, see [Failure rule](#failure-rule)) prints them in order; `grep -n '\[hh-swi-check\]' "$LOG"` works too.

| Button | What it does | Log line |
|---|---|---|
| Make the targeted ship wanted | Puts your target on Head Hunter's wanted table and board at a fixed 100,000 Cr, last victim faction `galempire`. Player-owned targets also join Head Hunter's player-wanted group. | `[hh-swi-check] make wanted: <id> <name> (<owner>) is now wanted, value 100,000 Cr, …` (or why not: no ship targeted, already wanted, no wanted table yet) |
| Print the wanted table | Writes a count line, then one line per entry in Head Hunter's wanted table | `[hh-swi-check] wanted table: N entries; …` then `[hh-swi-check] wanted: <id> <name> (<owner>) value … Cr, last seen …, last victim faction …, on the board true/false, exists …` |
| (dropdown) + Set value (#25) | The dropdown chooses a board value, one per hunter difficulty: 100,000 Cr (1), 1,500,000 Cr (2), 6,000,000 Cr (3). "Set value" sets your target's board value (its wanted table `$value`) to it. Only for a ship that's already wanted. | `[hh-swi-check] set value: <id> <name> (<owner>) value … Cr, was … Cr; hunters at it get difficulty N` (or why not: no ship targeted, not wanted); choosing logs `set value: chosen … Cr` |
| Send hunters now (#24) | Picks the player-owned wanted ship with the highest board value and signals Head Hunter's `SpawnHunters` at it, as `HunterTimer` would (the patch's pick filter applies). Only while no hunter group is out. | `[hh-swi-check] send hunters: at <id> <name>, board value … Cr …` (or why not: no player-owned wanted ship, a hunter group is already out), then the pick and hunt-target lines below |
| (dropdown) + Destroy HQ (#24) | The dropdown chooses one of the 13 roster factions; "Destroy HQ" destroys that faction's HQ station (`destroy_object`). X4 picks a new HQ within about 5 min (`CheckHQStatus`), so send hunters soon after. | `[hh-swi-check] destroy HQ: <faction> HQ <id> <name> in <sector> (sector owner …) destroyed; …` (or `… has no HQ right now`); choosing logs `destroy HQ: chosen faction <id>` |
| Pin hunters to that faction on/off (#26) | Pins every hunter pick to the faction chosen in the "Destroy HQ" dropdown, while the patch's pick filter keeps it (active, with an HQ); pressed again with that faction chosen, clears the pin. Choosing a faction whose HQ is near the target keeps the hunters' trip short. Saved with the game. For testing only: row 19 and the full pass (#30) need it **off** ("Print the wanted table" shows `pin hunters: off`). | `[hh-swi-check] pin hunters: pinned to <faction> (<name>), HQ <station> in <sector>; …` / `pin hunters: off, …` |
| Fast timings on/off (#24) | Flips the helper's one timing switch and logs the new state (see [Timing overrides](#timing-overrides)) | `[hh-swi-check] fast timings on: …` / `fast timings off: …` |
| Force-bail the targeted ship (#28) | The crew of your target bail out now (`eject_npcs` with `force`), so Head Hunter's S/M capture handler runs if the ship is wanted. Refuses player-owned and XS ships. | `[hh-swi-check] force-bail: <id> <name> (<owner>), wanted true/false, value … Cr, last player hit at <time or null> (now <time>)` (or why not: no ship targeted, player-owned, XS) |

"Print the wanted table" also prints the last hunter pick (`last hunter pick, at player age …: …`, or `none yet`), one `roster: <faction> active …, HQ … in … (sector owner …)` line per roster faction (to find an HQ in a sector its faction lost), `fast timings on/off` and `pin hunters: <faction>|off`.

**Log lines from Head Hunter's cues** (#24): every time `SpawnHunters` picks (from `HunterTimer` or "Send hunters now"):

- `[hh-swi-check] hunter pick: <faction> (<name>), HQ <station> in <sector> (sector owner <id>); N of 13 roster factions eligible; skipped <faction> (inactive|no HQ) …`, or `hunter pick: none: no roster faction is active with an HQ, no hunter group this time; …`
  With a pin set, the pick line ends `; pinned to <faction>`, or `; pin <faction> not eligible, picked from the eligible`.
- `[hh-swi-check] hunt target: <id> <name> (<owner>) in <sector>, board value … Cr, player-owned …`

Log lines the helper adds to Head Hunter's own cues (#28):

- after a wanted claim pays (destroy): `[hh-swi-check] claim: <id> <name> destroyed by <id> <name>, board <value> Cr, paid <reward> Cr, reputation to <faction id>`;
- after an S/M capture (bail) of a wanted ship: `[hh-swi-check] capture: <id> <name> bailed, board <value> Cr, reward <reward> Cr, last player hit at <time or null> (now <time>), paid true/false`.

Log line the helper adds to Head Hunter's general bounty handler (`DeathWatcher`, #46), once per kill it tracked:

- `[hh-swi-check] general bounty: <id> <name> killed by <id> <name> in <sector> (owner <id>): multiplier <m>, base <money> Cr, bonus <bonus> Cr, paid <paid> Cr, payer <faction id or The Intergalactic Bounty Fund>; reputation to the owner true/false (gain <gain>)`, or `…: nothing paid (multiplier 0); …`.

### Timing overrides

One switch, `md.HH_SWI_Checks.Fast.$on`, **on** by default in a game the helper is in; the "Fast timings on/off" button flips it at run time. Each override chooses its short value when it's on and Head Hunter's own value when it's off (#24):

| What | Fast (on) | Head Hunter (off) | Takes effect |
|---|---|---|---|
| `HunterTimer` | every 1 min, 100% chance | every 10 min, 25% chance | at once |
| Hunter search give-up (`timetocamp`) | 3 min | 20 min | from the next hunt (read when the hunt's order starts) |
| Hunter lifetime (orphan clean-up in `HunterTimer`) | 10 min | 45 min | at once |

`HunterTimer`'s `checkinterval` can't switch (X4 wants it constant), so the helper sets it to 1 min, and with fast timings off a gate lets it through only once in the minute after each tick of the helper's own 10-minute clock: Head Hunter's 10-minute cadence, to within a minute. The cadence keeps the helper clock's phase, not Head Hunter's: `Slow_Clock` starts 30 s after the helper does, `HunterTimer` 30 s after Head Hunter's cue does, so with fast timings off a pick lands up to a minute after a `Slow_Clock` tick, and the first one after switching off can come anywhere from under a minute to about 11 minutes later (Head Hunter alone would also wait up to 10). Don't time a row from the button press. The signing-off full pass (#30) presses "Fast timings on/off" once, checks the log says `off`, and saves.

## Self-test runs

In-game rows are proved by **self-tests** (spec #42, [ADR 0001](adr/0001-in-game-rows-are-self-tested.md)): the helper's second script, `checks/hh_swi_checks/md/hh_swi_tests.xml`, sets up a row's scenario, reads the game state and logs a verdict. A row's state half passes when its self-test logs `PASS` in a run the user launched (or Claude, when asked) and the log reader finds no failing line; its eyes-and-ears half stays a manual check.

**Run them** (close X4 first; install with `npm run install-patch` after any change to `checks/`):

```
npm run selftest                  # showcase run: SWI's one-sector showcase galaxy, quick to load
npm run selftest -- --universe    # universe run: a standard SWI start in the full galaxy
```

It runs `tools/play/play.sh --checks --selftest` (`--selftest=universe`), which switches on the helper and exactly one of the two self-test gamestarts, `hh_swi_selftest_showcase` or `hh_swi_selftest_universe` (`checks/hh_swi_selftest_*/`: a `nosave` gamestart in SWI's group 9 and an autostart Lua that starts it from the main menu). X4 starts the test game by itself, runs every self-test that run can run, one at a time, and quits to the desktop. If it runs past its limit (45 min showcase, 2 h universe; `HH_SELFTEST_LIMIT` seconds overrides), `play.sh` kills X4 and the run fails. Once X4 has exited, the log is copied to `.scratch/logs/runN-debuglog.txt` (git-ignored; a copy is named from the log's first line, so a relaunch never overwrites an older run) and read with `npm run log`, whose result the command ends with: exit 0 only when every verdict is `PASS` or `SKIP`, the run closed, and no error fails the [failure rule](#failure-rule).

**Read it.** Each self-test writes `[hh-swi-check] test <id>: start`, then exactly one `[hh-swi-check] test <id>: PASS|FAIL|SKIP: <expected> / <saw>`, and the run ends with `[hh-swi-check] test run: N passed, M failed, K skipped`. The reader lists the verdicts under `self-tests: …` at the end, counts each `FAIL` as a failing line, and fails a test with a `start` and no verdict, or a run with no closing `test run:` line (a stall, a crash, a kill). A `PASS` with a new MD error in the same log is still a failed run. A timeout reads `FAIL … timed out waiting for <what>`. Lines starting `self-tests:` are the runner's notes (the HQ fixture, the targets made, how each hunt was ended). Re-read a kept copy with `npm run log -- .scratch/logs/runN-debuglog.txt`.

**One test in a game you're in:** "HH SWI checks" menu, the "Run self-tests" row: the dropdown chooses every self-test this game can run (a game in the showcase galaxy counts as a showcase run, any other as a universe run) or one row's, and the button runs them. It never starts on its own, doesn't quit the game, and its fixtures (ships, an HQ station in the showcase galaxy) are made and destroyed by the tests. Don't save a game mid-test.

**Time limits** are multiples of the [timing switch's](#timing-overrides) values, not fixed seconds: with fast timings on, a hunter group gets one `HunterTimer` interval (1 min) to spawn, one for its stand-down orders, the hunter lifetime (10 min) to empty, and three intervals for the next pick; with fast timings off, the same multiples of Head Hunter's own values (the next pick gets 12 intervals at its 25% chance). A test pins hunters, turns Head Hunter's hunters option off while it sets up a hunt, and the runner restores the pin, the fast-timings switch and that option after each test.

| Test | Runs | Sets up | Passes when |
|---|---|---|---|
| `hq-spike` | showcase | Hapes (active in SWI's factions) gets a station made its HQ (`create_station`, `set_faction_headquarters`); hunters pinned to it; "Send hunters now" at a player-owned wanted S ship near it | the pick lists Hapes as eligible and a hunter spawns in the HQ's sector. If it can't pass (inactive factions with god off, or the HQ refused), the hunter self-tests become universe-only and the spec says why |
| `19+ destroyed`, `19+ changed owner`, `19+ bailed` | showcase, universe | near a roster faction's HQ (the showcase's made one, or the first active roster faction with an HQ), two player-owned wanted ships: A (M) and B (S, cheaper); "Send hunters now" at A; once the group is out, A's hunt ends by `destroy_object`, `set_owner` to the HQ's faction (a sale or an NPC capture) or `eject_npcs` (a bail) | every hunter gets `MoveDie`, the hunter group empties, and the next hunt target (`HunterTimer`'s own pick, the most valuable player-owned wanted ship) is a player-owned ship other than A |
| `27` | showcase, universe | two player-owned wanted ships near the player: A (200,000 Cr, last victim `galempire`) and B (100,000 Cr, last victim `newrepublic`); hunters off; Head Hunter's `BuildHunterLuaTable` signalled as opening the map does, and the list it gives the map tab (`player.entity.$headhunterWantedShips`) read | the list has one entry per board ship, each with the value, last-seen sector and last-seen time the tab's sorts and location filter read; A's and B's entries carry their own name, id code, value, sector and last victim faction (the faction filter's key and the "Wanted by" column), an SWI faction with a short name |
| `28` | universe | two wanted ships near the player: K, last seen in the player's sector, and U, whose board entry is last seen in a sector unknown to the player; the tab's list read as for `27` | K's entry names the player's sector, known to the player (the row a double-click centres the map on); U's names the unknown sector, not known to the player (the tab shows "Unknown sector" and the row can't be clicked). SKIP if every sector is known. Not in the showcase run: its one sector is known |
| `1, 4`, `2`, `3 at 2.0x`, `3 at 0x`, `5` | showcase | the showcase sector given an SWI owner (`galempire`) for the test; a player-owned, NPC-piloted `galempire` S fighter 40 km from the player's ship, with an `Attack` order on a Black Sun S ship 3 km from it (hull lowered with `set_object_hull`, made hostile to the player and to the owner). Each sets "General Bounty Multiplier" (1.0x, 2.0x or 0) and "Gain reputation from kills" (off for `5`), and restores both and the sector's owner after. Head Hunter's kill handler (`DeathWatcher`) reports each kill through the helper's `general bounty:` line; the kill gets five timing-switch intervals | `1, 4`: a bounty for this kill by this attacker in this sector, a payer named, a base above 0, a bonus of 0, the player's money up by the amount paid. `2`: paid, the payer is the sector owner, its reputation path ran and the player's relation to it went up. `3 at 2.0x`: paid, the bonus equals the base. `3 at 0x`: the handler ran and paid nothing, the money unchanged. `5`: paid, no reputation path, The Intergalactic Bounty Fund pays. Smoke rows: no patch fix, so no seen-to-fail run |

### Eyes-and-ears checks

What a self-test can't see: the screen and the speakers. Run once per full pass, by hand; each item passes only when the user saw or heard it.

- **27 (the map's Head Hunter tab):** the tab has its icon in the right sidebar; its table has the columns Wanted ship, Reward, Last spotted, Wanted by; "Only known sectors" drops the "Unknown sector" rows, one SWI faction shows only its posts, each of the three sorts reorders the rows; no `attempt to index` or `Widget setup error` in the log. The table's data is self-test `27`; the drawing, filters and sorts are Head Hunter's Lua, which MD can't drive.
- **28 (double-click):** double-clicking a row in a known sector centres the map on it; an "Unknown sector" cell is greyed and its row can't be clicked. Which sector each row names, and whether the player knows it, is self-test `28`.
- **General bounties (rows 1-5, #46).** After one kill at 1.0x (row 1, e.g. a "Spawn S" Black Sun ship from the helper killed in the player's ship): the logbook has an "Earned General Bounty" entry naming the attacker, the victim, the sector and the payer, with its money and a bonus of 0. Dropped as restating the self-tests: the transaction log's money (rows 1, 3, 5), the Factions menu's relation (rows 2, 5), and row 3's "no entry" at 0 (no payment means no entry: the two are in the same branch of Head Hunter's handler).

## Row format

Each row has: **#** (the id used in issues), **tier** (F = focused: a feature the patch changes or that was dead before it; S = smoke: a feature the patch doesn't touch, one action and one expected result), **action**, **expected result**, the **log line** to look for in `debuglog.txt` (or "none"), and one cell per run: `pass`, `fail` (with a note or issue link), or empty for not run. "Helper" means a `[hh-swi-check]` line or a helper button.

Rows are added by the build ticket that changes the feature they check; each ticket lists the rows it must pass.

## Runs

One column per run in the check tables, keyed by the run's letter.

| Run | Date | X4 | SWI | Head Hunter | SirNukes | Patch commit | Helper / timings | Start | Notes |
|---|---|---|---|---|---|---|---|---|---|
| A | 2026-11-24 | 8.00 (590967) | 0.91 HF1 | 2.0.8 | 1.95 | 99e3f31 | helper off (Session 1); per-ticket sessions, fast timings from H1 on | x4ep1_sw_hapes_noble | quick per-ticket runs (sessions 1-11); a later session in a new game notes its start here. Session 5 restarted in a new x4ep1_gamestart_anoat game (H4 rerun, rows 1, 2, 4), then x4ep1_sw_ascendancy (row 3 on). Session 7 in a new x4ep1_sw_rep_trader game (row 22(a)), then a `custom_creative` game for the fighters and credits (22(b) on): a creative start changes only starting relations and assets, and SWI's factions and stations are set up as usual. At difficulty 1, M and L hunters spawn without their shield mod: SWI's M/L shields have no recharge delay for Head Hunter's delay mod to cut (#36, deferred; its error is known-harmless until fixed). Hunters under fire can log `Error in AI script headhunter …: Property lookup failed: $debugchance`: Head Hunter's `HeadHunter` order declares no `debugchance` param, which the vanilla attacked handler reads; only an off-by-default debug line is lost (#37, deferred; known-harmless until fixed). L hunters seen (carrier row): `hapan_l_macro` (HAP Battle Dragon), a carrier, so #38, spawned with an empty hangar (save checked); `dreadnaught_alliance_macro` (HUTT Dreadnought), type expeditionary, from a later timer hunt at the same Enforcer. The TIE/rp (`tie_reaper_macro`) spawns as `ship_s` for an M slot. Session 8 (row 24): a valarian hunter, QOQ-784 PIR ARC-170 (`arc170_macro`), spawned with no engines (`GenerateLoadout(): 'arc170_macro' ... no compatible items available`, SWI's faction loadouts) and, in a later save, no pilot; Head Hunter's orphan check cleared its group after 5 min and the ship stayed at Stenos. Rows 26 en and 19+: newrepublic L hunters RPN-168 Pelta II (`pelta_02_macro`, 12 repair drones), VXJ-967 Dreadnought (`dreadnaught_alliance_macro`, no engines, only 14 M dual lasers; WYO-956, the same hull later, had 6 engines and a full turret set), RMW-074 Quasar Fire (`quasar_reb_macro`, carrier, #38), RZL-974 and MQL-521 Nebulon-C (`nebulonc_macro`); MQL-521 logged `HuntersCreated: … cannot be applied to any weapon` (`mod_weapon_damage_01_mk1`), the weapon side of #36, now known-harmless |
| B | | 8.00 (590967) | 0.91 HF1 | 2.0.8 | 1.95 | | helper on, fast timings off | | full pass for #30 sign-off |

## Failure rule

A check fails if its expected result doesn't happen, **or** if a new `Error in MD cue` line in `debuglog.txt` mentions `HeadHunter*`, `chillheadhunter`, the patch (`hh_swi_patch`) or the helper (`hh_swi_checks`) and isn't on the known-harmless list below. Patch errors count the same way: a parse error or a "sel matches nothing" style patch error naming one of those files fails the run.

**Run the log reader** after every play or check session, before reading the rows' own log lines:

```
npm run log                       # profile 90000401's debuglog.txt (X4_PROFILE_ROOT overrides the profiles folder)
npm run log -- path/to/debuglog.txt
```

It applies this rule to the log alone and only reads it (it never writes to the profile folder). It prints every `[hh-swi-check]` line in order with its line number; every `[=ERROR=]` or `Error in MD cue` line naming `HeadHunter`, `chillheadhunter` or one of this repo's extensions (`hh_swi_patch`, `hh_swi_checks`, `HH_SWI_Checks`, `HH_SWI_Tests`, `hh_swi_selftest_*`), as `harmless` with its note when it's on the known-harmless list, or as `FAIL` with its `* Expression:` lines; a self-test's `FAIL` verdict as `FAIL`, and a self-test with no verdict or a run with no closing line (see [Self-test runs](#self-test-runs)); then the self-test verdicts, if any, and `N failing`. It exits 1 while any `FAIL` remains (the run fails), and 2 when the log isn't there. The `Failed to verify the file signature … (error: 14)` lines are FileIO notes every loose-file extension gets, not errors, and don't count.

**Keep and watch the log** while X4 runs. X4 starts a new `debuglog.txt` at every launch, so copy it before the next one:

```
npm run copy-log                  # copies it to .scratch/logs/runN-debuglog.txt (git-ignored), one N per launch, until X4 exits
npm run watch-log -- --follow     # prints the lines that matter as X4 writes them, until X4 exits
npm run watch-log -- --until 'test run:'   # ... until a line matches (exit 0), or X4 exits first (exit 1)
```

Start the copier before a launch, or while a game runs to continue that game's log. Both only read the profile folder.

### Known-harmless list

The list is [`tools/log-reader/known-harmless.json`](../tools/log-reader/known-harmless.json), its only copy, and the reader uses it. Each entry has `match` (a regular expression tested against the error line), `line`, `where` and `why`. A line joins the list only with a `why` saying why it's harmless.

## Checks

### Before the feature rows

| # | Tier | Action | Expected result | Log line | A | B |
|---|---|---|---|---|---|---|
| C1 | F | **Canary.** Install the patch with the canary op in place, launch with `tools/play/play.sh` and start a **new** SWI game (the canary is in Head Hunter's `Init` cue, which runs only when a new game's universe is generated; loading a save won't show it). | The canary line is in the log: the patch reaches Head Hunter's loose files at `extensions/chillheadhunter/...`. Then remove the canary (below). | `[hh-swi-patch] canary: the patch reached chillheadhunter/md/headhunterhunted.xml` | pass | |
| C2 | F | **Load.** Same launch and new game as C1. | Head Hunter's papa cue starts, and there are no parse or patch errors from `chillheadhunter` or the patch (and, once it exists, the helper). | `HeadHunter PapaCue Activated`; and no `Error` lines naming `chillheadhunter`, `HeadHunter`, `hh_swi_patch` or `hh_swi_checks` other than the known-harmless list | pass | |

To read C1 and C2 from WSL:

```
LOG=/mnt/c/Users/ecarl/OneDrive/Documents/Egosoft/X4/90000401/debuglog.txt
grep -n '\[hh-swi-patch\] canary' "$LOG"
grep -n 'HeadHunter PapaCue Activated' "$LOG"
npm run log                       # the failure rule: 0 failing
```

**Removing the canary, once C1 has passed** (by the user): delete the canary `<add>` and its comment from `patch/hh_swi_patch/extensions/chillheadhunter/md/headhunterhunted.xml`. If no other op is left in that file, delete the file. Run `npm run check`, commit (saying C1 passed and the canary is gone), then reinstall the patch by replacing the whole `extensions\hh_swi_patch\` folder so the removed op doesn't linger. From then on the helper's `[hh-swi-check]` lines prove the same thing. C1 stays in this table with its pass; it isn't rerun in later full passes, but C2 is.

### Check helper checks

From the check helper (#22). They need a real launch by the user.

| # | Tier | Action | Expected result | Log line | A | B |
|---|---|---|---|---|---|---|
| H1 | F | **Helper loads.** Install the helper, launch with `tools/play/play.sh --checks`, start a new SWI game (or load a `90000401` save) | No `Error` lines naming `hh_swi_checks` or `HH_SWI_Checks` (MD or patch errors), other than the known-harmless list | none (the log reader, below) | pass (after fbe538b; first try failed on Equipment_Mods) | |
| H2 | F | **Helper stays off.** Quit, launch with `tools/play/play.sh` (no flag), load the same game | The "HH SWI checks" menu is gone from Extension Options, and the new `debuglog.txt` doesn't mention `hh_swi_checks` or `HH_SWI_Checks` | none | pass | |
| H3 | F | **Menu.** With the helper on: Options > Extension Options | An "HH SWI checks" entry opens a menu with "Make the targeted ship wanted", "Print the wanted table" and "Force-bail the targeted ship" (#28) | none | pass | |
| H4 | F | **Make wanted.** Target an NPC ship that isn't wanted, press "Make the targeted ship wanted", then open Head Hunter's wanted board (Extension Options, and its map tab) | The ship is on the board at 100,000 Cr. Pressing it again logs "already wanted" and changes nothing. With no target it logs "no ship targeted". | `[hh-swi-check] make wanted: … is now wanted, value 100,000 Cr` | pass | |
| H5 | F | **Print.** After H4, press "Print the wanted table" | A count line, then one line per wanted ship, including H4's ship at 100,000 Cr, on the board true | `[hh-swi-check] wanted table: …`, `[hh-swi-check] wanted: …` | pass | |
| H6 | F | **Spawn a hostile ship.** In a ship, pick a faction in the spawn dropdown, press "Spawn S", then "Spawn M" | Each press puts one military ship of that faction about 4 km ahead, shown red and attacking you. Killing it pays the general bounty as rows 1-5 expect. Not in a ship, it logs "you are not in a ship" | `[hh-swi-check] spawn: … hostile to you true; sector owner …, its relation to the owner …` | pass (STK-806 BLS Kihraxz S and YJK-788 BLS Cumulus M in Rutan, red and attacking; owner ascendancy, relation -0.32) | |
| H7 | F | **A spawned ship counts for the wanted rule.** Spawn a Rebel Alliance S (not a baddie), kill it, press "Print the wanted table"; then spawn and kill a Black Sun S and print again | The Rebel spawn logs "killing it makes the killer wanted true", and after the kill your ship is in the table, player-owned on the board 1. The Black Sun spawn logs "false" and its kill leaves your ship's value unchanged | `[hh-swi-check] spawn: … killing it makes the killer wanted true`, then `[hh-swi-check] wanted: <your ship> …` | pass (ZRF-368 REB B-wing logged 1; after its kill EAU-616 TIE/sk x1 (player) is in the table at 120,412 Cr, player-owned on the board 1, was 0 before `ba1f955`. BRP-107 BLS Kihraxz logged 0; after its kill the value stayed 120,412, last victim still rebelalliance) | |

```
npm run log                       # the [hh-swi-check] lines, then the failure rule: 0 failing
```

### Play setup checks

From the play setup (#20, [play-setup.md](play-setup.md)). They need a real launch by the user.

| # | Tier | Action | Expected result | Log line | A | B |
|---|---|---|---|---|---|---|
| P1 | S | Start X4 with `tools/play/play.sh`, check `game.lock` in the install while it runs, then quit | While the game runs, `game.lock` names `what=play 90000401`; after you quit, it's gone. (If the lock is released while the game still runs, `X4_nonsteam.exe` didn't block from WSL, and the script needs another way to wait.) | none | pass | |
| P2 | S | A new SWI game in `90000401` | Head Hunter's "Head Hunter Mod Installed" message appears, and so does its map tab (the Headhunter Wanted Board) | none | pass | |
| P3 | S | Launch profile `90000201` (`swibh`'s) | No sign of Head Hunter: no message, no map tab, and no `chillheadhunter`, `hh_swi_patch` or page `8008574` in its `debuglog.txt` | none | pass | |

### Wanted bounties: claims and captures

From S/M capture pays (#28, spec bug fixes 1 and 2). Save "wanted bounties A" first. "Board figure" is the ship's Wanted Reward on the board just before the action; payouts are rounded down to a whole credit (#6). For 8a-8c, the transaction log (Player Information > Transaction Log) should show the reward, or nothing, at the bail; the "Incoming fund transfer" voice may play even when unpaid (Head Hunter's own payout effect, not changed).

| # | Tier | Action | Expected result | Log line | A | B |
|---|---|---|---|---|---|---|
| 7 | F | Get a wanted NPC ship (helper "Make the targeted ship wanted", or one from the board) and note its board figure; destroy it with the player's ship | A "HEAD CLAIMED!" notification; the transaction log credit equals the board figure, rounded down (other pay for the same kill, such as a general or police bounty, is separate); the helper line's board and paid figures agree; reputation goes up with the ship's last victim faction (for a helper-made ship, `galempire`) | `[hh-swi-check] claim: … board X Cr, paid X Cr, reputation to <faction>` | | |
| 8a | F | Make a wanted NPC **S or M** ship (helper button), note its board figure, hit it with a player-owned ship, then within 60 s target it and press "Force-bail the targeted ship" (or fight it until its crew bails) | The ship's crew bails, it leaves the board, and the player is paid the board figure, rounded down (transaction log); credits only, no extra reputation, notification or logbook line | `[hh-swi-check] capture: … board X Cr, reward X Cr, last player hit at T (now T+<60s), paid true` | | |
| 8b | F | Make a wanted NPC S or M ship that **no player-owned ship has hit** (or wait over 60 s after the last hit), then force-bail it with the helper button | It leaves the board (bounty cleared), and the player is **not** paid: no credit in the transaction log | `[hh-swi-check] capture: … last player hit at null (or over 60 s before now), paid false` | | |
| 8c | F | Make a wanted NPC **L** ship, then capture it (board it with marines, or force-bail it and claim it) | It leaves the board when it becomes the player's (bounty cleared), and the player is not paid | none from the helper (Head Hunter's L capture handler isn't patched); the board and transaction log show it | | |

Also for 8a-8c: no new `Error in MD cue` lines from `SCapturedHandler`, `HH_SWI_Patch` or `HH_SWI_Checks` other than the known-harmless `text="null"` line.

### Wanted bounties: Classic Baddies and the victim lists (#27)

From #27 (spec #18 "Classic Baddies and the victim lists", bug fix 3, "Option text"; decisions in #10, #16, #17). The **baddies** are `xenon` (Unknown Threat), `khaak` (Yuuzhan Vong), `sith` (Sith Empire), `huttpirates` (Hutt Pirates), `mandoraiders` (Mandalorian Raiders), `valarian` (Pirate Syndicates) and `blacksun` (Black Sun): SWI's display names on page 999840 (`ext02/t/0001.xml`). Killing one of their ships never makes the killer wanted; with Classic Baddies on, only their ships get wanted bounties, and the player's ships are never hunted. Classic Baddies is "No Faction Wanted Bounties" in "HeadHunter Settings"; line 112 is its mouseover text. Save "wanted bounties A" first. Don't use the helper's "Make the targeted ship wanted" for these rows: it writes the board directly, past the checks under test.

| # | Tier | Action | Expected result | Log line | A | B |
|---|---|---|---|---|---|---|
| 6, 10 | F | Classic Baddies **off**. With one player ship that isn't wanted, kill a `galempire` ship, note the ship's board figure; then kill one ship each of `xenon`, `khaak`, `sith`, `huttpirates`, `mandoraiders`, `valarian`, `blacksun` with the same ship, checking the board after each. Separately, watch an NPC wanted ship on the board over some play (or "Print the wanted table" now and later) | After the first kill the player ship is on the board; its figure doesn't change with any of the seven baddie kills, and none of them makes another ship wanted. The NPC wanted ship's figure grows with each of its kills | helper "Print the wanted table": `[hh-swi-check] wanted: <player ship> … value …` the same before and after the baddie kills | | |
| 9 | F | Hover "No Faction Wanted Bounties" in "HeadHunter Settings" and read the mouseover text; switch it **on**. From a save with no wanted player ship: kill a `galempire` ship with a player ship, then press "Send hunters now" and let `HunterTimer` run a few ticks (fast timings on). Then let NPC wars run and look at the board | The mouseover reads, word for word: "Only allow classic baddies on the wanted board (Unknown Threat/Yuuzhan Vong/Sith Empire/Pirates)", and "Unknown Threat", "Yuuzhan Vong" and "Sith Empire" match the board's "Wanted Ship"/faction-filter names for those factions. The player ship isn't on the board and no hunters come. Every new board entry is a ship of one of the seven baddie factions | `[hh-swi-check] send hunters: …` says no player-owned wanted ship; no `hunter pick:` line for the player | | |

The five translated languages (`l007`, `l033`, `l034`, `l049`, `l086`) keep Head Hunter's "(Xenon/Khaak/Pirates)" text: a known gap (#16), not checked.

### Hunter groups: spawn (#24)

The roster is the 13 SWI factions with military S, M and L ships and an HQ: `galempire, ascendancy, newrepublic, rebelalliance, corporate, commerceguild, huttcartel, mandodw, anoat, hapes, kamino, valarian, blacksun`. Helper on, fast timings on (save "hunter groups A" first). Get a player-owned ship wanted first: target it and press "Make the targeted ship wanted".

| # | Tier | Action | Expected result | Log line | A | B |
|---|---|---|---|---|---|---|
| 19 | F | Press "Send hunters now" several times (waiting for each group to be gone, or let `HunterTimer` send them); choose a roster faction in the dropdown, press "Destroy HQ", then send hunters again within 5 min until that faction would have been picked; then use "Print the wanted table" to find an HQ in a sector its faction no longer owns (or `set_owner` one such sector) and send until that faction is picked | Every pick is one of the 13; never `boron`, `loanshark`, `split`, `terran`, `pioneers` or a vanilla faction. No `LIB_Create_Ships` error. After "Destroy HQ" the pick line lists that faction as `skipped … (no HQ)` and never picks it while it has no HQ. The faction whose HQ is in a lost sector is still picked and its hunters spawn. If every faction is skipped, no group spawns and the log says so | `[hh-swi-check] hunter pick: …`, `[hh-swi-check] hunt target: …`, `[hh-swi-check] destroy HQ: …`; no `Error` naming `LIB_Create_Ships`, `HeadHunterHunted` or `HH_SWI_Checks` | pass (picks galempire (HQ Bastion), ascendancy (Eriadu), blacksun (Fusai), commerceguild (Hypori), all from the 13; no `LIB_Create_Ships`, `HeadHunterHunted` or `HH_SWI_Checks` error. "Destroy HQ" on newrepublic destroyed RUE-773 NRL Shipyard in Coruscant; the next pick read "12 of 13 roster factions eligible; skipped newrepublic (no HQ)". Lost-sector HQ: blacksun's HQ is in Fusai, sector owner ownerless; it was picked and its hunter TOD-064 spawned. A second "Send hunters now" while a group was out was refused. Not seen: every faction skipped (would need all 13 HQs gone). Deviation: the player's ship was already wanted from H7, so "Make the targeted ship wanted" was skipped) | |
| 20 | F | Get hunted (as row 19) while you're far from the picked faction's HQ sector; watch the hunters on the map; change sector once they're close; then stay off their radar in a sector | The hunters appear at the centre of the HQ sector named in the pick line, not near you, and travel towards you. When you change sector they follow. Off their radar they give up when the search time runs out (3 min fast, 20 min off) and despawn; the group is cleared by the lifetime at the latest (10 min fast, 45 min off) | `[hh-swi-check] hunter pick: … HQ … in <sector> …` | pass (hunters started at the pick line's HQ sector, away from the player, and travelled in: e.g. OHN-356 from Hypori to Smuggler's Run, YZE-478 from Eriadu via Lasan (quicksaves). Follow: OHN-356, after contact, chased the player through several sectors; YZE-478, before contact, re-aimed at each sector the player moved to (Head Hunter's own "passing gate sensors" handler sets its destination). Give-up: the player stayed far out in Kessel; YZE-478 arrived (save at 11020, search not yet started), stopped heading for the player, and was gone by 11212 with its HeadHunter order, 3 min search, well inside its lifetime. Lifetime: QLP-847, ENF-348, OHN-356, SOD-552, ZVM-441 each cleared at 10 min fast, the next pick a minute later. Deviations: the fast give-up first didn't take (orders kept 20 min); the helper fix 979deb2 passes it with the order (saved order 180 s). For YZE-478 fast timings were switched off after the pick, so its lifetime was 45 min and its 3 min search could finish; the give-up under test was the fast 3 min) | |
| 21 | F | Watch one hunter from a lawful faction (not `blacksun` or `valarian`) before and after it has you on radar | Before contact it shows its faction's ordinary name and isn't hostile (not red). After contact its name is "… Head Hunter", it's hostile, and its ID code is the same. A `blacksun` or `valarian` hunter is hostile from spawn: expected, not a failure | none | pass (before contact: YZE-478, Ascendancy (friendly to the player's ASC start), seen on satellites as plain "ASC TIE/IN", not red. After contact ("Ship on intercept course"): QLP-847 became "ASC TIE/LN Head Hunter" and attacked; OHN-356 became "ICG Vulture Head Hunter", red, ID unchanged. The two halves were seen on different hunters: a hunter's 1.45x radar finds the player before the player sees it, and YZE-478 was kept out of contact for row 20's give-up. Hunters from factions hostile to the player (rebelalliance, newrepublic, galempire, mandodw) show red before contact through the relation, not Head Hunter) | |

### Hunter groups: scaling and equipment (#25)

From bug fix 4 (the hunt target always counts in its own size class) and the radar mod (spec "Radar mod", #5). Helper on, fast timings on, from save "hunter groups A". Head Hunter sizes the group from the player-owned ships within the target's radar range in its sector: one hunter per fight ship of each size (S, M, L; an XL counts as 3 L), and the target itself whatever its purpose. Difficulty is 1, or 2 above a board value of 1,000,000 Cr, or 3 above 5,000,000 Cr (Head Hunter compares the stored value / 100, #6).

| # | Tier | Action | Expected result | Log line | A | B |
|---|---|---|---|---|---|---|
| 22 | F | (a) Make a lone player-owned **M trader** wanted (no other player ship in its sector) and press "Send hunters now". (b) Then park two player S fighters and one M fighter next to a wanted player ship (fight or not) and send again; (c) move them out of its radar range and send again; (d) make a lone player-owned **M fighter** wanted and send | (a) The fleet line reads S 0, M 1, L 0, with the trader marked `target`; one M hunter spawns and hunts it; no `create_order` error and no null leader in `HuntersCreated`. (b) S and M follow the fighters plus the target in its own size (e.g. a wanted M trader with them: S 2, M 2). (c) Only the target counts. (d) S 0, M 1, L 0: the target counts **once**, though it is a fight ship and the near-ship search starts from it (the patch excludes it from that search; a doubled count, M 2, is a fail). In (a)-(d) the fleet line marks exactly one ship `target`. The number of hunter lines matches the sizes (fewer only if `LIB_Create_Ships` found no ship of a size for that faction: note it) | `[hh-swi-check] fleet size: S … M … L …; difficulty …`, one `[hh-swi-check] hunter: …` per hunter; no `Error` naming `HuntersCreated`, `create_order` or `HeadHunterHunted` | pass ((a) TKF-944 G9 Rigger alone: S 0, M 1, L 0, Rigger the one `target`, 1 M hunter (REB CR-90A); seen three times, the third hunter a TIE/rp (`tie_reaper_macro`, `ship_s`) for the M slot. (b) NQZ-551 Gozanti C-ROC (M trader) with 2 Eta-2 Actis (S) and a Cumulus (M) beside it: S 2, M 2, L 0, 4 hunters (2 S, 2 M). (c) the fighters docked a few sectors away: S 0, M 1, only the C-ROC. (d) YHY-094 Cumulus alone: S 0, M 1, counted once. One `target` each time; no `create_order` or null-leader error. Every M hunter except the TIE/rp logged the shield-mod error, #36 (known-harmless). 0 failing) | |
| 23 | F | Get hunted at a board value under 1,000,000 Cr, then (from the save) at one over 1,000,000 Cr and one over 5,000,000 Cr (set it with the helper's "Set value" on the wanted ship; check "Print the wanted table") | The fleet line's difficulty is 1, 2, 3 in turn. Each hunter's mods line has more and higher-mark mods at the higher difficulty (weapon damage mk1 → mk2 → mk3, shield recharge → capacity mk2 → mk3), and always `mod_ship_radarrange_01_mk1_headhunter`, with `radar mod defined true, installed true`. No "no equipment mod definition" (or other equipment-mod) error. That the entry exists **once** in `equipmentmods` is checked offline (`npm run check`, both load orders); in game, no duplicate-entry error | `[hh-swi-check] fleet size: …; difficulty N …`, `[hh-swi-check] hunter mods: … radar mod defined true, installed true` | pass (all M 1 hunts at a lone target. Difficulty 1 at 100,000 Cr: CR-90A, Defender Corvette, CR-90B, Crusader, two C-70M and S hunters (ARC-170, Eta-2 Actis, TIE/rp), each with `mod_weapon_damage_01_mk1`, the shield recharge mod (`rechargedelay_01_mk1` on S; skipped on M/L, #36; one C-70M got `rechargerate_01_mk1`) and `engine_travelthrust_01_mk3`. Difficulty 2 at 1,500,000 Cr, set with Set value on YHY-094 Cumulus: SKO-410 IMP Customs Corvette, `mod_weapon_damage_04_mk2`, `mod_shield_capacity_01_mk2`. Difficulty 3 at 6,000,000 Cr: DSD-005 HAP Charubah Corvette, `mod_weapon_damage_02_mk3`, `mod_shield_capacity_02_mk3`. Every hunter had `mod_ship_radarrange_01_mk1_headhunter`, radar mod defined 1, installed 1. No equipment-mod error from a hunt and no duplicate-entry error; the load-time "no equipment mod definition" lines (Atlas, Vinci, Obliterator) are in every launch since Session 1 and aren't Head Hunter's. A Set value parse error (the helper's, fixed in ec21e60) and Head Hunter's `$debugchance` error (#37, known-harmless) were in that log; relaunched with ec21e60, Set value on a ship that isn't wanted logged "not wanted", 0 failing) | |
| carrier | F | Over rows 19, 22 and 23, read every `hunter:` line, in particular the L ones | Every hunter spawn has a line with its macro, class and type. Write the L hunters' macros in the run's Notes. A line marked `CARRIER` (type `shiptype.carrier`) is not a failure of this row: it opens a new issue for a carrier filter (changelog 1.8, spec "Left as Chillmatica's behaviour") | `[hh-swi-check] hunter: … macro …, class …, type …` | pass (every hunter in rows 19, 22 and 23 had its `hunter:` line with macro, class and type; none of those was L. L hunter, from a new custom_creative game: a lone wanted HUX-951 Enforcer (L) at 100,000 Cr drew S 0, M 0, L 1, and the one hunter was PAS-544 HAP Battle Dragon, `hapan_l_macro`, `ship_l`, type carrier, marked `CARRIER` (SWI types it `<ship type="carrier"/>`, purpose fight). Per the spec that opens a ticket: #38. It also logged the shield-mod error (#36, known-harmless). The player's spacesuit (JLP-614) was listed among the player-owned ships near the target but counted in no size. 0 failing) | |

```
grep -nE '\[hh-swi-check\] (fleet size|hunter|hunter mods):' "$LOG"
grep -niE 'equipment ?mod|HuntersCreated|create_order' "$LOG" | grep -i error
```

### Hunter groups: hunt lifecycle (#26)

From #26 (spec bug fixes 5 and 6). The patch makes `HunterTimer` pick a new hunt target only while no hunter group is out, so the hunters, the payoff and the stand-down all stay on the ship the hunters set out for; and it tells drones apart with `isunit` instead of the English ship type name `'Drone'`, in the wanted trackers (a drone's kill or claim goes to its commander) and in the hunters' AI (drones aren't sent home or to resupply with the other subordinates). Helper on, fast timings on, from the "hunter groups A" save; get hunted as in row 19 ("Make the targeted ship wanted" on a player-owned ship, then "Send hunters now").

| # | Tier | Action | Expected result | Log line | A | B |
|---|---|---|---|---|---|---|
| 24 | F | With hunters on you, hail the hunter leader (the first ship of the group) and pick "Payoff Bounty for …"; once with less money than offered, once with enough | The choice names the hunted ship and offers **10x** its board figure. Without the money: a refusal line, nothing else changes. With it: the money leaves the player's account (transaction log), the ship leaves the board, and every hunter stops firing and flies off (and later despawns). The next pick, once the group is gone, is a new hunt | `[hh-swi-check] hunt target: …` names the ship on the choice; "Print the wanted table" no longer lists it after paying | pass (from "hunter groups A": EAU-616 TIE/sk x1 at 192,470 Cr drew THA-618 HAP Miy'til; the choice offered 1.9M (10x), paying it moved the money, the leader said its agreement line and left, "Print the wanted table" showed no player-owned ship on the board, and THA-618 was gone from a later save. With the value set to 1,500,000 Cr (offer 15M) and too little money, picking the choice gave the refusal line, no money moved, the hunter kept on, and EAU-616 stayed on the board at 1,500,000 Cr. The next picks were new hunts at it (valarian, then newrepublic). A paid-off group still counts as out until its ships despawn or the lifetime clear, which runs only while a player ship is on the board. 0 failing) | |
| 25 | F | In "HeadHunter Settings" turn "Capturable Head Hunters" Enabled, get hunted, then board a hunter with marines (or fight one until its crew bails and claim it); then the same with the option Disabled | Enabled: the hunter can be boarded and becomes the player's; it leaves the hunter group (the rest keep hunting). Disabled: the board option is missing or refused | none; no new `Error in MD cue` naming `HeadHunterHunted` | pass (Enabled: hunters pinned to Hapes with the helper's pin; AKI-073 HAP Miy'til, worn down while fighting others in Uyter, bailed and was claimed from the spacesuit, and became the player's. It left the hunter group: with it the only hunter, `HunterTimer`'s next pick (EHA-585) came, which it sends only while no group is out. Disabled: not run, the user's call; no hunter bailed before it was Enabled (GJJ-835 NRL Y-wing, engaged with the option off, kept its crew), and X4 never bails a ship set not capturable. The bail logged Head Hunter's `WatcherExpire` errors on the pilotless ship, upstream and now known-harmless. No `HeadHunterHunted` error. 0 failing) | |
| 26 en | F | Game language English. Get hunted by an L hunter (send hunters at a wanted L player ship; pinning a faction near it helps). Note the sending faction's relation (Factions menu), then kill the hunter. SWI has no defence or fighting drones (its drones are repair, cargo and boarding units only), so the drone half of #26's fix (a hunter's defence drones, a claim by the player's drones going to its commander) can't happen on SWI and isn't checked; the patch's `isunit` change stays in, harmless | No relation loss with the sending faction from killing the hunter | none; no new `Error` naming `isunit`, `HeadHunterMD` or `headhunter.assassinate` | pass (from "hunter scaling C" (`save_006`, the Enforcer `custom_creative` game), hunters pinned to newrepublic: the wanted HUX-951 Enforcer in Coruscant drew L 1, RPN-168 NRL Pelta II-class (`pelta_02_macro`), carrying 12 repair drones and no others (save checked). New Republic was 0 before and still 0 after the Enforcer killed it; a real NRL L kill would have gone clearly negative. Killing 2 of its repair drones left a -0.00002 relation booster on New Republic (save checked; the menu still shows 0): Head Hunter makes only a hunter and its defence drones relation-neutral, and SWI has no defence drones. Upstream, not the patch's. The next pick sent VXJ-967 NRL Dreadnought (`dreadnaught_alliance_macro`). 0 failing) | |
| 19+ | F | Get hunted; then end the hunt three ways (one per hunt, from the save): the hunted ship is destroyed (let the hunters, or other ships, kill it: X4 has no self-destruct for player ships); it changes owner (an NPC boards it, or sell it at a shipyard, which hands it to the shipyard's owner: the same `event_object_changed_owner`); its crew bails | Each time the hunters stop firing, the leader says a stand-down line, and every hunter flies off and despawns. No new hunter group comes at a ship that's gone, and the next pick is another wanted ship | `[hh-swi-check] hunt target: …` for the next hunt names a different ship; no new `Error in MD cue` naming `HeadHunterHunted` (`TargetClaimed`) | pass (from "stand down A" (`save_008`, the Enforcer game), hunters pinned to newrepublic, HUX-951 Enforcer wanted. Sold: with VXJ-967 NRL Dreadnought hunting it, the Enforcer was sold at NRL Shipyard in Coruscant; the hunter turned blue and the leader said "well done everyone", a save showed it under `MoveDie`, and the Enforcer was recycled at the dock (a wreck in the next save). Destroyed: the Enforcer, under WYO-956 NRL Dreadnought, was killed by an NRL Y-wing; the next save showed WYO-956 under `MoveDie` (three queued: `TargetClaimed` fires again when the wreck goes ownerless; the first ends in the despawn). Bailed: not run, the user's call: X4 doesn't bail a player-owned ship's crew in play and the helper's force-bail refuses one. `TargetClaimed` handles all three events in one cue. The next pick after a stand-down wasn't watched here; the fix row checks it (B picked once A's group is gone). A ship that changes owner but survives (a capture) stays in Head Hunter's `$HHAllPlayerWanted`, which only `PapaCue` rebuilds with an owner check; a sold one is recycled, so it can't be picked again. No `HeadHunterHunted` error besides the known-harmless mod lines. 0 failing) | |
| fix | F | Make two player-owned ships wanted: A first ("Make the targeted ship wanted", 100,000 Cr), "Send hunters now" (it picks A). While the hunters chase A, raise B above A (B kills lawful ships until "Print the wanted table" shows B's value over A's) and let `HunterTimer` tick a few times (1 min fast). Hail the leader; then let A be destroyed | The hunters keep chasing A. The payoff choice names **A**. When A dies the hunters stand down (as 19+). Only once that group is gone does the next pick go to B | the first `[hh-swi-check] hunt target: …` names A; no new `hunt target` line while A's hunters are out; the next one names B | | |

### Smoke checks

From #23: the features the patch doesn't touch, one action and one expected result each. Their first run is the **baseline** against the patch skeleton, before the feature changes land, so anything already broken on SWI shows up here and not in a later ticket. Numbers are the feature numbers from #2 (the [feature note](https://github.com/ecarlste/x4-headhunter-swi-patch/blob/research/headhunter-features/research/headhunter-features.md)). Options are in SirNukes Extension Options, menu "HeadHunter Settings"; the board is the "Headhunter Wanted Board" menu there. Faction ids are SWI's (`ext02/libraries/factions.xml`), with their English names.

**Getting a wanted ship for rows 11-14.** Until the helper's "make the targeted ship wanted" button exists, let NPC wars fill the board (check the board after some play), or have a player ship kill a lawful faction's ship (e.g. `galempire`, Galactic Empire). On the unpatched skeleton a player kill of an SWI pirate (`blacksun`, `huttpirates`, `mandoraiders`, `valarian`) also makes the player ship wanted (#2 §3.1); that is #27's change (rows 6/10), not a smoke failure.

**General bounties** (save "general bounties A" first)

| # | Tier | Action | Expected result | Log line | A | B |
|---|---|---|---|---|---|---|
| 1, 4 | S | With the multiplier at 1.0x, hit a hostile S ship (e.g. a `blacksun` Black Sun fighter) with the player's ship and kill it within 10 minutes of the first hit | An "Earned General Bounty" logbook entry naming the attacker, the victim, the sector and the payer; its money figure is added to the player's account (transaction log), with a bonus of 0 at 1.0x | none | pass | |
| 2 | S | In a sector owned by an SWI faction (e.g. a `galempire` Galactic Empire sector), kill a ship that is hostile to that owner (e.g. Black Sun), with the player below +1 relation to the owner | A small rep gain with the sector owner (its relation in the Factions menu goes up slightly); the logbook entry's payer is that SWI faction, not "The Intergalactic Bounty Fund" | none | pass | |
| 3 | S | Set "General Bounty Multiplier" to 2.0x, kill a hostile S ship as in row 1; then set it to 0 and kill another | At 2.0x the logbook's bonus equals its base pay (twice the pay in all); at 0 there is no "Earned General Bounty" entry and no money | none || pass (2.0x: EDR-286 MDR Kimogila in Triton, base 17,095 + bonus 17,095 = 34,190 Cr; 0: no entry) | |
| 5 | S | Turn "Gain reputation from kills" to Disabled, then repeat row 2 | No rep change with the sector owner from the kill; the general bounty is still paid | none | pass (Rutan, owner ascendancy, Black Sun at -0.32 to it: option off, STK-806 Kihraxz paid 8,410 Cr by The Intergalactic Bounty Fund, so the owner's rep path was skipped; option back on, YJK-788 BLS Cumulus paid 289,299 Cr by Imperial Ascendancy) | |

**Wanted bounties, board and language** (save "wanted bounties A" first)

| # | Tier | Action | Expected result | Log line | A | B |
|---|---|---|---|---|---|---|
| 11, 12 | S | Open the map with a wanted NPC ship and a wanted player-owned ship in a known sector; toggle "Player Wanted Ship Map Markers" off, then on | Each wanted ship has a label with its bounty in brackets, that grows with its kills; with the toggle off the player's own ship has no label, the NPC's still does; on, both show | none | pass (in Rutan: player's EAU-616 TIE/sk x1 and NPC BNR-586 ASC Universal Trader TIE/sh, made wanted at 100,000 Cr. The label sits under the ship icon as "(192 k)": round brackets, a compact value in thousands, no name. It grew from about 120 k after one more Rebel kill (TAZ-095). Toggle off hid only the player's label; on showed both) | |
| 13 | S | Set "Proximity Notify Value Threshold" above a wanted ship's value (Head Hunter compares the threshold with the stored value / 100, the units question of #6, so pick values well apart), fly a player ship into its sector within radar range; then set it well below and do the same | Above: no alert. Below: a purple "Wanted Ship Spotted in <sector>" (or, for the player's own ship's contact, "Wanted Ship Nearby!") notification, at most once a minute; the board's "Last Spotted" for that ship becomes this sector | none | pass (in Rutan near NPC BNR-586 ASC Universal Trader TIE/sh, wanted at 100,000 Cr: threshold 50,000,000 (the slider max) gave no alert in about 2 min; threshold 0 gave the purple "Wanted Ship Nearby!" alert; the print shows BNR-586 last seen Rutan. The slider is in whole credits, so value/100 is the value in Cr) | |
| 14 | S | Turn "NPC Wanted Claim Notifications" Enabled and wait for an NPC to kill a wanted ship (the board's count drops); then Disabled and wait for another | Enabled: a "Bounty Claim" notification and a "Bounty Claimed: <ship>" logbook entry per NPC claim. Disabled: neither | none | pass (Enabled: a "Bounty Claim" notification and the logbook entry "Bounty Claimed: PIR Nebulon-Bp", "JCK-305 PIR Nebulon-Bp was destroyed in Foless by NRL Star Fighter Y-wing BTA-NR2, Bounty value: 71,279 credits" at 4151. Disabled at about 4155: between prints at 4154.76 and 4514.62, 35 ships left the wanted table, yet the quicksave has no "Bounty Claimed" entry after 4151 and `$HeadHunterNPCNotify` is 0) | |
| 16, 17 | S | Open "Headhunter Wanted Board": switch the "Wanted Faction:" filter to one SWI faction and back, use By Value, By Distance and By Latest Intel; then in "HeadHunter Settings" press "Print to log", then RESET | The board shows MOST WANTED and a row per wanted ship (Wanted Ship, Wanted Reward, Last Spotted, Wanted By, with SWI faction names); the filter shows only that faction's posts; each sort reorders the rows; Print writes one line per wanted ship to Head Hunter's own `wanted` debug file (`debug_to_file`, directory `HeadHunter` in the profile folder; not `debuglog.txt`); after RESET the board is empty | `(HeadHunter Table) Killer: … \|\| Running Total: …` in that file, not in `debuglog.txt` | pass (the board, under Extension Options, listed wanted ships under Wanted Ship, Wanted Reward, Last Spotted and Wanted By, with SWI names such as Mandalorian Death Watch and Imperial Ascendancy. "MOST WANTED" is the "Wanted Faction:" dropdown's All option, not a heading. One sort button cycles By Value, By Distance, By Latest Intel, and each reordered the rows. New Republic showed only their posts. Print wrote `90000401/logs/HeadHunter/wanted.txt` (needs `-scriptlogfiles`, which play.sh passes) with 274 `(HeadHunter Table)` lines and 266 `(HHAllWanted)` lines, none in `debuglog.txt`. After RESET the board and the map list were empty. Opening the board logs `Error in MD cue md.HeadHunterBoard.HHBoard: Property lookup failed: $bleh.trueowner` (and `knownname`) a few times, in English and German: Head Hunter's own GetFactions reads a destroyed ship still keyed in the wanted table (the print's "null null" entry) before removing it. Pre-existing, harmless; the patch doesn't touch `headhunterboard.xml`) | |
| 18 | S | Set the game language to German (Deutsch), restart, open the options and the board | Head Hunter's text is in German, e.g. "Headhunter-Gesucht-Board", "MEISTGESUCHT", "Nach Wert". Hard-coded English (the board's column headers, the "HeadHunter Settings" title, the " Head Hunter" suffix) is noted, not failed | none | pass (German via `lang.dat` 49: the board reads "Headhunter-Gesucht-Board", "Gesuchte Fraktion:", "MEISTGESUCHT", "Nach Wert", with SWI's German faction names; the settings are German, e.g. "NPC-Fahndungsbenachrichtigungen", "ZURÜCKSETZEN", "Ins Protokoll drucken". English, all Head Hunter's own: the board's column headers; the "HeadHunter Settings" title, "Gain reputation from kills" and "Debug Stuff" (hard-coded); "Proximity Notify Value Threshold" (untranslated in its `0001-l049.xml`). Noted, pre-existing: the map tab's texts (ids 210-232, 300, 400-403) are only in Head Hunter's `0001-l044.xml`, so in German its filters, sorts, column headers and "Unknown sector" show `=ReadText8008574-…=`; the patch touches none of these files) | |

**UI** (save "UI A" first)

| # | Tier | Action | Expected result | Log line | A | B |
|---|---|---|---|---|---|---|
| 27 | S | Open the map and Head Hunter's tab in the right sidebar; use its location filter ("Show all locations" / "Only known sectors"), its faction filter ("Show all factions" / one SWI faction) and its three sorts | The tab has its icon and a table of wanted ships (Wanted ship, Reward, Last spotted, Wanted by) that follows each filter and sort | none; and no `attempt to index` or `Widget setup error` in the log | pass (the tab has its own icon in the right sidebar; the table has Wanted ship, Reward, Last spotted, Wanted by; "Only known sectors" dropped the Unknown sector rows, one SWI faction showed only its ships, and bounty value, distance and the third sort each reordered the rows. Wanted by shows SWI short names (ASC, NRL, REB, IMP, ANO, BAO, TST) and "---" for one row, likely a faction the player hasn't met. No `attempt to index` or `Widget setup error` in the log) | |
| 28 | S | In that tab, double-click the row of a wanted ship last seen in a known sector; then look at a row in an unknown sector | The map centres on the known sector; the unknown one reads "Unknown sector", is greyed out and can't be clicked | none | pass (double-clicking a known sector's row centred the map on it; an unknown one reads "Unknown sector" and can't be selected or clicked. Only that cell is greyed (`text_inactive` in `chillheadhunter/ch.txt`); the rest of the row keeps its colours, as Head Hunter intends) | |

**Triage of a failed smoke row.** A smoke row tests a feature the patch doesn't change, so a failure is either Head Hunter's or SWI's:

1. Rerun it from the group's save with the patch off (`hh_swi_patch` disabled). If it still fails, try it on vanilla X4 with Head Hunter alone (no SWI) when that's quick to set up.
2. Fails on vanilla too: an **upstream bug**. Write `fail (upstream: <one line>)` in the run cell, note it in the run's Notes, and leave it.
3. Fails only on SWI, or only with the patch: open a new issue (`needs-triage`) with the row number, the run letter and the log lines, and link it in the run cell: `fail (#n)`.

### Payout voice

From #29 (bug fix 7 and the no-representative guard, #17). Row 15 is focused: the patch makes `Speaky` fire once per payout and skips the thanks when the victim's faction has no representative. "The computer line" is `player.computer`'s "Incoming fund transfer from" (line 279) followed by the faction name; "thanks" is the representative's "Good doing business." / "Thanks for your help." / "Here's a little something as thanks.". Claims speak only with "Verbal Payout Notifications" on in "HeadHunter Settings" (its default). The helper's "Make the targeted ship wanted" sets the last victim faction to `galempire` (Galactic Empire, which has a representative), so it suits 15a, not 15b.

| # | Tier | Action | Expected result | Log line | A | B |
|---|---|---|---|---|---|---|
| 15a | F | In one session, claim two wanted bounties (kill the wanted ship with the player's ship) whose last victims were from factions with a representative (e.g. two ships made wanted with the helper button, last victim `galempire`). Let the first payout's voice finish before the second claim | First claim: the computer line, then one thanks. Second claim: the computer line **once** and **exactly one** thanks (before the fix, the second claim brought two). A faction name that is silent after line 279 is recorded in the run's Notes, not failed (SWI ships no voice files for its faction names) | none; and no new `Error in MD cue` naming `HeadHunter*` or `hh_swi_patch` | | |
| 15b | F | Claim a wanted bounty whose last victim was a trader faction (`twinsuns`, `baobab`, `tradefederation`, `tagge`, `bankingclan`) or `indibhg` (a ship that killed one of their ships; check "Wanted By" on the board) | The computer line plays, no thanks follows, and no new Head Hunter or patch MD error appears | none; and no new `Error in MD cue` naming `HeadHunter*` or `hh_swi_patch` (in particular none from `Speaky` or `start_script`: the guard is `@$FactionRep.exists`, so a null representative reads as false, not an error) | | |

```
grep -niE 'Speaky|PayoutEffect' "$LOG" | grep -i error
```

## Update procedure

When Head Hunter or SWI updates:

1. Diff the new version against Head Hunter 2.0.8 (or SWI 0.91 HF1) and map the changed lines to the rows above, using the code locations in the [feature note](https://github.com/ecarlste/x4-headhunter-swi-patch/blob/research/headhunter-features/research/headhunter-features.md).
2. Run `npm run check` against the new install (update the version the repo test expects once the patch targets the new version). Then launch and check the log for patch selector errors (C2).
3. Run the full pass in a new run column with the new versions, flagging the rows step 1 found.

A feature that fails on vanilla X4 too is an **upstream bug**: note it and leave it. New features in a new version mean a new map, not this checklist.
