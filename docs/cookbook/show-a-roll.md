# Show a roll as a painted die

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
     return [{ who: event.saver, target: null, kind: 'save', title: `${SAVE_NAMES[event.save] ?? event.save} save`, natural: event.natural, bonus: event.bonus, goal: event.dc, against: 'DC', faces: event.faces, good: event.success, word: event.success ? 'Resisted' : 'Failed' }]
   }
   ```

   From here on it works by itself: the tray lets the die fall, and the log and the film wait for it.
4. If the player aims first, set `coats: coats(parts, roll)` in the hint. `parts` are the counted bonuses, `roll` is the same roll as in step 1. The hint then paints the die bonus by bonus.
5. To show a die anywhere else, use the component: `<Die value={14} />` is a plain one, `<Die faces={faces} value={14} fall={{ from: { x: 0, y: 400 }, seconds: 1 }} />` falls and comes to lie on 14.

## Check

- `npx vitest run packages/rules/test/faces.test.ts packages/crpg/test/throws.test.ts` passes. One test plays whole fights and compares every die with what the rules decided. Add your event there.
- `pnpm dev`, Settings, Dice: "Show all rolls". Aim, roll, and watch the die, the word below it and the log agree.

## Pitfalls

- Never roll for the show. The number is in the event before the die moves. The die only turns so that this number ends on top.
- Don't compute the paint a second time in the interface. Two formulas will differ one day, and then the die lies.
- Dice wait for the player's eyes. A roll nobody cares about (initiative, hidden checks) should not be a throw.
