# Bring people that look real

Use this when somebody in your game shall look like a photograph and not like a painted miniature. How a model file gets into a game at all: [bring-a-model-into-a-game.md](bring-a-model-into-a-game.md).

## Files

| File | What you do there |
|---|---|
| `code/files/<name>.glb` | One person: a skeleton with clips, one or more skinned meshes. Not in the repository if a service made it |
| `code/people.ts` | A `ModelInfo` for each and `modelFrom` |
| `code/index.ts` | Hands them over as `assets` |
| `content/heroes/<name>.yaml` | `looks: { figure: figure.<name> }` |

## Steps

1. Make the file. The clips and the bones are those of [add-a-creature-model.md](add-a-creature-model.md). A head may be a mesh of its own on the same skeleton: then it can have a picture of its own, and all its pixels go into the face.

2. Say what is in it:

   ```ts
   import type { Engine } from '@fukuro/game'
   import { modelFrom, type FigureAsset, type ModelInfo } from '@fukuro/game/figures'

   const FERRYMAN: ModelInfo = {
     height: 1.2, real: true,
     bones: { hips: 'Hips', right: 'RightHand', left: 'LeftHand' },
     poses: { idle: { clip: 'idle' }, talk: { clip: 'talk' }, walk: { clip: 'walk' } },
   }
   export const people = (engine: Engine): FigureAsset[] => [
     modelFrom(engine, { id: 'figure.ferryman', name: 'Ferryman', file: 'ferryman.glb', face: true, info: FERRYMAN }),
   ]
   ```

3. `real: true` changes three things. Nothing helps the figure to stand out: no bright edge, no light of its own. Light goes a little way into skin, so shadows on a face get a soft, warm edge. And everything the file says about roughness and metal counts as it is.

4. Say where skin is: in the alpha of the color picture. 1 is skin, 0.5 and less is anything else. A picture without alpha is skin everywhere, which looks wrong on cloth.

5. The lips move by themselves if the head has the targets for it: [let-lips-move.md](let-lips-move.md).

6. `face: true` gives them a portrait of their face, which speaks when they do. The bone has to be called `Head`, and the mesh with the crown of the head `head`, or `body` if all is one. Without it the portrait shows the whole figure, which is right for beasts.

7. Light makes half of it. Give the place a sky from a picture: `around` in [design-a-place.md](design-a-place.md). Without one the skin mirrors a few plain panels.

8. Things of the place, such as a hut or a boat, come out of files as well. Read them with `readGlb`, never with a loader of your own:

   ```ts
   import { readGlb } from '@fukuro/game/figures'

   const { scene } = await readGlb(await engine.file('hut.glb'))
   ```

   It works in a page that may not fetch. It reads one file after the other, and again if the browser has dropped a picture on the way: with many large pictures at once some do, and the thing stands there white.

## Check

```sh
npx vitest run packages/render/test/real.test.ts
pnpm game check          # in the game: does its code load, do all looks exist
pnpm dev                 # look at the face from near by, from the side of the sun and against it
```

## Pitfalls

- A person of 1.8 m is 1.2 units high.
- 60,000 triangles for a body and as many for a head are fine for four people. For a crowd they are not: each costs the same again in the shadows.
- A picture of 4096 by 4096 takes 85 MB in the graphics memory with its smaller versions, however small the file is. One for the head and one for the body, each with bumps, are 340 MB for one person. Take 2048 for whoever is never seen close up.
- Until the file is there nobody is seen. Is there no such file, a figure built by code stands in.
