# Bring a body without legs

Use this for a snake, an eel, a worm. Nobody makes clips for it: it lies along the way its head has gone, gets long and slithers while it moves, and winds itself up again where it stops. It strikes, flinches and dies by itself too.

## Files

| File | What you do there |
|---|---|
| `content/creatures/<name>.yaml` | Who gets the figure, and how long it is |
| `code/files/<name>.glb`, `code/assets/<name>.ts` in a game | A body of its own. In the engine: `assets/heroes/files` and `HERO_ASSETS` |
| `packages/render/src/serpent.ts` | The movement: `serpentFigure` |

## Steps

1. A snake with other colors or another length needs no file:

   ```yaml
   look: { asset: figure.viper, size: 0.5, fur: "#4d5a3c", steps: slither }
   ```

   `figure.viper` is the model. `figure.snake` is made by code and stands in while the file is missing; it takes `belly`, `mark` and `eyes` too. Both are three times their `size` long, in squares from nose to tail: 0.34 is an arm, 0.85 a grown man. `fur` turns the color of the skin, its pattern stays. `steps: slither` is the sound.

2. A body of its own: make a file in which it lies **straight**, the nose toward +z and the back up, with one skin over these bones. None of them is turned.

   | Bone | Where |
   |---|---|
   | `Head` | Where the neck begins. Has to be there |
   | `Spine0`, `Spine1` and so on | One behind the other down to the tail. 30 to 40 of them, or a tight coil gets corners |
   | `Jaw`, on `Head` | At the hinge. Opens when it bites. May be missing |
   | `Tongue`, on `Head` | Where it comes out. Grows along z when it flicks. May be missing |

   Make the body itself by a script: a tube of rings, each ring bound to the two nearest bones. Services make good heads and good skin, but no long thin bodies.

3. Say that it is there:

   ```ts
   import { serpentFrom, type FigureAsset } from '@fukuro/game/figures'
   import type { Engine } from '@fukuro/game'

   export const eel = (engine: Engine): FigureAsset => serpentFrom(engine, { id: 'figure.eel', name: 'Eel', file: 'eel.glb', own: '#3c4438' })
   ```

   `own` is the color of its skin on the whole. Without it `fur` does nothing. `lengthOf` says the length in another way than by `size`.

4. A body made by code works as well: build it with the same bones and give it to `serpentFigure(body, { length })`, as `snake()` in `assets/base/src/figures.ts` does.

## Check

```sh
npx vitest run packages/render/test/serpent.test.ts assets
pnpm dev       # /gallery.html?gl&poses=figure.<name> shows the poses, the scene shows how it goes
```

Look at it in a scene: walk around a corner, stop, and set off again before it has wound itself up.

## Pitfalls

- Every figure needs a body of its own: `serpentFigure` takes the bones out of it. Copy a body from a file with `clone` of `SkeletonUtils`, as `serpentFromFile` does.
- While it goes it lies over several squares. The rules know only the square it stands on.
- A clip that is in the file is not played.
- `falls` is `limp`: whoever falls is not turned over as a whole. The head sinks and the belly comes up.
- The mouth needs an inside: a roof, a floor and a throat. Otherwise one looks through the head when it bites.
