# Bring people of your own, and people that look real

Use this when a game brings its own model files for people, without touching the engine, or when somebody shall look like a photograph and not like a painted miniature.

## Files

| File | What you do there |
|---|---|
| `code/files/<name>.glb` | One person: a skeleton with clips, one or more skinned meshes. Not in the repository if a service made it |
| `code/people.ts` | A `ModelInfo` for each and `modelAsset` |
| `code/index.ts` | Hands them over as `assets` |
| `content/heroes/<name>.yaml` | `looks: { figure: figure.<name> }` |

## Steps

1. Make the file. The clips and the bones are those of [add-a-creature-model.md](add-a-creature-model.md). A head may be a mesh of its own on the same skeleton: then it can have a picture of its own, and all its pixels go into the face.

2. Say what is in it:

   ```ts
   import type { Asset, Engine } from '@fukuro/game'
   import { modelAsset, speakWith, type ModelInfo } from '@fukuro/game/models'

   const FERRYMAN: ModelInfo = {
     height: 1.2, real: true,
     bones: { hips: 'Hips', right: 'RightHand', left: 'LeftHand' },
     poses: { idle: { clip: 'idle' }, talk: { clip: 'talk' }, walk: { clip: 'walk' } },
   }
   export const people = (engine: Engine): Asset[] => [
     modelAsset({
       id: 'figure.ferryman', name: 'Ferryman', face: true, info: FERRYMAN, file: () => engine.file('ferryman.glb'),
       more: ({ object }) => { const speak = speakWith(object); return speak ? { speak } : {} },
     }),
   ]
   ```

3. `real: true` changes three things. Nothing helps the figure to stand out: no bright edge, no light of its own. Light goes a little way into skin, so shadows on a face get a soft, warm edge. And everything the file says about roughness and metal counts as it is.

4. Say where skin is: in the alpha of the color picture. 1 is skin, 0.5 and less is anything else. A picture without alpha is skin everywhere, which looks wrong on cloth.

5. `more` adds what the file can do besides. `speakWith` moves the lips if the head has the targets for it: [let-lips-move.md](let-lips-move.md).

6. `face: true` gives them a portrait of their face, which speaks when they do. The bone has to be called `Head`, and the mesh with the crown of the head `head`, or `body` if all is one. Without it the portrait shows the whole figure, which is right for beasts.

7. Light makes half of it. Give the place a sky from a picture: `around` in [design-a-place.md](design-a-place.md). Without one the skin mirrors a few plain panels.

## Check

```sh
npx vitest run packages/render/test/real.test.ts
pnpm game check          # in the game: does its code load, do all looks exist
pnpm dev                 # look at the face from near by, from the side of the sun and against it
```

## Pitfalls

- Call `speakWith` with the `object` of the figure, as above. With the model of the file all people of that look would speak at once.
- A person of 1.8 m is 1.2 units high.
- 60,000 triangles for a body and as many for a head are fine for four people. For a crowd they are not: each costs the same again in the shadows.
- A picture of 4096 by 4096 takes 85 MB in the graphics memory with its smaller versions, however small the file is. One for the head and one for the body, each with bumps, are 340 MB for one person. Take 2048 for whoever is never seen close up.
- Until the file is there nobody is to be seen. The rules do not wait for it.
