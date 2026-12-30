# Add a formation

Use this when the party should be able to walk in a shape the engine does not have yet: a circle around somebody weak, two rows, a long file. Every game made with the engine gets it. What a single player wants, they make in the game: **Party, Formation, Move**.

## Files

| File | What you do there |
|---|---|
| `packages/crpg/src/formations.ts` | An entry in `FORMATIONS`. That is all: the wheel, the page and the walking follow |
| `packages/crpg/test/formations.test.ts` | What has to hold for shapes |

## Steps

1. Add the shape. Each place is `[back, side]` in squares, seen from whoever goes first: so far behind them, and so far to the right. A minus is to the left, or ahead.

   <!-- from: packages/crpg/src/formations.ts -->
   ```ts
     column: { name: 'Column', slots: [[1.1, 0], [2.2, 0], [3.3, 0], [4.4, 0], [5.5, 0], [6.6, 0], [7.7, 0]] },
   ```

   The first place goes to the second hero of the party, and so on. Give seven. A larger party goes on behind with the same places.

2. Leave a square between any two. Figures that stand closer push each other around.

3. Say which one the party begins with only if it has to be another one: `newRun` in `packages/crpg/src/run.ts`.

4. Know what the player makes beside it:

   - They lie in the state of the walk, `march.shapes`, and are saved with the game. At most `OWN_SHAPES`, three.
   - Everybody has a place of their own there, by the ID of the hero. Who joins later stands where the shape it was made from would put them, or behind.
   - Whoever leads stands in front. If somebody else leads, the two change places.
   - A script or a page of a game gives the orders `stand`, `copy-shape`, `drop-shape` and `form`, as the page of the engine does.

## Check

```sh
npx vitest run packages/crpg/test/formations.test.ts
pnpm --filter @fukuro/studio build && pnpm hands formation
```

Then look: `pnpm dev`, press Play, open **Party, Formation**, choose it, walk around a corner and through a door.

## Pitfalls

- The ID of a shape is in saved games. Never give it to another one. A shape that is gone becomes the wedge.
- An ID must not begin with `own:`. Those are the player's.
- The wheel has seven places for shapes: four of the engine and three of the player fill them. With one more, the last one of the player is only on the page.
