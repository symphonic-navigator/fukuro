# Draw a floor, stairs, or a thing that moves

Use this for the looks of bridges, storeys, stairs, ladders, hatches and levers. How they work comes from the scene, never from the asset.

## Files

| File | What you do there |
|---|---|
| `assets/base/src/storeys.ts` | Add an entry to `DECKS`, `STAIRS` or `THINGS` |

## Steps

1. A floor or bridge has the group `deck`. Its top lies at 0. One unit is one square; `below` is how far down the ground is, for posts.

   <!-- from: assets/base/src/storeys.ts -->
   ```ts
  { id: 'deck.stone', name: 'Stone Floor', group: 'deck', surface: 'stone', build: ([w, d], thickness) => group(box(w, thickness, d, 0, -thickness / 2, 0, soft(flagstones()))) },
   ```

2. Stairs and ladders have the group `stairs`. They go up along x, from the ground at `-length / 2` to `rise` at `length / 2`.

3. Doors that open have the group `door`, hatches and levers the group `thing`. Wrap the part that moves in `swinging(part, axis, degrees)`. The stage turns it when the object changes its state. Furniture can do that too: the lid of `prop.chest` in `props.ts` goes up when the chest is opened, and stays up. So make what opens hollow, with walls, a bottom and an inside of its own: `chest()` there shows it with `frame` and `inward`. A flat plate on top looks like a second lid. `mergeByMaterial` keeps every swinging part apart.

   <!-- from: assets/base/src/storeys.ts -->
   ```ts
      const hinge = swinging(mergeByMaterial(lid), 'x', -112)
   ```

4. Use `soft(...)` for materials of floors and stairs. Then they fade when they hide the heroes.

5. `surface` says what steps on it sound like: [make-steps-and-blows-heard.md](make-steps-and-blows-heard.md).
6. Name the asset in a scene: `floors: [{ asset: deck.stone, … }]`.

## Check

```sh
npx vitest run assets/base/test/assets.test.ts   # every asset is built and measured
```

Then open `scenes/old-watchtower.yaml` in the Studio and use your asset there.

## Pitfalls

- Turn around the hinge, not around the middle: put the part into a group, and move the group.
- Merge parts with the same material (`mergeByMaterial`), or a scene with many of them gets slow.
