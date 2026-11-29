# In-game rows are proved by self-tests

Until #18's Session 8, every in-game row in `docs/verification.md` passed only when the user saw it in game. Sessions 1-8 of that hand pass took days, and repeating it for every release, Head Hunter or SWI update, or new feature isn't an option. So every in-game row is now proved by a **self-test**: a cue in the check helper that sets up the row's scenario, reads the game state, and logs a verdict. `npm run selftest` launches X4 into a test gamestart that runs the tests and quits to the desktop, then reads the log. Each row splits into a **state half** (self-tested) and an **eyes-and-ears half** (what only the screen or the speakers show: voice, notifications, map and menu text). The eyes-and-ears halves make up one short manual list, run once per full pass. Where a row's screen part only restates its state part, the screen part is dropped.

## Considered options

- **Keep the hand pass, with better tooling** (a save reader, log copier and log watch). It makes each session faster but leaves the days of play, which was the real cost.
- **A menu button only, run in a game the user set up.** It still needs a game and a save per group. The sibling repos (`x4-swi-bounty-hunter`, `x4-pirates-life-mod`) already run their game tests from the command line through an autostarted gamestart, and that works. The menu row stays as a second way in, for running one test in a game the user is already in.
- **A fake player kill or capture by signalling Head Hunter's cues directly.** It would skip the very code under test. A test makes a real kill with a player-owned NPC-piloted ship instead. Only the conversation (payoff) and boarding (L capture) are stood in for, by Head Hunter's own payoff cue and by `set_owner`.

## Consequences

- There are two runs. A **showcase run** uses SWI's one-sector showcase galaxy, god and jobs off, and is quick to load. A **universe run** uses a standard SWI start in the full galaxy, for rows that need many sectors or real headquarters. The #30 sign-off is a universe run with fast timings off.
- A self-test that proves a patch fix is seen to FAIL once on the build without that fix, so a PASS means something.
- The rows already passed by hand in run A get self-tests before #30. Rows that check the play setup outside the game (P1-P3, H2) stay one-time setup checks, outside the full pass.
- No save reader (`npm run save`) and no SWI `.cat`/`.dat` extractor: a test reads state in MD, test games are `nosave`, and SWI 0.91 HF1 is already unpacked as a reference.
