# Set the pace of levels

Use this to say how much experience a level costs, what the party gets experience for, and what changes it for single heroes. A game that says nothing has the medium curve of the rulebook.

## Files

| File | What you do there |
|---|---|
| `game.yaml` of your game | The numbers, under `experience:` |
| a feature in `content` | Only if some heroes learn faster or get something with each level |
| `packages/rules-data/src/handlers` | Only for a new idea in code |
| `apps/studio/src/game/rising.ts` | What the screen for a new level shows: chapters, what is open, and where it leads afterwards |
| `apps/studio/src/gui/making/Rise.tsx` | The screen itself. It shares its lists with the screen on which heroes are made |
| `apps/studio/src/game/rises.ts` | The moment in which the player hears of a new level: when it comes, how long it lasts, and the way to the screen |
| `sounds/level-up-1.mp3` | How it sounds: [add-a-sound.md](add-a-sound.md). Without a recording it stays silent |

## Steps

1. For a shorter or longer way there is one dial: about how many fights that fit the party make a level. 20 is the rulebook. It is a guide for the steepness; what the party really gets depends on what it does.

   ```yaml
   # game.yaml
   experience:
     fights-per-level: 11
   ```

2. Or write your own numbers: what each level costs in all. Levels you leave out go on from the last one you named, with the steps of the curve.

   ```yaml
   experience:
     levels: { 2: 500, 3: 1500, 4: 4000 }
     highest-level: 6
   ```

3. Say what things are worth. 1 is a whole fight that fits the party. These are the defaults:

   ```yaml
   experience:
     fights: 1        # what beaten enemies give, times this
     checks: 0.1      # the first success of each check in a conversation
     discoveries: 0.1 # something hidden that is found, a lock that is picked
     quests: 0.5      # a completed quest
     reserve: 1       # those who wait at home: 1 is as much as the others, 0 nothing
     newcomers: own   # who joins later: own is what they bring, main is as much as the main character
     favored-class: own # who in the party has a favored class: own is whoever brings one, hp is everybody
   ```

   With `newcomers: main` whoever joins by the effect `do: join` catches up with the main character, and keeps what they have if it is more. Nobody goes up by themselves: the levels wait, with the sign over the hero, and the player chooses.

   With `favored-class: hp` companions have a favored class as the main character has: the one they began with. The levels they have when they join count as one hit point each, and from the next level on the player chooses. Whoever is in the party of an older save gets it when the save is loaded. Animal companions and enemies have none. A people with `favoredClasses: 0` has none either: [add-a-people.md](add-a-people.md).

   Single quests and checks can be worth more or less, and a story can give experience itself: [give-experience.md](give-experience.md).

4. For one hero, use the moments `experience.gaining` and `level.costing`. Two handlers are there already, so this needs no code:

   <!-- from: packages/rules-data/test/cookbook/set-the-pace-of-levels.test.ts -->
   ```ts
   on: { 'experience.gaining': { as: 'who', handler: 'more-experience', params: { factor: 2, reasons: ['discovery'] } } },
   ```
   <!-- from: packages/rules-data/test/cookbook/set-the-pace-of-levels.test.ts -->
   ```ts
   on: { 'level.costing': { as: 'who', handler: 'other-pace', params: { factor: 0.5 } } },
   ```

   In YAML it is the same: `on: { experience.gaining: { as: who, handler: more-experience, params: { factor: 2 } } }`.

5. To let something happen with every level, listen to `level.gained`:

   <!-- from: packages/rules-data/test/cookbook/set-the-pace-of-levels.test.ts -->
   ```ts
   const secondWind = defineHandler({
     name: 'heal-on-level', on: 'level.gained',
     doc: 'Whoever goes up a level is whole again.',
     run(ctx) { ctx.heal(ctx.self, ctx.stat(ctx.self, 'hp').total, ctx.self) },
   })
   ```

6. What there is to choose at a level stands in the class: `skillPoints`, `choices` and `table` ([the authoring guide](../authoring/README.md)). The screen reads it from there and needs no change: a choice under `choices` gets a chapter with its `name`, unless it is about feats, which stand together.

   Going up a level fills the window, as making a hero does: who it is on the left, the chapters of this level below, and the one thing somebody is at on the right. Nothing is chosen at first, not even the class. Only the skill points go on as before: they are in the skills this hero is best at as soon as the class is chosen, and **Go on as before** on the page Skills takes them out again, to choose by hand. That never begins a new skill: what finds no place among those they have stays open for the player, and without such a skill the button is not there. What the favored class brings, a hit point or a skill point, is from level 2 on what it brought the level before, and one press changes it. **What changes** shows the numbers before and after. A level can be taken while something is still open; the sign over the hero stays until it is chosen. Afterwards the next level is offered if one waits for the same hero. If not, **Who is next?** shows everybody else who has a level or something to choose, with the way to the spells of the day if there are new places to prepare. With nobody else left it leads to the page **Spells**, or back to the hero. What a feat comes to for this hero stands in brackets behind its text, and **What changes** tells what the level makes of those they have: [say-what-a-feature-comes-to.md](say-what-a-feature-comes-to.md). How feats, skills and spells are sorted: [sort-what-players-choose-from.md](sort-what-players-choose-from.md).
7. The player hears of a new level by itself, and a game need not do anything for it. As soon as nothing else has their eyes (a fight and its last word, dice, a conversation, a page), the sound `level-up` plays, sparks circle the hero, and the face flashes. Afterwards the arrow on the face goes on blinking and **New level** stands at the bottom, until the level is taken. A press on it leads straight to the screen, and so do Shift H, and the cross held up on a controller. A companion goes up by itself; if there is something to choose for it, **Still to choose** stands there and leads to it in the same ways. While a level waits for its master and it would go along, it has the sign and the sparks as well, and its page leads to the level of the master. To change it:

   - Another sound: a recording `level-up-1.mp3` in `sounds/` of the game. How loud: `level-up` in its `sounds/sounds.yaml`.
   - Another look of the face: the piece `party` gets `rises` (a level waits) and `risen` (the player hears of it right now) for everybody: [replace-a-piece-of-the-screen.md](replace-a-piece-of-the-screen.md).

## Check

- `pnpm check` in your game. It says so if a level costs no more than the one before.
- In the Studio press Play, then H, and the line with the experience: it opens the screen for levels, which says how much the next one costs.
- After a change to the screen or the moment: `npx vitest run apps/studio/test/rising.test.ts apps/studio/test/rises.test.ts` and `pnpm hands "Go up a level"`.

## Pitfalls

- Experience stays with the heroes. If you change the curve later, heroes in old saves keep their points and may have a level more or less waiting. Nobody loses a level.
- What is shared is divided among the living who walk with the party. A larger party gets less for each.
- The classes of the engine are written up to level 5 so far. Nobody goes higher, whatever the numbers say.
- **Learned**, the last line on the left of the screen for a level, shows what the hero had before, to look things up. The same list is the page **Feats** in the book (Shift K). It comes from the build (`apps/studio/src/game/learned.ts`), so new content needs nothing for it but a `text`.
- The sign for a new level stands over a hero as long as a level waits, or something of one is still to be chosen: feats, skill points, scores, choices of the class, spells to learn or to write down. An empty slot of somebody who prepares spells does not count. It has its place on the page of the spells.
- Whoever joins with a class but without feats and skills brings the sign along. If they shall be complete, write `feats` and `skills` into the scene, or take a ready-made hero. `openPicks` says what is missing.
