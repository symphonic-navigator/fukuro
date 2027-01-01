# Show a roll, and say what it is for

Use this when something new rolls a d20 and the player should see the die: which faces are good, how it falls, what came out. Attacks, saves and skill checks already do this. A handler that calls `check()` or `save` needs nothing from here.

## Files

| File | What to do there |
|---|---|
| `packages/rules/src/events.ts` | Give the event the field `faces` |
| The code that rolls | Fill `faces` with `facesOf` |
| `packages/crpg/src/throws.ts` | Turn the event into a throw: title, goal, outcome in a word |
| `apps/studio/src/game/commander.ts` | Give the hint its `coats`, if the player aims before the roll |

## Steps

1. Describe the roll once: what has to be reached, with which bonus. `facesOf({ goal, bonus })` gives the paint. A natural 1 always fails and a natural 20 always works; for skill checks, where that isn't so, add `one: false, twenty: false`, unless the story [gave them an outcome](let-a-roll-go-critical.md). `threat` is the lowest face that may be critical.
2. Put the result into the event, as a string of 20 letters: `m` fails, `h` works, `c` may be critical. An event where nothing was rolled has `faces: ''`.
3. Add a branch to `throwsOf` that returns one throw per die, in the order they fell. This is the branch for saves:

   <!-- from: packages/crpg/src/throws.ts -->
   ```ts
   if (event.type === 'save' && event.natural > 0) {
     const { saver: who, natural, bonus, total, dc: goal, faces, success: good } = event
     return [{ who, target: null, kind: 'save', what: `${SAVE_NAMES[event.save] ?? event.save} save`, title: `against ${event.against}`, ...(event.ends ? { note: 'It is still at work. A success ends it.' } : {}), natural, bonus, parts: wholeParts(event.parts, bonus), total, goal, against: 'DC', faces, good, word: good ? 'Resisted' : 'Failed' }]
   }
   ```

   Keep `what`, `title` and `word` short: a slip has two lines, and three slips may lie there at once.

   From here on it works by itself: the tray lets the die fall, lays a slip beside it, and the log and the film wait for it. The slip shows `what` ("Fortitude save"), `title` ("against Adder Poison"), every part of the bonus, the total and the outcome. A check that is no skill gets its words in `CHECKS` in `packages/crpg/src/log.ts`.
4. Put every bonus into `parts` of the event, with a `label` the player understands. What is missing shows up as "this roll", and a test complains.
5. For dice other than a d20 use `ctx.roll()` and say what they are for. The bonus goes in there, too, and is not added afterwards, or nobody sees it:

   ```ts
   ctx.roll('1d6', ctx.self, ctx.feature.name, 1, { use: 'damage', bonus: 3, label: 'caster level' })
   ```

   `use` is one of damage, healing, ability-damage, duration, chance and other. Nothing waits for such a slip: it is laid down while the film goes on. Its dice fall beside it, with their real shape: 2, 3, 4, 6, 8, 10, 12 or 20 sides. More than 20 at once are only on the slip.

   A blow with a weapon throws the dice for its damage **together with the d20**, as one does at a table. An event of your own can do this, too: give it `dice`, such as `'2d6'`, hit or miss, and put it into `weapon` of the attack throw in `throwsOf`. `fallTogether` in `packages/crpg/src/throws.ts` finds the numbers in the damage that follows. After a miss there are none, because the rules have not rolled any. Dice fall all the same, or they would give the hit away, and then fade: "Damage: not needed".

   A number up to 100 that decides something, and belongs to a d20: `percent: true` in the throw shows two ten-sided dice, `together: true` lets them fall at the same time as the throw before. The miss chance does this. Its event has `veil`, with the chance, the number, and `why`: `blind`, `unseen`, `dark`, `dim`, or the id of the feature that hides the target.

   A feature of your own that hides somebody needs only the modifier `miss-chance`: the slip, the log and the word over the head say its name by themselves ("missed: in steam, 20%"). For dark and dim light and for the unseen the words are in `VEILS` in `packages/crpg/src/log.ts`.
6. A save that ends something the creature already has, such as poison: `ends: true` in the options of `ctx.save`. The slip then says that it is still at work.
7. If the player aims first, set `coats: coats(parts, roll)` in the hint. `parts` are the counted bonuses, `roll` is the same roll as in step 1. The hint then paints the die bonus by bonus.
8. To show a die anywhere else, use the component: `<Die value={14} />` is a plain one, `<Percent value={57} goal={21} />` the pair for a number up to 100, `<Die faces={faces} value={14} fall={{ from: { x: 0, y: 400 }, seconds: 1 }} />` falls and comes to lie on 14.
9. Where the dice lie is not up to the event. `apps/studio/src/game/dice-place.ts` decides it. In a window at least twice as wide as high they lie at the right side, below the small map or left of it, so that the middle stays free. Otherwise, and when so many fall at once that they would reach the middle, they lie beside whom the roll is about. Something new that stands at the right side belongs into `Table` there, with a line in `apps/studio/test/dice-place.test.ts`; if it comes while dice lie there, add its class to the `panel` in `Lane` of `apps/studio/src/ui/Dice.tsx`, and the dice move out of its way.

## Check

- `npx vitest run packages/rules/test/faces.test.ts packages/crpg/test/throws.test.ts` passes. One test plays whole fights and compares every die with what the rules decided. Add your event there.
- `pnpm dev`, start a fight, roll, and watch the die, the slip beside it and the log agree. Settings, Dice says whose rolls are shown: all (the default), one's own, or none.

## Pitfalls

- Never roll for the show. The number is in the event before the die moves. The die only turns so that this number ends on top. The one exception are the dice for the damage after a miss. They count for nothing, come from the number of the d20, and are in no log.
- Don't compute the paint a second time in the interface. Two formulas will differ one day, and then the die lies.
- There is one table for the fight and the road, in `apps/studio/src/gui/Playing.tsx`. Do not draw a second `DiceTray` in a view: when the view changes, a die that already lies would fall again. If something large needs the place, call `studio.tray.makeRoom()`.
- Dice wait for the player's eyes. A roll nobody has to wait for (initiative, hidden checks) should not be a throw. Initiative is in the log, with all its parts. Sneaking is different: its dice fall while everybody walks on, and `creptThrows` picks the two that matter most, so that a whole party does not fill the table. The rolls behind a find are laid down without a fall by `findsOf`, once it is found.
