# Add a look or a style for portraits

This is about painted portraits. For the photos that everybody has without one, see [change-the-portrait-studio.md](change-the-portrait-studio.md).

Use this for a new variant of a hero's face, such as poisoned or crowned, or for a new way of painting, such as mosaic.

## Files

| File | What to do there |
|---|---|
| `packages/portraits/src/looks.ts` | A look: a line in `LOOKS` |
| `packages/portraits/src/words.ts` | A style: a line in `STYLES` |
| `apps/studio/src/studio.ts` | Only if a look depends on something new |

## Steps

1. A look that the player chooses is one line. `words` say what the painter changes; the rest of the face is kept without your doing:

   <!-- from: packages/portraits/src/looks.ts -->
   ```ts
   { id: 'older', name: 'Years later', words: 'Now twenty-five years older: grey in the hair, deep lines, old scars faded, the armor or clothing worn from long use, calm eyes that have seen much.' },
   ```
2. A look that comes by itself also has `when`. The first one in the list that fits and has a picture is shown:

   ```ts
   { id: 'dying', name: 'Dying', words: 'Now close to death: pale, eyes half closed, blood at the corner of the mouth.', when: ({ health }) => health <= 0 },
   ```
3. If `when` needs to know more than the hit points, add a field to `Condition` and fill it in `pictureFrom`:

   <!-- from: packages/portraits/src/looks.ts -->
   ```ts
   export interface Condition { /** Share of the hit points that is left. */ health: number; /** The face that the moment asks for, such as a line of a conversation. A painted portrait shows it if it has a look of that name. */ mood?: string | undefined; /** Looks that something else asks for, such as where the hero leans to. The first one counts most. */ asked?: readonly string[] }
   ```
4. A look that shows because of what a hero has become, such as touched by the sun, does not go into `LOOKS`. A step of a leaning brings it along, with `look:` and `paint:` ([add-a-leaning.md](add-a-leaning.md)). So it belongs to one game. It counts more than wounds.
5. A style is one line in `STYLES`. Describe technique, light and colours, not the person:

   <!-- from: packages/portraits/src/words.ts -->
   ```ts
   { id: 'ink', name: 'Ink and wash', words: 'Fantasy character portrait in black ink with loose watercolour washes on rough paper, few colours, confident lines.' },
   ```

## Check

- `npx vitest run packages/portraits` passes.
- In the Studio: open the portrait studio of a hero, **Use a picture**. The look is in the list, with its price.

## Pitfalls

- The id is written into scenes and saves. Don't rename it later.
- Don't name living artists, films or games in `words`.
- Put a look with a narrow `when` before one with a wide `when`: dying before wounded.
- Don't ask for another pose or another cut. The square over the face is the same for all looks.
