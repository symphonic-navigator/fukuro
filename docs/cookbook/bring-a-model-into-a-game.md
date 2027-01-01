# Bring a 3D model into a game

Use this when somebody in your game shall have a model file of their own, and the engine has no such figure. Nothing in the engine is changed. How to make the file, with skeleton and clips: [add-a-creature-model.md](add-a-creature-model.md), steps 1 and 2.

## Files

| File | What you do there |
|---|---|
| `code/files/<name>.glb` in the folder of the game | One skinned mesh with its clips. Not in the repository |
| `code/assets/<name>.ts` | What is in the file, and what the figure holds |
| `code/index.ts` | A line in `assets` |
| `content/creatures/<name>.yaml` | Who gets the figure: `look: { asset: figure.<name> }` |
| `assets/heroes/tools/embers.ts` in the engine | Finds embers and fiery eyes in the picture, and makes light of them |

## Steps

1. Put the file into `code/files`.

2. Only if something on it glows: let the tool find it. It looks for bright orange. The picture at the end shows what it has found. A number behind it says how bright embers are at least (150). Take 85 for a dark model.

   ```sh
   cd assets/heroes
   node tools/embers.ts golem.glb golem-lit.glb 1024 what-glows.png 150
   ```

3. Describe the figure. Every field of `info` is in [add-a-creature-model.md](add-a-creature-model.md), step 3. `glows` says how bright the embers are. `holds` draws what is always in its right hand: grip at the origin, pointing up. Without `holds` it is the `weapon` of the look.

   ```ts
   import { modelFrom, type FigureAsset, type ModelInfo } from '@fukuro/game/figures'
   import type { Engine } from '@fukuro/game'

   const INFO: ModelInfo = {
     height: 1.3, glows: 2,
     bones: { hips: 'Hips', right: 'RightHand', left: 'LeftHand', feet: ['LeftFoot', 'RightFoot'] },
     poses: { idle: { clip: 'idle' }, walk: { clip: 'walk' }, bite: { clip: 'swing', hit: 1.2, to: 1.8 }, hurt: { clip: 'hurt', hit: 0.4 } },
     seconds: { walk: 0.6, bite: 1.1, hurt: 0.5 },
   }
   export const golem = (engine: Engine): FigureAsset => modelFrom(engine, { id: 'figure.golem', name: 'Golem', file: 'golem.glb', info: INFO })
   ```

   A person who looks like a photograph needs `real: true` in `info` and `face: true` beside it: [bring-people-that-look-real.md](bring-people-that-look-real.md).

4. Add it in `code/index.ts`: `defineCode((engine) => ({ assets: [golem(engine)] }))`.

5. Say where the file comes from, before the game goes out: [say-what-may-be-done-with-a-game.md](say-what-may-be-done-with-a-game.md).

## Check

```sh
npx vitest run packages/game/test/figures.test.ts assets/heroes/test/ember.test.ts   # in a game: pnpm check
pnpm dev    # /gallery.html?gl&poses=figure.golem shows all poses, then play the scene and look at it from near
```

## Pitfalls

- Blows with natural weapons play `bite`, blows with a weapon from the bag play `swing`. A creature that has only one of them gives both the same clip.
- Without the file a figure built by code stands in. While the file is on its way nobody is seen there: [show-what-is-loading.md](show-what-is-loading.md). `standIn` names another one than `figure.humanoid`, and it takes its colors from the look. So keep them there.
- `glows` does nothing without a picture for it in the file, and nothing on a figure with `own` colors: there the same picture says what is hair, skin and cloth.
- Rust and skin in strong light can count as embers, above all with a low number. Look at the picture the tool writes.
- From where the player looks, eyes are only a few points wide. If the picture is too small for them, paint your own and set it as the emissive picture of the material.
- An ID the engine has already covers its figure.
