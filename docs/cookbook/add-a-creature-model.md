# Add a model for a person or a creature

Use this when somebody shall be a real 3D model with movements, and not a figure built by code.

## Files

| File | What you do there |
|---|---|
| `assets/heroes/files/<name>.glb` | One skinned mesh with its clips. Not in the repository |
| `assets/heroes/src/figures.ts` | A `ModelInfo` (which clip is which pose) and a line in `HERO_ASSETS` |
| `apps/studio/src/game/looks.ts` | Who gets the figure: `PEOPLE` by name, `MONSTERS` by creature |
| `assets/heroes/tools/merge-clips.ts` | Puts one file per clip together |
| `assets/heroes/tools/rig-beast.ts`, `rat.json` | A skeleton and clips for beasts on four legs, for which services have none |

## Steps

1. Make the model. It stands on the ground, looks toward +z, and closes its fists if it holds weapons. About 25,000 triangles are enough.
2. **On two legs:** let a service rig it, one file per clip, always from the same model. Then:

   ```sh
   cd assets/heroes
   node tools/merge-clips.ts files/hedda.glb 1024 idle=idle.glb walk=walk.glb swing=swing.glb hurt=hurt.glb talk=talk.glb
   ```

   **On four legs:** write down where the bones are, as in `tools/rat.json`, in the units of the model. The clips `idle`, `walk`, `bite`, `hurt` and `dodge` are made for you:

   ```sh
   node tools/rig-beast.ts raw.glb tools/rat.json files/rat.glb 512
   ```

3. Say in `figures.ts` what is in the file. `hit` is the second at which the blow lands, `seconds` how long a pose takes in the game (for `walk`: one square).

   <!-- from: assets/heroes/src/figures.ts -->
   ```ts
   export const RAT: ModelInfo = {
     height: 0.45, falls: 'side',
     bones: { hips: 'Hips', right: 'RightHand', left: 'LeftHand' },
   ```

4. Add it to `HERO_ASSETS`. The figure that stands in until the model is there can be another one than the humanoid:

   <!-- from: assets/heroes/src/figures.ts -->
   ```ts
     hero('figure.rat', 'Giant rat', 'rat.glb', RAT, 'figure.beast', (look) => Number(look['size'] ?? 0.42) / 0.42),
   ```

5. Name it in `looks.ts`.

## Check

```sh
npx vitest run assets/heroes packages/render
pnpm dev       # /gallery.html?gl&poses=figure.<name> shows all poses
```

## Pitfalls

- `height` is the height in squares: 1.12 is a person. For beasts it is the height of the back, not the length.
- A pose without a clip shows the one for `idle`. `talk` is worth a clip for everybody who says a lot.
- Beasts need `falls: 'side'`, or they fall onto their tail.
- A model that looks toward +x has to be turned before it is rigged.
- Clips from different models don't fit together, even if they look the same.
