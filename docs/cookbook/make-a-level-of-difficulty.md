# Make a level of difficulty

Use this to add, change or drop a level, to say what players may change for a level of their own, or to put another setting on the page. A level is a name and some settings. They lie above those of the game and of its stories, so a level says only what is different from the game as you wrote it.

The engine brings five: Tale, Gentle, As written, Cunning and Merciless. The two hard ones change no numbers. There enemies think better, and the rules are stricter.

## Files

| File | What you do there |
|---|---|
| `content/difficulties/<name>.yaml` | A level (`difficulty.<name>`), or a line of the page (`difficulty-row.<name>`) |
| `game.yaml` | `difficulty:`, the first level and what players may do. A mod says the same in `mod.yaml` |
| `packages/rules-data/content/difficulties/` | What the engine brings |
| `apps/studio/src/level-desk.ts` | In the engine: what the window of the Studio can do |

## Steps

In the Studio, **Difficulty** does steps 1 to 3 without a file: `Settings`, `Change the levels`, or look for it with `Find`. The levels stand side by side, a colour says what is easier, cleverer, stricter or bigger, and **See it as a player** shows the page before anything is saved. **Save** writes the same files that you would write by hand: for a level of the engine only the lines that differ. Both ways mix.

1. `pnpm new difficulty "Iron Age"` writes a level. `order` is its place between the others: ours are 10, 20, 30, 40 and 50.

   ```yaml
   id: difficulty.iron-age
   name: Iron Age
   text: One sentence for the player. What it changes is said below it by itself.
   order: 45
   settings: { cleverness: 2, night: rulebook }
   ```

   Every setting of a game can stand there: [make-fights-easier-or-harder.md](make-fights-easier-or-harder.md), [set-the-rules-of-the-house.md](set-the-rules-of-the-house.md), all of them in [the reference](../authoring/story.md).

2. Change one of the engine, or go without it:

   ```yaml
   change: difficulty.merciless
   settings: { falling: second-time }
   ```

   In `game.yaml`: `without: [difficulty.tale]`, or `without: [difficulty.*, difficulty-row.*]` for a game without levels. Then nobody is asked for one.

3. Say in `game.yaml` how players may use them. These are the defaults, but for the last three lines:

   ```yaml
   difficulty:
     start: as-written          # chosen until somebody chooses another
     own-level: true            # players may put together their own
     change-while-playing: any  # or "easier", or "never"
     players-may-choose:        # for a level of their own. Without a line: all but bigger numbers
       damage-to-party: [0.2, 0.6, 1, 1.5]
     example: creature.ogre     # who shows what a level does. Without it: one that suits the party
   ```

4. To show another setting on the page, write a line: `pnpm new difficulty-row "Where one may rest"`. Its options go from the easiest to the hardest. `beyond` says what the harder ones are: `cleverer` enemies, `stricter` rules or `bigger` numbers.

   ```yaml
   id: difficulty-row.where-one-may-rest
   name: Where one may rest
   group: On the way
   order: 90
   setting: rest
   beyond: stricter
   options:
     - { value: anywhere, name: Anywhere }
     - { value: camps, name: Only at camps, text: Look for a fire. }
   ```

5. The page itself can be replaced: `pnpm new part difficulty` in the game copies it, and [replace-a-page.md](replace-a-page.md) says what it gets. It opens before a new game, and from the options in a running one.
6. In code, everything is in `packages/crpg/src/difficulty.ts`: `levelRows` gives the lines, `levelSummary` the sentence, `nextOption` the next step, `levelProblem` why something cannot be chosen now, `duelUnder` the numbers of the example. What the page has in its hands is `apps/studio/src/game/leveling.ts`. `studio.setLevel` takes a level, also in the middle of a game.

## Check

- `pnpm validate` says which level, line or option does not fit.
- `npx vitest run packages/crpg/test/levels.test.ts apps/studio/test/switch-level.test.ts apps/studio/test/leveling.test.ts apps/studio/test/level-desk.test.ts` passes.
- Play, open the options, take another level. In a fight, the parts of an enemy's attack show "difficulty".

## Pitfalls

- A new level gets its id from its name when it is saved for the first time. Saved games know the id, so it stays when you change the name.
- The Studio leaves the lines of the page alone, those of `difficulty-row`. They are written by hand.
- "As written" has no settings. It is your game. What you want on every level belongs into `settings` in `game.yaml`, not into a level.
- A level that says a setting has the last word, also over a story that needs it otherwise. Leave out what stories decide.
- "Easier" compares the lines of the page. A setting without a line is not compared.
- A level is saved by its id. If you drop one, saves with it go on with the first level.
- A change in the middle of a blow or a talk counts when that is over. Reinforcements come with the next place.
