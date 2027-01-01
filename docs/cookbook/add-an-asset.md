# Add furniture, a lamp or a tree, and make it easy to find

Use this for a thing that scenes put down: a shelf, a brazier, an oak. For floors, stairs and doors see [draw-a-floor-or-stairs.md](draw-a-floor-or-stairs.md). For a thing with a shader or model of one game only, see [add-game-code.md](add-game-code.md).

## Files

| File | What you do there |
|---|---|
| `assets/base/src/props.ts` | Add an entry to the list: groups `prop`, `light`, `tree` |
| `code/index.ts` and `code/files/` of a game | For a thing from a model file: its line, and the file |

## Steps

1. Add the entry. One unit is one square of 5 feet, the thing stands on 0, `height` is how tall it is. `footprint` says what it blocks.

   <!-- from: assets/base/src/props.ts -->
   ```ts
  { id: 'prop.chair', name: 'Chair', group: 'prop', tags: ['furniture', 'wood'], height: 0.95, footprint: free, seats: [{ at: [0, 0.02], height: 2.3, facing: 0 }], build: () => chair('simple') },
   ```

2. Give it `tags`: what it is for, what it is made of, where it belongs. Use the words that are there already: `furniture`, `storage`, `ruin`, `nature`, `fire`, `ritual`, `war`, `magic`, `noble`, `wood`, `stone`. A new word is worth it once several things have it. A landscape is a word, too: `castle`, `village`, `forest`. One thing may belong to several. Two words sort it into a group of its own in the list: `building` into **Buildings**, `plant` into **Plants**.

3. Can somebody sit on it? Give it `seats`, one for each place: `at` from the middle of the thing in squares, `height` in feet, `facing` in degrees with 0 toward +z. A bench has three. Then the Studio lets people snap onto it: [let-somebody-sit.md](let-somebody-sit.md).

4. That is all. The Studio takes the picture itself, puts the thing into the palette, finds it by name, tag and group, and makes a filter from every tag that several things share. Assets of a game (`code/`) work the same way.

**From a model file.**

For a `.glb`, from a 3D program or made by a service. Model files belong to a game, in `code/files`, not into the engine.

1. Put the file into `code/files`, and measure it. `--high` is how high it shall be, in squares. Leave it out for a house that is as large in its file as in the scene.

   ```sh
   pnpm prop code/files/old-urn.glb --high 1.3 --tags castle,stone
   ```

2. It prints a line. Put it into a list, and the list into `assets` of `code/index.ts`:

   ```ts
   import { defineCode } from '@fukuro/game'
   import { propFrom } from '@fukuro/game/things'

   export default defineCode((engine) => ({
     assets: [
       { id: 'prop.old-urn', name: 'Old urn', file: 'old-urn.glb', tags: ['castle', 'stone'], wide: 0.51, deep: 0.52, high: 1.3 },
     ].map((it) => propFrom(engine, it)),
   }))
   ```

3. Say more where it matters:

   | Field | What it does |
   |---|---|
   | `blocks: 'sight'` | Nobody sees past it. For houses and high walls. Without it: only the way |
   | `round: true` | It is in the way as a circle |
   | `edge: 0.2` | So much at its edge is not in the way: eaves, twigs |
   | `asIs: true` | The size and the height above the ground are those of the file. A foundation may reach below 0 |
   | `windows: '#ffb35c'` | Half clear places in its picture glow in this color |
   | `glows: 2` | How bright its picture of glowing places is |
   | `opens: [{ part: 'lid', degrees: -105 }]` | This node of the file turns when the thing is opened. Around `x`, or the `axis` you say: `y` for a door. The origin of the node lies in the hinge |
   | `seats`, `lamp` | As for any other thing |
   | `standIn: () => ...` | What is built without the file. Otherwise a plain block of the same size |

4. That is all. The file is fetched when a scene or a picture needs it, the loading screen waits for it, a hundred of them share one shape, and everybody can give it a color. Rules and tests only know `wide` and `deep`, so they are the same with the file and without it. The list in the Studio says **no file** then.

A chest of your own in every scene: give it the `id` of ours, `prop.chest`, and the same size (0.78 wide, 0.48 deep, the lid begins at 0.32). It stays open once somebody has opened it, so it needs an inside. Then let the mimic wear it too: `disguise-somebody-as-a-chest.md`.

For a thing with a material of your own, such as leaves on cards: wrap the material in `dissolving` and multiply its color by `tinted`, both from `@fukuro/game/things`, and set `tints: true`. Mark shapes and materials that several share with `userData.shared = true`, or the first one that goes takes them along.

## Check

```sh
npx vitest run assets/base/test   # every asset is built, measured and has tags
```

Then open the Studio, press Ctrl + K, type a word that somebody would use for it, and put it down.

## Pitfalls

- Merge parts with the same material (`mergeByMaterial`): no more than 5 meshes for one thing.
- The name is what people search for first. "Chair, carved" is found by "chair"; "Seat of the Fallen" is not.
- Never change an `id`: scenes name it.
- A model should have no more than about 15,000 triangles, a house 40,000. Scenes have many of them.
- A house from a file is closed. For rooms with a roof that opens, build a landscape: [design-a-place.md](design-a-place.md).
