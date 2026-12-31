# Add a symbol

Use this when a spell, ability, weapon or condition should have its own picture in the skill bar, the book and on portraits.

To show a symbol of the engine differently in one game, put a picture into its folder `interface/symbols`: [bring-your-own-look.md](bring-your-own-look.md).

## Files

| File | What to do there |
|---|---|
| `packages/ui/src/glyphs.ts` | Draw the symbol, if none of the existing ones fits |
| The definition in `content` | `glyph:` says what it stands for |

## Steps

1. Look for a fitting name in `GLYPHS` first. If there is one, go to step 3.
2. Add a line to `GLYPHS`. A symbol is a list of SVG paths on a field of 32 by 32. The first letter says how the path is drawn: `f` filled, `o` a line, `h` a hole in what lies below. The color comes from outside. This is a complete symbol:

   <!-- from: packages/ui/src/glyphs.ts -->
   ```ts
   done: ['o M5 17l8 8L27 7'],
   ```
3. Name it in the definition of the spell, ability, condition or class:

   <!-- from: packages/rules-data/content/spells/web.yaml -->
   ```yaml
   glyph: web
   ```

   Every `condition`, `spell-effect` and `stance` needs `glyph` and `text`: both stand beside the portrait of whoever has it. You do nothing for an `aura`, a song or a circle of magic: the feature it lends stands beside everybody it reaches, and whoever lends it keeps one sign for both. Give the lent feature a symbol too. What a thing lends for good, `kind: item-property`, has no sign: one that never goes tells nothing.

   A weapon gets the sign of what the figure holds: `look: { held: falchion }`. More about both: [say-what-things-look-like.md](say-what-things-look-like.md).

## Check

- `npx vitest run packages/ui apps/studio/test/symbols.test.ts` passes. It checks that every line can be drawn and every action has a symbol.
- `pnpm dev`, start a fight, press B. The symbol must be readable in the bar at 28 pixels, the size on a phone.

## Pitfalls

- A condition without `glyph` is a star beside the portrait, and nobody knows what it means. `packages/rules-data/test/signs.test.ts` finds those of the engine.
- An action without `glyph` still gets a symbol, guessed from its damage, healing or school. Nothing fails if you forget it, so look at it.
- Thin lines vanish at small sizes. Prefer one filled shape and at most two lines.
