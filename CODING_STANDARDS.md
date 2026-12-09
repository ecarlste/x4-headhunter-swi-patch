# Coding standards

Read when reviewing a change to `patch/` or `checks/`. These need judgement. `npm run check` covers the rest, so this file doesn't repeat it.

## The standing rule: only our own work

The repo holds XPath selectors and content written here, never Chillmatica's code (Head Hunter's terms don't allow uploading its files anywhere). The copy check in `npm run check` catches exact copies. It compares every element an `<add>` or `<replace>` op writes with every element of Head Hunter as installed (read through x4-modkit from the install `X4_PATH` names), ignoring layout and spacing next to punctuation. Bare structure (no attribute or text anywhere in it) and a one-line param inside new code aren't copies. An intentional copy passes only with an `<!-- hh-copy: reason -->` comment directly above its op, and the check prints the reason. A reviewer catches the rest:

- **Near-copies.** A Head Hunter cue copied, lightly edited and put back with `<replace>` is still Head Hunter's code. When a change really needs a whole cue swapped, the new cue is written from scratch and the commit says so.
- **The one exception.** The radar mod's `<radarrange>` line in the patch's `libraries/equipmentmods.xml` re-creates Head Hunter's data entry with its values, because SWI's replace can wipe it (spec #18, "Standing rule"). No other copy is allowed for that reason.
- **Marker reasons.** An `hh-copy` reason names why no smaller op can do the job, e.g. "a diff can't wrap an existing node". "Simpler this way" isn't a reason.

## Small ops on exact selectors

Each op touches only the node or attribute that changes: `<replace sel=".../@value">` over replacing the element, an `<add>` beside a node over replacing its parent. Selectors name a node by what identifies it (a cue's `@name`, an action's own attributes), not by position. Small, exact ops keep working when Head Hunter changes nearby lines, and keep the patch to what we wrote.

## Domain language

Comments, log lines, cue names and commit messages use `GLOSSARY.md`'s terms, e.g. **hunter group** (not "hunters" or "bounty hunter fleet"), **wanted ship**, **check helper**. Each term's _Avoid_ line lists the words it replaces. A new concept that needs a name gets a glossary entry before it gets a second use.

## Self-tests that wait on X4's AI

A self-test that waits on X4's AI (a kill, a flight, a contact, a random roll) is a coin flip each run until it pins the outcome down. Universe runs 3-7 each turned up one such flake: 7 claim's victim bailed, 22b's random ship pick had the wrong purpose, a 6/10 baddie victim died before its step, 26 en's killer was gone by its control kill, and 21's target sat out of radar range of the hunter spawn. A reviewer checks that such a test:

- **Keeps its ships alive and placed** where the step happens: a hull floor for every ship it needs later, the victim not capturable, the target held still in range (`docs/agents/selftest-lessons.md` has the X4 reasons).
- **Has a deterministic fallback** through the shared helpers: `Weaken_And_Attack` and `Sure_Kill` for a kill, `Strike_Until_Hit` for a hit, a pick by purpose over a random one.
- **Fails at once with the reason** when a ship it needs is gone, or makes a fresh one, rather than sitting out its limit.
- **Gives each ship's live state in its timeout text** (operational, hull, order, distance), so one failing run is enough to diagnose it.
