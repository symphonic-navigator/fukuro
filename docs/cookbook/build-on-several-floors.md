# Build on several floors

Use this for bridges, upper storeys, stairs, ladders, and everything else that lets people stand above or below each other. Open ground that rises: [raise-hills-and-cliffs.md](raise-hills-and-cliffs.md).

## Files

| File | What you do there |
|---|---|
| `scenes/<scene>.yaml` | Add `floors`, `stairs` and `links`; give walls, props and creatures a `height` |

## Steps

1. Put a floor above the ground. `at` is its middle in squares, `height` is in **feet**. One storey is 10 feet.

   ```yaml
   floors:
     - { asset: deck.planks, at: [12, 8], size: [8, 2], height: 10 }   # a bridge: walk on it, and below it
   ```

2. Lead up to it. Stairs go from the lower end to the upper end, and end where the floor begins. If they come up through a floor, the hole is cut for you.

   ```yaml
   stairs:
     - { asset: stairs.wood, from: [3.5, 8], to: [8, 8], width: 2, bottom: 0, top: 10 }
   ```

   A spiral staircase is several flights with a small floor at each corner. Leave out the upper floor where somebody on the stairs needs room for the head: 6 feet. `scenes/old-watchtower.yaml` has one.

   Give a floor a `name`, and the ground a `ground-name`. Players read them on their map.

3. Where nobody can walk, add a link. Places are `[x, y, height]`.

   ```yaml
   links:
     - { kind: ladder, from: [19, 8.25, 0], to: [20.6, 8.25, 10] }     # also: rope, climb, jump, teleport; oneWay: true
   ```

4. Put things and people upstairs with a height of their own.

   ```yaml
   walls:
     - { asset: wall.stone, from: [16.5, 4.5], to: [23.5, 4.5], height: 10 }
   creatures:
     - { key: guard, monster: creature.goblin, at: [12, 8], height: 10 }
   ```

5. That is all. Layers, ways, the squares of a fight, lines of sight and falling are found by the engine. Never write layer numbers into a scene.

6. In code: `groundOf(scene, footprintOf)` gives the ground, `ground.locate(x, y, height)` a place on it, and `act(world, order, deps)` walks:

   <!-- from: packages/crpg/test/run.test.ts -->
   ```ts
    t.order({ do: 'go', who: id, to: t.to(19.5, 6) })
    t.order({ do: 'pass', beats: 45 })
   ```

## Check

Send somebody there in a test and see that they arrive:

<!-- from: apps/studio/test/watchtower.test.ts -->
```ts
test('below the bridge, and over it', () => {
  const t = play()
  expect(t.go(12, 12)).toBe(0)
  expect(t.go(12, 8, 10)).toBe(10)
})
```

```sh
npx vitest run apps/studio/test/watchtower.test.ts apps/studio/test/editor.test.ts   # all green
```

In the Studio, press **Play** and click on the upper floor.

## Pitfalls

- "There is no way": the stairs end a little before the floor, or the headroom is less than 6 feet. Let them touch.
- Heights are feet, places are squares. A floor at `height: 2` is one step high, not one storey.
- Steeper than about 50 degrees is a wall. Give stairs at least one square for every 5 feet, or use a ladder.
- The Studio puts them down as well: **Floors and ways up** in the palette, best on the **Map** (M). `pnpm map <scene> --floor 1` shows an upper floor as text.
