# Add a page of its own to the book of a game

Use this when a game needs a page we do not have, such as a star chart, a diary or a list of buffs. It gets a pennant beside ours, and a place in the menu wheel if you like. Nothing in the engine changes. To show one of our pages another way, [replace it](replace-a-page.md). For a page that every game should have: [add-a-hero-page.md](add-a-hero-page.md).

## Files

| File | What you do there |
|---|---|
| `code/parts/<id>.tsx` in the folder of the game | The page |
| `code/index.ts` | Lists it in `parts`, and its styles in `css` |
| `interface/lines.yaml` | Lines on it, if it has places for them: [add-a-line-to-a-page.md](add-a-line-to-a-page.md) |

## Steps

1. `pnpm new part "Star Chart"` in the game writes `code/parts/star-chart.tsx`, a page that lists the party, and `code/index.ts` if there is none.
2. Say where it stands:

   ```tsx
   page: { name: 'Star Chart', glyph: 'star', after: 'hero', when: (game) => game.state('state.has-telescope') === true, wheel: ['rounds'] },
   places: ['star-chart.person'],
   ```

   | Field | What it says |
   |---|---|
   | `name`, `glyph` | The pennant. Symbols: `packages/ui/src/glyphs.ts`; a name that does not exist is answered with all of them |
   | `after` | The page before it: `map`, `journal`, `hero`, `gear`, `skills`, `spells`, `preparations`, `bestiary`, `grounds`, `companions`, `camp`, or one of yours. Without it: at the end |
   | `when` | Whether it can be opened now. Without it: always, also in a fight |
   | `wheel` | The entry of the menu wheel whose place it takes. On the road there are `map`, `journal`, `hero`, `gear`, `skills`, `camp`, `sneak`, `rounds`; in a fight `numbers`, `log`, `camera`, `score` stand beside pages. Without it the page has only its pennant |
   | `places` | Names for places where lines can stand |

3. Write `show`. What it gets, and what it is made of, is in [replace-a-page.md](replace-a-page.md), steps 3 to 6; `data` and `orders` are empty here. `party` has the player's people, `game.state(…)` what the story knows, and `change([{ set: 'state.wish', to: 'rain' }])` changes it.
4. A page about one hero begins with `<Who />`, and shows whoever is `selected`. LT, RT and Tab then change the hero.

## Check

- `pnpm check` in the game: names, symbols and places that do not exist.
- `pnpm dev`, press Play, open the book (H), go to the page with E or RB, and do everything on it with arrow keys and Enter. Then **Settings, Size** at 200 %.

## Pitfalls

- A page has no letter of its own; all of them are taken.
- Long names make wide pennants, and there are already eight. One word is best.
- If the page breaks, it says so, and the rest of the book goes on.
- A place in the wheel has to be given up by something. `rounds` and `sneak` are also on the keys T and V.
