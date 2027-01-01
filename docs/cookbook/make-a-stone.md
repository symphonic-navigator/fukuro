# Make stones

Use this when stones shall lie around: a boulder in a wood, slabs in a cave, pebbles on a beach, what has come down from a wall. They are worked out from a few numbers, so there is no model file, and no two have to be the same.

Ours are in the list of the Studio already: type `stone`, and strew them ([dress-a-scene-by-hand.md](dress-a-scene-by-hand.md)).

## Files

| File | What you do there |
|---|---|
| `code/index.ts` of the game | Lists stones of its own in `assets`: [add-game-code.md](add-game-code.md) |
| `assets/base/src/stones.ts` | The ones that every game gets |
| `packages/render/src/land/stone.ts` | `STONE_KINDS`, and how a stone comes about |

## Steps

1. Choose what it is made of, and what has happened to it. Only `seed` and `size` have to be said.

   | Number | What it does |
   |---|---|
   | `kind` | `granite`, `limestone`, `sandstone`, `slate` (flat plates), `basalt` (columns with six sides), `hewn` (squared by somebody, for ruins) |
   | `seed` | Another number, another stone |
   | `size` | From its middle to its outermost point, in squares. It never reaches farther |
   | `tall` | How high it stands out of the ground, as a share of `size`. 0.4 is flat, 4 is a column |
   | `wear` | 0 broken off yesterday, 1 rolled by the sea |
   | `moss` | 0 to 1, from the top down |
   | `wet` | 0.3: its foot stands in the wet. 1: wet all over. Darker, and it shines |
   | `tones` | Two colors instead of those of its kind, in linear light |
   | `detail` | How finely it is cut. Leave it out: it follows the size |
   | `whole` | With its underside, for stones that lie tilted or on a heap |

2. **For the list in the Studio**, make a thing of one stone or a few. `at` is where each lies, `up` how high. What one would stumble over blocks the way by itself; `blocks` says otherwise.

   ```ts
   import { defineCode } from '@fukuro/game'
   import { stoneProp } from '@fukuro/game/things'

   const OMEN = stoneProp({ id: 'prop.omen', name: 'Three Black Stones', tags: ['ritual'], stones: [
     { kind: 'basalt', seed: 1, size: 0.4, tall: 3, moss: 0.3 },
     { kind: 'basalt', seed: 2, size: 0.35, tall: 2, at: [0.7, 0.1] },
     { kind: 'basalt', seed: 3, size: 0.3, tall: 1.4, at: [-0.6, 0.3] },
   ] })
   export default defineCode(() => ({ assets: [OMEN] }))
   ```

3. **For a landscape of your own** ([design-a-place.md](design-a-place.md)), which has its own light: `stone(look)` from `@fukuro/game/land` gives plain lists of numbers. Put them into the large mesh of the place. `stoneGeometry(look)` gives a mesh.

   | List | What it is |
   |---|---|
   | `position`, `normal`, `index` | The shape. The ground is at a height of 0, and it goes a little way into it |
   | `uv` | In squares, for a texture of your own |
   | `color` | With the dark of the cracks and the pale of the edges in it. Multiply it with your light |
   | `shine` | 0 dull, 1 wet |
   | `moss` | 0 to 1, if your place has a texture for moss |

4. Another kind of stone? Give numbers in place of the name: `kind: { ...STONE_KINDS.granite, tones: [[0.3, 0.05, 0.05], [0.5, 0.1, 0.08]] }`. If every game should have it, add it to `STONE_KINDS`; the tests go through all of them.

## Check

```sh
npx vitest run packages/render/test/stone.test.ts assets/base/test/assets.test.ts
```

Then look at it in the Studio from up close and from afar, by day and by night.

## Pitfalls

- Hundreds of pebbles: make eight or nine with `size: 1, detail: 2` and lay them down again and again, turned and scaled. One costs 40 triangles. Large ones cost up to 3,000.
- Fresh edges on small stones look like chance. Pebbles want `wear` of 0.7 and more.
- One heap in one mesh. A mesh for each stone costs a draw call for each.
- A slope steeper than its foot shows a gap: it goes 0.3 squares into the ground at most.
- What is in the way in a landscape is said by its `blocks`, not by the stone. Use the same `size` for both.
