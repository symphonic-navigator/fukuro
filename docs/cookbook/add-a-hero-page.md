# Add a page to the book

Use this for a new chapter beside Map, Journal, Gear, Formation and the others, such as a diary, or to put something new on a page that is there. This is for the engine, for all games. A page of one game needs nothing in here: [add-a-page-to-a-game.md](add-a-page-to-a-game.md).

## Files

| File | What to do there |
|---|---|
| `apps/studio/src/game/book.ts` | The chapter: its name, symbol, key, and when it can be read |
| `apps/studio/src/game/desk.ts` | Its id in `PAGES`, if it is about one hero |
| `apps/studio/src/parts/<id>.tsx` | The page, in the way games can copy and replace: [hand-a-page-over.md](hand-a-page-over.md) |
| `packages/game/src/contract.ts` | Its id in `PAGE_IDS`, and what it gets, in `Pages` |
| `apps/studio/src/gui/sheets.ts` | Where that comes from |
| `apps/studio/src/gui/Book.tsx` | One word in `PARTS` |
| `apps/studio/src/gui/gui.css` | How it is laid out |

## Steps

1. Add a line to `CHAPTERS`. `screen` says on which of the three screens it stands: `world` for what is out there, `hero` for one of them, `party` for all of you. The order there is the order of the pennants, and of LB and RB, which turn the pages of one screen. The letter opens and closes the page. No letter is free any more: M, J, H, I, K, U and N open pages, and the others do something on the road or in a fight. With Shift, a letter can have a second page: `Shift I` is the page of potions, `Shift K` that of feats, `Shift J` the library. Without a letter of its own, let `key` be empty, as for the bestiary, the grounds and the companions; the page is still there with its pennant, LB and RB.

   <!-- from: apps/studio/src/game/book.ts -->
   ```ts
   { id: 'gear', name: 'Gear', glyph: 'bag', key: 'I', screen: 'hero' },
   ```
2. Say who keeps it open. A page about one hero belongs to the desk: add its id to `PAGES`, and `openChapter`, `goTo` and the keys know it. In `turnTo`, the line with `desk!.close()` names the pages of the desk; add yours.

   <!-- from: apps/studio/src/game/desk.ts -->
   ```ts
   export const PAGES = ['hero', 'level', 'portrait', 'reactions', 'gear', 'potions', 'skills', 'feats', 'spells', 'formation', 'preparations', 'bestiary', 'library', 'grounds', 'companions'] as const
   ```

   Something of the story, such as a list of rumors, is kept by `Tale`, as `journalOpen` is. Then add a line to `openChapter`, one for closing and one for opening to `turnTo`. If it cannot be read at any time, or is of no use to every party, say when in `chaptersOf`: Spells is there only if somebody prepares spells, Grounds only once the party has met some, Companions only if the story shows what people think.
3. Say what the page gets, in `Pages` and in `SHEETS`, then write it. Steps 1 to 5 of [hand-a-page-over.md](hand-a-page-over.md) say how.

   ```tsx
   /** @jsxImportSource @fukuro/game */
   import { definePart } from '@fukuro/game'
   import { Heading, Page, Row, Scroll, Who } from '@fukuro/game/ui'

   export default definePart({
     id: 'diary',
     doc: 'What a hero has written.',
     show: ({ party, selected, choose }) => (
       <Page name="diary">
         <Scroll>
           <Who />
           <Heading>Diary</Heading>
           <Row data-ui-start data-deed="Read" onClick={() => choose('first')}>{party.find((it) => it.id === selected)?.name} has written nothing yet.</Row>
         </Scroll>
       </Page>
     ),
   })
   ```

   On the screen `hero` a frame on the left says on every page whom it is about: portrait, name, level, the main numbers, and the others to change to (`gui/HeroSide.tsx`; `isFramed` in `game/book.ts` says when). A press on it leads to the page Hero. So a page there says none of that again. `Who` shows the party where that frame is not, and nothing where it is, so a page can always have it; LT and RT go from hero to hero either way. `Plank`, `Row`, `Choice`, `Heading`, `Rule` and `Bar` are the parts most pages are made of: [add-a-ui-component.md](add-a-ui-component.md).
4. Put it into `PARTS`:

   <!-- from: apps/studio/src/gui/Book.tsx -->
   ```tsx
   const PARTS: Record<EngineChapter | 'reactions', unknown> = { map: MAP, journal: JOURNAL, hero: HERO, gear: GEAR, potions: POTIONS, skills: SKILLS, feats: FEATS, spells: SPELLS, formation: FORMATION, preparations: PREPARATIONS, bestiary: BESTIARY, library: LIBRARY, grounds: GROUNDS, companions: COMPANIONS, camp: CAMP, reactions: REACTIONS }
   ```
5. Say what the buttons of a controller do, in the markup of the page: `data-deed` for A, `data-ui-key` for X and Y. The keyboard then has them too, and the line at the bottom names them. How: [add-a-controller-button.md](add-a-controller-button.md).
6. Lay it out in `gui.css` with `[data-page=diary]`, in units: `calc(2 * var(--u))` and no `px`. For small screens and large letters add rules with `[data-room~=narrow]` (one column) and `[data-room~=low]`.
7. In `sheets.ts` orders go through the commander, never into the state: `studio.commander!.order({ type: 'stand-up', actor: id })`. Putting something on and taking it off works between fights too, with `studio.dress(command)`; more in [show-items.md](show-items.md). Whether somebody may act is `studio.commander!.actor === id`.
8. The wheel of the menu has eight fixed places, and they are all taken on the road. Pages that people open often may take one, in `menuItems` of `game/menu.ts`. The others are a press of LB or RB away.
9. A page that leads to another one uses `jump(studio, 'hero', id)` from `game/book.ts`: B then goes back to where one came from, and to the hero who was selected there. `goTo` is for wheels, keys and pennants, and begins the way anew.
10. Time stands still while a page or a wheel is open, by itself: `readsNow` in `game/book.ts` says so, and `studio.reading` names what is open. Something new that covers the world and is neither a page of the book nor a wheel needs its line there. What the player does not see must not count, or time would stand still for ever.

## Check

- `npx vitest run apps/studio/test/reading.test.ts`: nobody finds the party, and no enemy acts, while something is open. Add your page to its list.
- `pnpm typecheck` names every place that still lacks the new id.
- `npx vitest run apps/studio/test/book.test.ts apps/studio/test/desk.test.ts` passes; adjust the tests that turn the pages.
- In the Studio: open the page with its key, its pennant and with RB. Then put the mouse away and do everything on it with the arrow keys and Enter.
- The same with **Settings, Size** at 200 %, and in a window as small as a phone.

## Pitfalls

- When a press moves things around on the page, the light may lose its place. `lightUp(element, useHand() !== 'mouse')` from `@fukuro/game/ui` brings it to where it belongs, as after a scroll was copied in `parts/spells.tsx`.
- Mark where the light should begin with `data-ui-start`. Otherwise it begins at the first button.
- Whatever has `data-about` is chosen as soon as the light is on it, in `desk.chosen`. So show what is chosen, and let the press do something with it.
- A page behind the one of the hero, such as `level` and `portrait`, is no chapter: name it in `isBehind` in `desk.ts` and in `openChapter`. B then leads back to the hero.
- A page that is longer than the screen scrolls inside, in an element with the class `g-scroll`. The right stick finds it. The first and the last button bring what stands beyond them into view as well, such as a heading.
