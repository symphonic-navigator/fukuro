# Raise hills and cliffs

Use this when open ground should rise: a mound, a hillside, a bluff with a cliff. It counts for walking, seeing, shooting and fighting, and it is drawn from the same numbers.

## Files

| File | What you do there |
|---|---|
| `scenes/<scene>.yaml` | `hills` |

`scenes/raven-bluff.yaml` has a bluff, a shoulder, a mound, and a wall that goes up a slope.

## Steps

1. Put a hill on a plain floor (`floor`, not `land`). `at` is the middle and `size` all of it with its slopes, in squares. `height` is in **feet** above the lowest ground.

   <!-- from: scenes/raven-bluff.yaml -->
   ```yaml
  - { key: bluff, at: [21, 10], size: [18, 14], height: 15, slope: [0, 3, 8, 0] }
   ```

2. `slope` says how many squares wide the way up is. One number for all sides, or four: right, down, left, up on the map. 0 is a cliff. Divide the height by it:

   | Feet for each square | |
   |---|---|
   | up to 4 | Easy to walk |
   | 4 to 6 | Steep: going up costs double, going down and along does not |
   | more than 6 | Nobody walks here. Use a [ladder or stairs](build-on-several-floors.md) |

3. Give it another form. `round: true` makes a mound, `turn` turns it in degrees. Where hills lie on each other, the highest counts, so several make one grown shape:

   <!-- from: scenes/raven-bluff.yaml -->
   ```yaml
  # Its shoulder, so that the cliff is no straight line.
  - { key: shoulder, at: [28, 13], size: [9, 9], height: 10, slope: [2, 2, 0, 0] }
   ```

4. Put things and people on it without a `height`. They stand on the hill. Walls go up the slope in steps. Write a `height` only for what is meant to be somewhere else, such as a guard on a bridge.
5. That is all. In a fight whoever stands higher and strikes down in melee has +1, and nobody sees or shoots through the hill. An effect can ask for the tag `higher-ground`.
6. In code: `groundHeight(scene)` gives the height in feet at a place, and `lifted(scene)` the scene with everything at its height. Give `groundOf` the lifted one:

   <!-- from: apps/studio/test/hills.test.ts -->
   ```ts
const scene = lifted(read.scene)
const deps = { scene, ground: groundOf(scene, footprint, land), content }
   ```

In the Studio: palette, **Hills and cliffs**. Draw from corner to corner. A click on its ground chooses it; the fields on the right change height and slopes. Move it on the **Map** (M), which shows high ground brighter and cliffs as lines.

Cliffs look like the first floor asset with `cliffs: true`. In the engine that is `floor.rock`.

## Check

```sh
pnpm map raven-bluff       # your scene instead: can one get up there?
pnpm check
npx vitest run apps/studio/test/hills.test.ts packages/crpg/test/hills.test.ts
```

Then press **Play** in the Studio and click on the top.

## Pitfalls

- "There is no way": every side is steeper than 6 feet for each square. Widen one slope.
- Hills lie on plain floors only. A landscape brings ground of its own, and `pnpm check` says so. Beside a landscape, in another region, they are fine.
- Heights of floors, stairs and links count from the lowest ground, not from the hill. A bridge from a hilltop of 15 feet is at `height: 15`.
- `slope` is measured inside `size`. A hill 6 squares wide with slopes of 3 on both sides has only a ridge on top.
- On the map, a hilltop as high as an upper floor shows on the page of that floor.
