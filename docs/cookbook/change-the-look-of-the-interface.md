# Change the look of the interface in a game

Use this to choose how frames and buttons of a game look, and to let a story change it: the lamp goes out, flickers, and when it burns again everything is made of something else.

## Files

| File | What you do there |
|---|---|
| `game.yaml` | `interface`: the look the game begins with |
| `stories/<name>/*.yaml` | The effect `set-interface` |
| `game.yaml`, `settings:` | `told-interface`: whether the new look goes along everywhere |
| `scenes/<name>.yaml` | `interface-at-home`: the look that belongs to this place |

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
4. Shall players get used to it slowly? Then the new look shows only where it belongs, and everywhere else the one from `game.yaml` is back:

   ```yaml
   # game.yaml
   settings:
     told-interface: at-home     # everywhere, if you leave it out
   ```

   ```yaml
   # scenes/<name>.yaml
   interface-at-home: wire-and-thorns
   ```

   In the Studio it is **Interface** on the page of the scene. The story still has to put the look on: the mark alone changes nothing. As soon as a hero who comes along has a mythic tier, the look shows everywhere, with the flicker. Between two scenes it changes while the picture is dark. Old saves follow the setting too.

## Check

- `pnpm story check <folder>` says if a story names a look that is not there.
- `npx vitest run packages/crpg/test/check.test.ts packages/ui/test/skins.test.ts`
- `pnpm dev`, play up to that line, and look at the flicker. Then save, load, and open the book: the look is still the new one.

## Pitfalls

- It flickers only when it changes while somebody plays. A save that is loaded shows its look at once.
- The flicker never flashes more than three times a second, and whoever has asked their system for less movement sees none. Don't add flashes of your own around it.
- With `at-home` and no scene that has the mark, a changed look is seen nowhere before the first mythic tier.
- A region of a [joined scene](join-scenes-without-a-seam.md) has no look of its own: the mark of the whole scene counts.
- Two sides without a leaning that has `seam: true` look good, but the seam never moves.
