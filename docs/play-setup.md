# Play setup

The **play setup** is profile `90000401` on the shared X4 8.00 install (`E:\SteamLibrary\steamapps\common\X4 Foundations - 8.00`). Head Hunter, SirNukes and the patch live once in the install's shared `extensions\` folder with their default set to off, and `90000401` turns them on. Every other profile leaves them off, so Head Hunter never leaks into `swibh`'s test profile (`90000201`), A Pirate's Life's (`90000301`) or the root profile. The decisions behind this are in #12 and #14.

## Prerequisites

- **A Pirate's Life's checkout** at `~/workspace/x4-pirates-life-mod` (or set `GAME_LOCK_SH` to its `tools/game-lock.sh`). `tools/play/play.sh` takes the shared game lock with that repo's `tools/game-lock.sh` and refuses to start without it. The play tests use the same script: without it they are skipped, with a message naming it.
- Head Hunter, SirNukes and the patch in the install, with their defaults off (below), and the `90000401` profile.

## Once, and again after every reinstall or update of Head Hunter or SirNukes

Set each mod's default to off in its **installed** `content.xml`. These are local edits to the install. Never commit them: the repo holds no Head Hunter files.

- `extensions\chillheadhunter\content.xml`: on the `<content …>` element, change `enabled="1"` to `enabled="0"`.
- `extensions\sn_mod_support_apis\content.xml`: on the `<content …>` element, add `enabled="0"` (it ships with none, which means on).

A reinstall or update puts the shipped `content.xml` back. `tools/play/play.sh` refuses to launch until you redo the edit.

The profile must exist and have a `config.xml`: start the game once with `-personalfolderid 90000401` and quit.

## Installing the patch

From WSL, in this repo, each time the patch or the check helper changes:

```
npm run install-patch
```

It runs the offline check (`npm run check`, see [verification.md](verification.md#offline-check)) and stops if that fails. Then `tools/install/install.sh` replaces the install's `extensions\hh_swi_patch\`, `extensions\hh_swi_checks\`, `extensions\hh_swi_selftest_showcase\` and `extensions\hh_swi_selftest_universe\` with this repo's `patch/hh_swi_patch/` and `checks/hh_swi_checks/`, `checks/hh_swi_selftest_showcase/`, `checks/hh_swi_selftest_universe/`, whole. It holds the game lock while it copies, so it waits for a running game to end. `X4_PATH` overrides the install folder, as for `tools/play/play.sh`. All ship with `enabled="0"`, so only `90000401` loads them. The helper loads only with `--checks`, a self-test gamestart only with `--selftest` ([verification.md](verification.md#self-test-runs)).

## Starting a play session

From WSL, in this repo:

```
tools/play/play.sh
```

It does the following, in order, and stops with a message at the first problem:

1. **Refuses while `extensions\swibh_tests` exists in the install.** A killed `swibh` run leaves it behind, and it hijacks the main menu.
2. **Refuses while `…\Egosoft\X4\90000401\extensions\` isn't empty.** Profile extensions don't load Head Hunter's Lua or its loose text. With the mods also in the shared folder, they would load twice.
3. **Refuses while Head Hunter or SirNukes is on by default** in the install (see above).
4. **Refuses while an installed extension is missing from its on and off lists** (Egosoft's `ego_dlc_*` excepted). So a newly installed mod can't load in play just because its default is on. Add it to `ON` or `OFF` at the top of the script.
5. **Takes the shared game lock** (`<X4_PATH>\game.lock` and the line in `game.queue\`), waiting its turn behind any `swibh` or A Pirate's Life deploy or game run. It uses A Pirate's Life's `tools/game-lock.sh`, the implementation both repos share. Its rules are in that repo's `tools/README.md`, under "The game lock".
6. **Writes the profile's `content.xml`.** Extensions are keyed by id, not by folder name:
   - on: `SW Interworlds`, `ws_2992233767` (Head Hunter), `ws_2042901274` (SirNukes), `hh_swi_patch` (the patch)
   - off: `apirateslife`, `Reaper's Ship Pack (SWI)` (RSP), `EquipmentTooltips` (Mycu)
   - `hh_swi_checks` (the check helper): off, unless the script was started with `--checks` (`tools/play/play.sh --checks`, for check runs only; it then refuses if the helper isn't installed). See [verification.md](verification.md#the-check-helper).
   - `hh_swi_selftest_showcase`, `hh_swi_selftest_universe` (the self-test gamestarts): off, unless the script was started with `--selftest` (the showcase one) or `--selftest=universe`, which also switch the helper on. Then exactly one is on: its autostart starts its test game from the main menu, and the script kills X4 if the run outlasts its limit. `npm run selftest` starts it so; see [verification.md](verification.md#self-test-runs).

   The script owns this file, so switches you make in the in-game Extensions menu are overwritten at the next launch.
7. **Sets `<uisafemode>false</uisafemode>`** in the profile's `config.xml`, keeping every other setting. Protected UI Mode blocks Head Hunter's Lua. Don't switch it in a running game: that hung the UI.
8. **Starts `X4_nonsteam.exe`** from the install folder with `-skipintro -debug all -logfile debuglog.txt -scriptlogfiles -personalfolderid 90000401` and waits for it to exit. Then it releases the lock, whatever the game's exit code. If the script itself is killed, its lock stops getting heartbeats, and the next in line takes it over after 60 s. The log is `…\Egosoft\X4\90000401\debuglog.txt`.

It edits only `90000401`'s `content.xml` and `config.xml`, and the lock files. It never touches the install's extensions, `90000201`, `90000301` or the root profile.

### Settings (environment)

| Variable | Default |
|---|---|
| `X4_PATH` | `/mnt/e/SteamLibrary/steamapps/common/X4 Foundations - 8.00` |
| `X4_PROFILE_ROOT` | `/mnt/c/Users/ecarl/OneDrive/Documents/Egosoft/X4` |
| `X4_EXE` | `X4_nonsteam.exe` |
| `GAME_LOCK_SH` | `~/workspace/x4-pirates-life-mod/tools/game-lock.sh` |
| `X4_GAME_LOCK_WAIT` | unset: wait in line with no limit. `0` refuses at once if the lock is held |
| `HH_SELFTEST_LIMIT` | `5400` showcase, `7200` universe, `43200` with `--real-timings`: a self-test run's limit, in whole seconds |
| `HH_SELFTEST_POLL` | `1`: a self-test run checks on the game (its exit, its log, its limit) once a second. Seconds, fractions allowed |

`X4_LAUNCH` runs a different command in place of the game, and `X4_KILL` one in place of `taskkill.exe`. The tests use them, with `HH_SELFTEST_POLL=0.05` so a run against the stub game ends in a fraction of a second (#74).

### By hand, if the script can't be used

Do the same steps yourself: check steps 1–4, then hold the lock for the whole session with `~/workspace/x4-pirates-life-mod/tools/game-lock.sh --what "play 90000401" -- <start the game and wait for it>`. Write `content.xml` and `uisafemode` as above before you start the game.

## Tests

```
node --test tools/play/
```

They run the script against temp folders: a fake install, a fake profile root and a stub in place of the game. They use the real `game-lock.sh` from A Pirate's Life's checkout (`GAME_LOCK_SH` overrides where), and are skipped when it isn't there. Each test has its own temp folders, so its own game lock, and they run concurrently. Never point the tests at the real install or profiles.

## Checks in game

The in-game checks of this setup (the lock is held while the game runs, Head Hunter loads in `90000401`, and nothing of it shows in `90000201`) are rows P1–P3 in [verification.md](verification.md#play-setup-checks).
