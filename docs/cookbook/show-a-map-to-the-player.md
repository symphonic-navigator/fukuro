# Show a map to the player

Use this to build a map window or a minimap. The engine remembers what the party has seen and hands out only that.

## Files

| File | What you do there |
|---|---|
| your panel or window | `playerMap`, `wayOnMap` from `@fukuro/crpg` |
| `scenes/<scene>.yaml` | `ground-name`, and `name` on floors, places and objects |

## Steps

1. Name the floors, so that the map can say where one is:

   <!-- from: scenes/broken-fort.yaml -->
   ```yaml
   ground-name: The yard
   ```

2. Ask for the map. `floors` has the squares that are known, with walls beside them, and `spots`: heroes, things, camps, places, secrets that were found, piles of loot. `here` is the floor of whoever leads.

   <!-- from: packages/crpg/test/explore.test.ts -->
   ```ts
   const map = playerMap(t.world, t.deps)
   ```

3. Let the player click on it. `wayOnMap` is null if there is no way, or if nobody knows of it. Then walk with the order `go`.

   <!-- from: packages/crpg/test/explore.test.ts -->
   ```ts
   expect(wayOnMap(t.world, t.deps, there)).toBeNull()
   ```

4. Nothing has to be saved. What is explored lies in the state of the running game, `world.explored`, one digit for every four squares.

## Check

```sh
npx vitest run packages/crpg/test/explore.test.ts
```

## Pitfalls

- Never draw the map from the scene itself: it would show secret doors, hidden traps and rooms nobody has entered.
- `Atlas` is for authors. It knows everything.
- The party explores while it walks. What happens in a fight is added when it takes its next step.
