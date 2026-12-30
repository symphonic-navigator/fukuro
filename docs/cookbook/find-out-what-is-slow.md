# Find out what is slow

Use this when a scene stutters, takes long to open, or when you have built something that draws and want to know what it costs.

## Files

| File | What to do there |
|---|---|
| `scripts/measure.ts` | Counts draws, triangles, uploads and memory for each scene, and finds what is never thrown away |
| `packages/render/src/spend.ts` | `LEVELS`: what each level of quality spends: [add-a-setting-of-quality.md](add-a-setting-of-quality.md) |
| `packages/render/src/stage.ts` | `#shadows`: which shadows are drawn anew |
| `packages/render/src/nearby.ts` | What a large scene does only near the camera: the round piece of ground on which the sun throws shadows, which lamps shine, and whose turn it is to draw shadows (`lampTurns`) |
| `packages/render/src/pace.ts` | `RUNGS`: the steps of the automatic quality |
| `packages/render/src/calm.ts` | How many pictures the scene gets while a window or a conversation is open: half as many as in the last minute at full speed, at least `LEAST` |
| `packages/render/src/slices.ts` | From when on a picture is drawn in slices, and how long one may take: `BEHIND` a window, and `FREE` |
| `assets/base/src/<place>/scape.ts` | `SPEND`: what a place spends at each level |

## Steps

1. Look at the numbers of the real device first. Settings, **Show pictures per second**. The page **Quality** has them too, beside single settings for resolution, lamps, shadows and effects: change one, wait two seconds, and you see what it costs there. They tell where the time goes: is "ms for scripts" near the time of a picture, it is the program. Otherwise it is the graphics chip.
2. Count. Playwright and its Chromium are needed and not part of the repository.

   ```sh
   pnpm --filter @fukuro/studio build
   pnpm measure                                        # all scenes at Medium
   pnpm measure cave-lake --quality=high --passes      # one scene, target by target
   pnpm measure cave-lake --quality=low --draw=/tmp/a  # with pictures, slow without a graphics chip
   ```

   Is it the graphics chip, ask which draw takes most of it:

   ```sh
   pnpm measure cave-lake --costs
   pnpm measure cave-lake --costs --quality=high --with=lamps:5,bloom:false   # High, with single settings changed
   ```

   It works on a machine without a graphics chip. The times say nothing there, the shares do. Look for a mesh whose share is far larger than what one sees of it.

3. Change one thing, build, count again, and compare pictures from before and after.
4. Look for what stays behind. It ends with an error if something grows:

   ```sh
   pnpm measure four-camps,old-cellar --leaks
   ```

   And how long the interface needs to answer while the scene is drawn. Here a machine without a graphics chip is a good one that is far too slow:

   ```sh
   pnpm measure broken-fort --quality=high --answer
   ```

5. What usually costs too much:

   | Finding | What to do |
   |---|---|
   | The time goes up with the size of the window | Shaders. Fewer pixels, fewer texture reads, fewer lamps. A material with a mask or discard also loses the early depth test |
   | Something is drawn that nobody sees | `visible = false`. In a reflection: `setMirror(due, only, never)` in `cave/surfaces.ts` |
   | A mask or discard throws away most of a mesh | The chip works out every point first, all over the screen. Leave out the triangles before: `cutShell` in `cave/geometry.ts` keeps a list of corners for each of 12 sides of the camera, and `cave.test.ts` proves that nothing visible is missing |
   | A material with `DoubleSide` shows one of its sides plain or nearly black | The chip works out all of it first. Give the rich material one side, and draw the other with a second mesh of the same geometry, `BackSide` and a `MeshBasicNodeMaterial`: `outsideMaterial` in `cave/surfaces.ts` |
   | A texture is read from three sides, and mostly one counts | Measure first. Leaving out reads behind a condition needs `grad`, and that made the cave slower on the software chip |
   | A reflection is read softly, with a `biasNode` and mipmaps | Draw it at half the size with `samples: 4`. The bias stays as it is, the chip picks the finer step by itself. Compare pictures: exactly half is close to the full size, two thirds is not |
   | A reflection is drawn all over, and only a part of it is water | `frameOf` in `cave/geometry.ts` finds the part of the picture with water, and `frame(part)` in `cave/surfaces.ts` draws only that. No water, no reflection |
   | A picture of your own, such as a reflection, is finer than the scene | Give your `LandScape` a `resize(share)`. The stage calls it whenever the picture gets smaller or larger |
   | Every third picture takes longer | Work that comes in one lump. Let the parts take turns, as the lamps do in `#shadows` |
   | It costs more the larger the scene is, though the picture shows the same | Something goes through all of the scene. Ask first what is in the picture, as `#clearView` and `#followSun` do in the stage |
   | The picture stands still for a moment after a deed or while planning | Something is worked out anew that nobody changed. See below |
   | Opening a scene takes long | Loops over pixels in scripts. Sort out what cannot matter before the inner loop, and check that the result stays the same bit by bit |

