# Change the look of the interface in a game

Use this to choose how frames and buttons of a game look, and to let a story change it: the lamp goes out, flickers, and when it burns again everything is made of something else.

## Files

| File | What you do there |
|---|---|
| `game.yaml` | `interface`: the look the game begins with |
| `stories/<name>/*.yaml` | The effect `set-interface` |

## Steps

1. Choose the look at the beginning. Without the line it is `driftwood`.

   ```yaml
   # game.yaml
   interface: driftwood
   ```

   | Look | |
   |---|---|
   | `driftwood` | Bleached boards, rope and sailor's knots. Belongs to nobody |
   | `wire-and-thorns` | Gold wire on the left, thorns with embers on the right. The seam between them moves with the [leaning](add-a-leaning.md) that has `seam: true` |

   Or one of your own, out of the folder `interface/` of the game: [bring-your-own-look.md](bring-your-own-look.md).
2. Change it where the story turns. It works wherever effects do: at an option, a line, a reaction, the end of a quest.

   ```yaml
   effects:
     - { do: set-interface, with: { to: wire-and-thorns } }
   ```

   The screen flickers for four seconds, and the new look stays, in saves too. It changes back in the same way.
3. Put it at a line where nobody has to read or choose, or let the next line wait until it is over. In a [sequence](show-a-sequence.md) it is the effect of a step.

## Check

- `pnpm story check <folder>` says if a story names a look that is not there.
- `npx vitest run packages/crpg/test/check.test.ts packages/ui/test/skins.test.ts`
- `pnpm dev`, play up to that line, and look at the flicker. Then save, load, and open the book: the look is still the new one.

## Pitfalls

- It flickers only when it changes while somebody plays. A save that is loaded shows its look at once.
- The flicker never flashes more than three times a second, and whoever has asked their system for less movement sees none. Don't add flashes of your own around it.
- Two sides without a leaning that has `seam: true` look good, but the seam never moves.
