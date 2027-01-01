# Add a model for a person or a creature

Use this when somebody shall be a real 3D model with movements, and not a figure built by code.

## Files

| File | What you do there |
|---|---|
| `assets/heroes/files/<name>.glb` | One skinned mesh with its clips. Not in the repository |
| `assets/heroes/src/figures.ts` | A `ModelInfo` (which clip is which pose) and a line in `HERO_ASSETS` |
| `content/creatures/<name>.yaml`, `content/heroes/<name>.yaml` | Who gets the figure |
| `assets/heroes/tools/merge-clips.ts` | Puts one file per clip together |
| `assets/heroes/tools/mask.ts`, `person.json` | Says which parts of the picture are hair, skin and cloth, so that they can get other colors |
| `assets/heroes/tools/hang-bones.ts` | Hangs loose bones onto each other, for models from Blender's Rigify |
| `assets/heroes/tools/open-mouth.ts` | Gives a closed head a mouth that can speak: [let-lips-move.md](let-lips-move.md) |
| `assets/heroes/tools/rig-beast.ts`, `rat.json`, `hound.json` | A skeleton and clips for beasts on four legs, for which services have none |
| `assets/heroes/tools/rig-crawler.ts`, `spider.json` | The same for crawlers with many legs, such as spiders, made of a body and one leg |

## Steps

1. Make the model. It stands on the ground, looks toward +z, and closes its fists if it holds weapons. About 25,000 triangles are enough.
2. **On two legs:** let a service rig it, one file per clip. Then:

   ```sh
   cd assets/heroes
   node tools/merge-clips.ts files/hedda.glb 1024 idle=idle.glb walk=walk.glb swing=swing.glb hurt=hurt.glb talk=talk.glb
   ```

   Clips can come from another person with the same bones, too: the tool notices it and transfers them. The first file has to be the model itself.

   **Other colors:** for people who shall differ in hair, skin and clothes, run this on the first file before you merge. The rules say by bone, place and color what is what; a picture shows you the result. Then name the colors that are in the picture as `own` in the `ModelInfo`.

   ```sh
   node tools/mask.ts idle.glb tools/person.json idle-mask.glb mask.png
   ```

   **From Blender, rigged with Rigify:** its bones (`DEF-…`) often hang on nothing. The game plays turns only, so arms and legs would stay behind. Hang them first: file, result, size of the picture, the hips, then who hangs on whom; `*` is everybody else without a parent.

   ```sh
   node tools/hang-bones.ts raw.glb files/imp.glb 1024 DEF-spine '*=DEF-spine' DEF-shoulder.L=DEF-spine.003 DEF-upper_arm.L=DEF-shoulder.L
   ```

   **On four legs:** write down where the bones are, as in `tools/rat.json`, in the units of the model. `rat.json` is for short bent legs, `hound.json` for long ones. The clips `idle`, `walk`, `run`, `bite`, `lick`, `sit`, `hurt` and `dodge` are made for you:

   ```sh
   node tools/rig-beast.ts raw.glb tools/rat.json files/rat.glb 512
   ```

   **Without legs:** a snake needs bones but no clips: [bring-a-body-without-legs.md](bring-a-body-without-legs.md).

   What only some beasts have stands under `more` in the same file. `rest` turns bones in every clip, for a model whose head looks aside. `wag` is how far a tail wags, in degrees; without it the tail only hangs. `tongue` makes a tongue that lies in the mouth until a clip needs it: `at` is inside the mouth, `looks` is where the mouth points.

   ```json
   "more": { "rest": { "Head": [0, 10, 0] }, "wag": 38 }
   ```

   **On many legs:** make two models, a body without legs and one leg that is stretched out. No service draws eight legs that don't grow into each other. The body looks toward +z, in squares, as high above the ground as it stands. The leg begins at the origin, ends at x = 1, and its upper side looks toward +y. Write down as in `tools/spider.json` where the bones are, where each leg of the left side begins, how long it is and where its foot stands. The head of the tool says what each field is.

   ```sh
   node tools/rig-crawler.ts body.glb leg.glb tools/spider.json files/spider.glb 1024
   ```

   You get `idle`, `walk`, `bite` (rears up first; it lands at 0.5), `hurt`, `dodge`, `fall` (onto its back, the legs draw in) and `hang` (on a thread, head down). The movements are made for a body that is about two squares wide with its legs. The tool prints the `height` the figure needs. In the `ModelInfo` it needs `sways: true`, so that the feet stay on the ground while the body moves over them, and for `walk` a `rate` of 0.8 / (`stride` * `seconds.walk`), so that they don't slide.

3. Say in `figures.ts` what is in the file. `hit` is the second at which the blow lands, `seconds` how long a pose takes in the game (for `walk` and `run`: one square). Whoever can be one of the party gets a `run` too: at 2.9 squares a second and more they run, which is usual outside of fights. Without it they walk with very quick legs. In a fight the player says how fast everybody moves. Heroes go at exactly that. An enemy whose `walk` takes less than 0.32 seconds for a square, which is what people take, is quicker than the others by as much; one that takes longer keeps up with them. A pose `sit` is for whoever sits on the ground, such as somebody who sulks ([give somebody a companion](give-somebody-a-companion.md), step 13). Without it the figure is only drawn lower. With a pose `fall` and its time under `seconds` it dies by itself and stays as it is at the end of the clip; all others are laid down as `falls` says.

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

5. Name it in the creature, `look: { asset: figure.rat }`, or in the looks of a person, `looks: { figure: figure.brana }`: [say-what-things-look-like.md](say-what-things-look-like.md).

6. One model for several characters: clips that no pose plays by itself stand under `more` in the `ModelInfo`. A creature says which of them it wants in the place of a pose. So one hound bites, and a gentle one licks.

   <!-- from: assets/heroes/src/figures.ts -->
   ```ts
     more: { lick: { clip: 'lick', hit: 0.4 } },
   ```

   ```yaml
   look: { asset: figure.hound, clips: { bite: lick } }
   ```

   Only one of its attacks? Then the attack says it: `look: { clip: lick }` beside its name and damage. So a hound can bite some and lick others: `against` in [add-a-monster.md](add-a-monster.md).

   A name the model does not know changes nothing. What the attack does is a matter of the rules, not of the picture.

7. Nobody has to draw a portrait for it. A figure of its own is photographed: its head in the party bar, in the turn order and on its pages, and all of it where there is room. For that the bone of the head has to be called `Head` or `head`; jaw and ears may hang on it. Without one, all of it is shown everywhere. If you change how it stands in the picture (`packages/render/src/closeup.ts`), raise `WHOLES` in `photo.ts`, because browsers keep photos.

## Check

```sh
npx vitest run assets/heroes packages/render
pnpm dev       # /gallery.html?gl&poses=figure.<name> shows all poses; &names=bite,fall only those
```

## Pitfalls

- Without `legs` and `arms` in `bones` a figure can not sit: [let-somebody-sit.md](let-somebody-sit.md).
- `height` is the height in squares: 1.12 is a person. For beasts it is the height of the back, not the length.
- A pose without a clip shows the one for `idle`. `talk` is worth a clip for everybody who says a lot.
- After a change to the bones look at all clips from the side. Feet that slip under the ground show there first.
- Beasts need `falls: 'side'`, or they fall onto their tail.
- The origin may lie in the middle of the body, as services like to do it: the game puts such a model on the ground.
- A model that looks toward +x has to be turned before it is rigged.
- Clips from a body with other bones don't fit. Clips from another person with the same bones do, but look at the feet and at two-handed blows.
