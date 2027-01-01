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
   | `after` | The page before it: `map`, `journal`, `hero`, `gear`, `potions`, `skills`, `feats`, `spells`, `preparations`, `bestiary`, `library`, `grounds`, `companions`, `camp`, `formation`, or one of yours. The page stands on the same screen. Without it: at the end of its screen |
   | `screen` | `world` (map, journal), `hero` (everything about one of them) or `party` (all of you). Without it, that of the page in `after`, or `world` |
   | `when` | Whether it can be opened now. Without it: always, also in a fight |
   | `wheel` | The entry whose place it takes. On the menu wheel there are `map`, `journal`, `hero`, `gear`, `skills`, `spells`, `preparations`, `formation`, on the wheel of orders `sneak`, `rounds`, `camp`, `potions` (in a fight too, among the heroes); in a fight `numbers`, `log`, `camera`, `score` stand beside pages. Without it the page has only its pennant |
   | `places` | Names for places where lines can stand |

3. Write `show`. What it gets, and what it is made of, is in [replace-a-page.md](replace-a-page.md), steps 3 to 6; `data` and `orders` are empty here. `party` has the player's people, `game.state(…)` what the story knows, and `change([{ set: 'state.wish', to: 'rain' }])` changes it.
4. A page about one hero begins with `<Who />`, and shows whoever is `selected`. On the screen Hero a frame on the left shows portrait, name and level already, and `Who` stays empty. LT, RT and Tab then change the hero. `open('hero')` leads from your page to another one, one step deeper: B comes back to it.

## Check

- `pnpm check` in the game: names, symbols and places that do not exist.
- `pnpm dev`, press Play, open the book (H), go to the page with E or RB, and do everything on it with arrow keys and Enter. Then **Settings, Size** at 200 %.

## Pitfalls

- A page has no letter of its own; all of them are taken.
- Long names make wide pennants. One word is best.
- If the page breaks, it says so, and the rest of the book goes on.
- A place in the wheel has to be given up by something. `rounds` and `sneak` are also on the keys T and V.
