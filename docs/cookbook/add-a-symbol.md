# Add a symbol

Use this when a spell, ability, weapon or condition should have its own picture in the skill bar, the book and on portraits.

To show a symbol of the engine differently in one game, put a picture into its folder `interface/symbols`: [bring-your-own-look.md](bring-your-own-look.md).

## Files

| File | What to do there |
|---|---|
| `packages/ui/src/glyphs.ts` | Draw the symbol, if none of the existing ones fits |
| `apps/studio/src/game/symbols.ts` | Say what it stands for |

## Steps

1. Look for a fitting name in `GLYPHS` first. If there is one, go to step 3.
2. Add a line to `GLYPHS`. A symbol is a list of SVG paths on a field of 32 by 32. The first letter says how the path is drawn: `f` filled, `o` a line, `h` a hole in what lies below. The color comes from outside. This is a complete symbol:

   <!-- from: packages/ui/src/glyphs.ts -->
   ```ts
   done: ['o M5 17l8 8L27 7'],
   ```
3. For a spell or ability, add one line to `ACTIONS` in `symbols.ts`, with the id from the YAML file:

   <!-- from: apps/studio/src/game/symbols.ts -->
   ```ts
   'action.web': 'web',
   ```

   For a condition or an effect, add a pattern and a symbol to `EFFECTS`. For a weapon, add its shape to `SHAPES` in `apps/studio/src/game/looks.ts` and the shape to `WEAPONS` in `symbols.ts`.

## Check

- `npx vitest run packages/ui apps/studio/test/symbols.test.ts` passes. It checks that every line can be drawn and every action has a symbol.
- `pnpm dev`, start a fight, press B. The symbol must be readable in the bar at 28 pixels, the size on a phone.

## Pitfalls

- An action without a line in `ACTIONS` still gets a symbol, guessed from its damage, healing or school. Nothing fails if you forget the line, so look at it.
- Thin lines vanish at small sizes. Prefer one filled shape and at most two lines.
