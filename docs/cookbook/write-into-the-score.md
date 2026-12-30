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
2. Add the command to `shortcutOf`. The card then has the name and the symbol from the skill bar. This is the line for maneuvers and the like:

   <!-- from: apps/studio/src/game/score.ts -->
   ```ts
   case 'charge': case 'trip': case 'disarm': case 'bull-rush': case 'withdraw': return { kind: c.type }
   ```

   Without it the note works too, but shows the bare name of the command.
3. If the deed changes the order of turns, as `delay` and `ready` do, add it to `LAST` in the same file. The score follows the order of turns, so it can't change it. The end of a turn is no deed: it leads to the next hero who can be written, also into the next round, as long as no enemy acts before.
4. If it rolls, its event has to carry `faces` and has to come out of `throwsOf`. The percentage on the card is read from there: every good side of the die is five percent.
5. While the score plays, a deed is spared if everybody it is aimed at is an enemy who has fallen in the meantime, dying or dead. A walk that led only there is spared with it. Nothing is spent, no rope breaks, and the sheet stays open for whoever still has their action. `needless` in `packages/crpg/src/score.ts` reads this from `target` and `targets`. A deed that is meant for the fallen says so in its action: `aid`, or one of the tags `targets-dead` and `only-dying`. A deed against somebody who already lay there when the playing began is meant that way, and is played. An area without a target is always played.
6. Test what it does for others. This shows that a trip gives four more sides to whoever strikes afterwards:

   <!-- from: packages/crpg/test/score.test.ts -->
   ```ts
   const { notes: found, beats, state } = rehearse(trip, strike('pell'))
   ```

   Take the expected number from the rulebook.

## Check

- `npx vitest run packages/crpg/test/score.test.ts apps/studio/test/score.test.ts` passes.
- `pnpm dev`, start a fight, press P. Order the deed, then a strike that should gain from it. A rope joins the two, and the mark on it says what it is worth: +20% are four sides. Click the strike twice, or press A on it with a controller: without your deed on the paper, it has to be among those who can help. Press Space and watch it play. Do it once more with a hero who comes first in the next round: end the turn on paper, and write it behind the bar line.

## Pitfalls

- **Gather** on the sheet lets everybody wait for the last hero of the round, with `delay`. A deed that takes a standard or a move action of a turn, or walks, ends that chance by itself: `packages/crpg/src/gather.ts` reads what is left of the turn, never the name of a deed. `apart` there says why nobody can gather, and the button tells it.
- With **Afterwards: End their turns** whoever took part ends their turn as soon as everything is played. Whoever has done nothing in this turn, or has had to let go of a deed, keeps it: `#rest` in `apps/studio/src/game/score.ts`.
- Don't declare links. If no rope appears, the deed has changed nothing the rules can count: look at its effect, not at the score.
- Looking ahead happens in a worker, so the page follows a moment after the order. `score.trying` says so. Tests without a worker have the page at once.
- Looking ahead runs a command many times. A handler that keeps something outside of the state breaks it.
- The rehearsal hopes with an 11 first, then 14, 17, 19 and 20, until everything has worked. It never shows a critical hit that was not needed.
- A blow that wins the fight on paper may still miss. So whatever is written after it, also by the other heroes, is written for that case: with the enemy on their feet, and with the action of the blow spent. If the blow lands, nobody does the rest. Only if no die can stop the victory, later deeds say "the fight is won by then". A deed that wins has to roll its own d20 or leave the enemy a save, otherwise it counts as certain.
- Questions are answered by the simple AI while looking ahead. When the score is played, the player is asked as usual.
- Deeds on one beat are one film. If a later one of them fells somebody or ends the fight, its film begins later, so that no die falls for the dead: `fallsLast` in `apps/studio/src/game/session.ts`.
