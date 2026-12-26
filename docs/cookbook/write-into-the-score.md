# Let a deed appear in the score

Use this when you have added a command, and heroes should be able to write it into the score: a turn that is noted down first and then played. Spells, items, weapons and features need nothing from here. They use commands the score already knows, and it finds by itself whom they help.

## Files

| File | What to do there |
|---|---|
| `apps/studio/src/game/score.ts` | `shortcutOf`: say which skill of the bar the command came from |
| `packages/crpg/src/throws.ts` | Only if it rolls a d20 of a new kind: see [show a roll](show-a-roll.md) |
| `packages/crpg/test/score.test.ts` | A test that shows what the deed is worth to others |

## Steps

1. Give the command an `actor`. Its target is called `target`, or `targets` for several. The paper reads these names.
2. Add the command to `shortcutOf`. The note then has the name and the symbol from the skill bar. This is the line for maneuvers and the like:

   <!-- from: apps/studio/src/game/score.ts -->
   ```ts
   case 'charge': case 'trip': case 'disarm': case 'bull-rush': case 'step': case 'withdraw': return { kind: c.type }
   ```

   Without it the note works too, but shows the bare name of the command.
3. If the deed ends the turn, add it to `LAST` in the same file. A score is about what happens inside of one turn.
4. If it rolls, its event has to carry `faces` and has to come out of `throwsOf`. The chance on the note and the good sides are read from there.
5. Test what it does for others. This shows that a trip gives four more sides to whoever strikes afterwards:

   <!-- from: packages/crpg/test/score.test.ts -->
   ```ts
   const { notes: found, beats, state } = rehearse(trip, strike('pell'))
   ```

   Take the expected number from the rulebook.

## Check

- `npx vitest run packages/crpg/test/score.test.ts apps/studio/test/score.test.ts` passes.
- `pnpm dev`, start a fight, press P. Order the deed, then a strike that should gain from it. A curve joins the two, and the mark on the second note says how many sides it is worth. Press Space and watch it play.

## Pitfalls

- Don't declare links. If no curve appears, the deed has changed nothing the rules can count: look at its effect, not at the score.
- Looking ahead runs a command many times. A handler that keeps something outside of the state breaks it.
- The rehearsal hopes with an 11 first, then 14, 17, 19 and 20, until everything has worked. It never shows a critical hit that was not needed.
- Questions are answered by the simple AI while looking ahead. When the score is played, the player is asked as usual.
