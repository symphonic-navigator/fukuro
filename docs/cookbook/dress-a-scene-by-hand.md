# Dress a scene by hand

Use this to fill a scene with houses, furniture, trees and plants in the Studio. To add a new thing to the list, see [add-an-asset.md](add-an-asset.md). To write a room as text, see [build-a-room-with-enemies.md](build-a-room-with-enemies.md).

## Files

| File | What you do there |
|---|---|
| `scenes/<name>.yaml` | The Studio writes what you put down into `props` |
| `code/index.ts` | Only for things that are not in the list yet: [add-an-asset.md](add-an-asset.md) |

## Steps

1. Find it. Type a word, or press **#** and pick tags: `castle`, then `furniture`. Every tag narrows the list, and only those are left that lead somewhere.

2. Put it down. Drag it from the list into the scene or onto the **Map**: it stands there and is selected. Or click it: then it stays in your hand, and every click puts down another one. Escape puts it away.

3. Turn it while you hold it, with R (Shift + R: farther), or on the right, where size and color are too. What you see under the pointer is exactly what will stand there. The color is laid over the thing's own: two houses of one kind look like two houses. Things from model files take one, and those of a game that say so.

4. **Anywhere** lets go of the squares, for things that lean on a wall. **Mixed** turns every one another way, and makes it a little larger or smaller.

5. Take several kinds into the hand with Shift + click in the list. Chance picks one of them each time.

6. **Strew** puts down many: drag through the scene. **Apart** is the least distance between two, **Width** how far around the pointer. Painting over the same place again only fills what is still free. One drag is one step back with Ctrl + Z.

   | For | Kinds | Apart | Width |
   |---|---|---|---|
   | A wood | 3 to 5 trees | 2.5 | 4 |
   | A meadow | grass, and a few plants | 0.75 | 3 |
   | A mess | crates, barrels, rubble | 1.25 | 1 |
   | A row of urns | one, without **Mixed** | 3 | 0 |

**In the file:**

Every thing is an entry of its own, also a strewn one. Chance only belongs to building: a scene looks the same each time.

```yaml
props:
  - { asset: prop.table, at: [12.5, 8.5], turn: 30, scale: 1 }
  - { asset: prop.old-urn, at: [14.2, 8.1], turn: 0, scale: 1.1, tint: "#c8d8e8" }
```

`at` is its middle in squares, `turn` in degrees, `height` in feet if it does not stand on the ground. `tint` is multiplied with its own colors, so it can only make them darker: white changes nothing.

## Check

```sh
npx vitest run apps/studio/test/hand.test.ts
pnpm check
```

Press Play and walk past it. What is in the way gives cover and blocks the squares; **Settings** in the Studio shows the blocked ones.

## Pitfalls

- Trees stand in the way, grass and plants do not.
- A landscape such as a cave or a village has its own light. Things from the list are lit by the lamps and the sky of the scene, so they can look a little different there.
- Hundreds of trees cost time in every picture. Look at the frames per second in the Studio.
