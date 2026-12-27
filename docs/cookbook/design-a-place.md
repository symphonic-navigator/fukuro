# Add a place that is one whole landscape

Use this when walls and furniture from the palette are not enough: a cave, a tavern, a ship. A landscape draws itself, lights itself, and says which squares are open.

## Files

| File | What you do there |
|---|---|
| `assets/base/src/<place>/shape.ts` | The place as numbers: size, furniture, lights, and `blocks(x, y)`. No graphics |
| `assets/base/src/<place>/scape.ts` | The `LandAsset`: `build(quality)` makes the meshes, `update` moves what moves |
| `assets/base/src/index.ts` | Add it to `BASE_ASSETS` |
| `scenes/<scene>.yaml` | `land`, `mood`, `rotation`, `parts` |

`assets/base/src/tavern` is a room, `assets/base/src/cave` is ground that rises and falls.

## Steps

1. Write `shape.ts` first. Everything counts in squares. The rules only ask `blocks`:

   <!-- from: assets/base/src/tavern/shape.ts -->
   ```ts
   export function blocks(x: number, y: number): 'none' | 'movement' | 'sight' {
     if (x < 1 || y < 1 || x > SIZE[0] - 1 || y > SIZE[1] - 1) return 'sight'
   ```

2. Build the meshes from the same numbers. For a room take the `Builder` in `tavern/geometry.ts`: `box`, `lathe` and `stone` collect everything in few meshes, and `build()` puts the steady light on every corner.
3. Fill in the `LandAsset`:

   | Field | Meaning |
   |---|---|
   | `size`, `blocks`, `rough`, `height` | What the rules and the feet need |
   | `glow(x, y)` | Steady light for whoever stands there, and from where it comes |
   | `lamps` | Real lamps for the figures. The landscape itself does not have to use them |
   | `mood` | The light that the editor chooses with it. Moods are in `MOODS` in `packages/render/src/stage.ts` |
   | `parts` | Things that can change, with every way they can look: `{ 'cellar-door': ['closed', 'open', 'broken'] }` |
   | `build(quality)` | Gives `object`, `update(now, camera, lamps, people)`, `setParts(parts)` and `dispose()`. With pictures of your own, such as a reflection, also `resize(share)` |

4. Use it in a scene. `rotation` is where the camera begins. `parts` ties a thing to the story: the first rule that holds wins, and without one the part looks as it did at first.

   <!-- from: scenes/dry-cellar-tavern.yaml -->
   ```yaml
   parts:
     cellar-door:
       - { state: state.door-broken, shows: broken }
       - { state: state.cellar-open, shows: open }
   ```

## Check

```sh
npx vitest run assets/base/test/tavern.test.ts   # write one like it: every open square can be reached
npx vitest run apps/studio/test/story.test.ts    # scene, parts and story fit together
pnpm dev                                         # look at it in Low, Medium and High, from all four sides
```

## Pitfalls

- A square is open if its middle and at least half of it are free. Stools may stand in the way of the eye, but not of the feet: put them near corners of squares.
- Walls between the camera and the room have to go down. `update` gets the camera; the tavern cuts each wall the camera looks over.
- Work out light once and keep it (`tavern/light.ts`). Every real lamp costs each pixel in every picture, and a weak graphics chip feels it.
- Geometry that all levels of quality share must not be thrown away in `dispose()`.
- `build` also runs in tests, without a browser: no canvas, no pictures.