6. Look for short stops. What runs all the time (areas, scripts of the game, patrols, the clock) costs about a tenth of a millisecond for each picture. What players feel are single long pictures: the interface is built anew after every deed, and asks the rules what is possible now. Record a few seconds of a fight in the devtools of the browser, **Performance**, and look for the long blocks, not for the average. Read downwards until you find the question that is asked over and over. Then keep the answer:

   | What the answer depends on | Where to keep it |
   |---|---|
   | Only the map of a fight: ways, lines of sight | `boardOf` in `packages/rules/src/space.ts`. A map is never changed in place, and `copyState` hands on the same one. Whoever opens a door puts a new map there: `encounter.map = { ...encounter.map, walls }` |
   | The whole state | A `WeakMap` with the state as its key, as `personOf` in `apps/studio/src/ui/people.tsx`. Every deed makes a new state, and the old answers go with it |
   | Only where somebody can walk | `movesOf` instead of `optionsFor` |
   | Only what lies near | `space.floorsNear` instead of `space.allFloors` |

   Never read the layout (`offsetWidth`, `getBoundingClientRect`) in an effect that runs after every change, unless there is something to place.

7. When the chip is too slow for the chosen quality, the scene may stutter, but the interface may not. Both share one graphics chip, and it can't be interrupted. So a thread of its own for the scene would not help.

   - **Behind a window** the scene gets half of its usual pictures. `OPEN` in `apps/studio/src/ui/Table.tsx` says what counts: every open `<dialog>`, `role="dialog"`, `role="alertdialog"`, `data-ui-window` and the conversation. A page of your own needs one of them, and nothing else. Bars that are always there don't count. The player can turn it off: **Half the pictures behind windows**.
   - **A picture that takes long** is drawn in strips, and the next one waits until the chip is done with the one before. `stage.sliced` tells how many. Time stands still meanwhile: `move` and `Guest.every` run once for each picture, but whatever hangs on the scene itself, such as `onBeforeRender`, runs once for each strip.

## Check

`npx vitest run packages/render` lets machines of different speed run against the automatic quality. `pnpm measure all --leaks` has to end without an error. A faster way through the rules has to come to the same end: play the same fight with the old and the new code, `pnpm sim --scene broken-fort --seed 3`, and compare line by line.

## Pitfalls

- The same scene costs more when the camera is close: then the rock fills the picture, and not the black around it. Compare two builds only from the same place.
- Times from a machine without a graphics chip say nothing about one that has it. Counts do.
- Whoever makes a render target, a pass, an effect or a texture also calls its `dispose()`. three.js never does. Things of the pipeline go into `#held` in the stage.
- A render target with `format: RGBFormat` loses the alpha of everything that is drawn into it, and all that is transparent disappears without an error. For fewer bytes use `internalFormat`, as `#slim` in the stage does.
- `quality` for assets and shows is `low`, `medium` or `high`. Frugal is Low for them.
- A new step in `RUNGS` has to cost less than the one before.
