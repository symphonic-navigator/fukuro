# Add furniture, a lamp or a tree, and make it easy to find

Use this for a thing that scenes put down: a shelf, a brazier, an oak. For floors, stairs and doors see [draw-a-floor-or-stairs.md](draw-a-floor-or-stairs.md). For a thing with a shader or model of one game only, see [add-game-code.md](add-game-code.md).

## Files

| File | What you do there |
|---|---|
| `assets/base/src/props.ts` | Add an entry to the list: groups `prop`, `light`, `tree` |

## Steps

1. Add the entry. One unit is one square of 5 feet, the thing stands on 0, `height` is how tall it is. `footprint` says what it blocks.

   <!-- from: assets/base/src/props.ts -->
   ```ts
  { id: 'prop.chair', name: 'Chair', group: 'prop', tags: ['furniture', 'wood'], height: 0.95, footprint: free, seats: [{ at: [0, 0.02], height: 2.3, facing: 0 }], build: () => chair('simple') },
   ```

2. Give it `tags`: what it is for, what it is made of, where it belongs. Use the words that are there already: `furniture`, `storage`, `ruin`, `nature`, `fire`, `ritual`, `war`, `magic`, `noble`, `wood`, `stone`. A new word is worth it once several things have it.

3. Can somebody sit on it? Give it `seats`, one for each place: `at` from the middle of the thing in squares, `height` in feet, `facing` in degrees with 0 toward +z. A bench has three. Then the Studio lets people snap onto it: [let-somebody-sit.md](let-somebody-sit.md).

4. That is all. The Studio takes the picture itself, puts the thing into the palette, finds it by name, tag and group, and makes a filter from every tag that several things share. Assets of a game (`code/`) work the same way.

## Check

```sh
npx vitest run assets/base/test/assets.test.ts   # every asset is built, measured and has tags
```

Then open the Studio, press Ctrl + K, type a word that somebody would use for it, and put it down.

## Pitfalls

- Merge parts with the same material (`mergeByMaterial`): no more than 5 meshes for one thing.
- The name is what people search for first. "Chair, carved" is found by "chair"; "Seat of the Fallen" is not.
- Never change an `id`: scenes name it.
