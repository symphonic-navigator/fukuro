# Find out what is slow

Use this when a scene stutters, takes long to open, or when you have built something that draws and want to know what it costs.

## Files

| File | What to do there |
|---|---|
| `scripts/measure.ts` | Counts draws, triangles, uploads and memory for each scene, and finds what is never thrown away |
| `packages/render/src/stage.ts` | `LEVELS`: what each level of quality spends. `#shadows`: which shadows are drawn anew |
| `packages/render/src/nearby.ts` | What a large scene does only near the camera: the round piece of ground on which the sun throws shadows, and which lamps shine |
| `packages/render/src/pace.ts` | `RUNGS`: the steps of the automatic quality |
| `assets/base/src/<place>/scape.ts` | `SPEND`: what a place spends at each level |

## Steps

1. Look at the numbers of the real device first. Settings, **Show pictures per second**. They tell where the time goes: is "ms for scripts" near the time of a picture, it is the program. Otherwise it is the graphics chip.
2. Count. Playwright and its Chromium are needed and not part of the repository.

   ```sh
   pnpm --filter @fukuro/studio build
   pnpm measure                                        # all scenes at Medium
   pnpm measure cave-lake --quality=high --passes      # one scene, target by target
   pnpm measure cave-lake --quality=low --draw=/tmp/a  # with pictures, slow without a graphics chip
   ```

3. Change one thing, build, count again, and compare pictures from before and after.
4. Look for what stays behind. It ends with an error if something grows:

   ```sh
   pnpm measure four-camps,old-cellar --leaks
   ```

5. What usually costs too much:

   | Finding | What to do |
   |---|---|
   | The time goes up with the size of the window | Shaders. Fewer pixels, fewer texture reads, fewer lamps. A material with a mask or discard also loses the early depth test |
   | Something is drawn that nobody sees | `visible = false`. In a reflection: `setMirror(due, only, never)` in `cave/surfaces.ts` |
   | A picture of your own, such as a reflection, is finer than the scene | Give your `LandScape` a `resize(share)`. The stage calls it whenever the picture gets smaller or larger |
   | Every third picture takes longer | Work that comes in one lump. Let the parts take turns, as the lamps do in `#shadows` |
   | It costs more the larger the scene is, though the picture shows the same | Something goes through all of the scene. Ask first what is in the picture, as `#clearView` and `#followSun` do in the stage |
   | Opening a scene takes long | Loops over pixels in scripts. Sort out what cannot matter before the inner loop, and check that the result stays the same bit by bit |

## Check

`npx vitest run packages/render` lets machines of different speed run against the automatic quality. `pnpm measure all --leaks` has to end without an error.

## Pitfalls

- Times from a machine without a graphics chip say nothing about one that has it. Counts do.
- Whoever makes a render target, a pass, an effect or a texture also calls its `dispose()`. three.js never does. Things of the pipeline go into `#held` in the stage.
- A render target with `format: RGBFormat` loses the alpha of everything that is drawn into it, and all that is transparent disappears without an error. For fewer bytes use `internalFormat`, as `#slim` in the stage does.
- `quality` for assets and shows is `low`, `medium` or `high`. Frugal is Low for them.
- A new step in `RUNGS` has to cost less than the one before.
