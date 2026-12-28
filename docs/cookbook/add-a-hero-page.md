# Add a page to the book

Use this for a new chapter beside Map, Journal, Hero, Gear, Skills, Spells, Bestiary and Camp, such as a diary, or to put something new on a page that is there.

## Files

| File | What to do there |
|---|---|
| `apps/studio/src/game/book.ts` | The chapter: its name, symbol, key, and when it can be read |
| `apps/studio/src/game/desk.ts` | Its id in `PAGES`, if it is about one hero |
| `apps/studio/src/gui/<Name>Page.tsx` | The page |
| `apps/studio/src/gui/Book.tsx` | One word in `VIEWS` |
| `apps/studio/src/gui/gui.css` | How it is laid out |

## Steps

1. Add a line to `CHAPTERS`. The order there is the order of the pennants, and of LB and RB. The letter opens and closes the page. No letter is free any more: M, J, H, I, K, U and N open pages, and the others do something on the road or in a fight. Without a letter of its own, let `key` be empty, as for the bestiary; the page is still there with its pennant, LB and RB.

   <!-- from: apps/studio/src/game/book.ts -->
   ```ts
   { id: 'gear', name: 'Gear', glyph: 'bag', key: 'I' },
   ```
2. Say who keeps it open. A page about one hero belongs to the desk: add its id to `PAGES`, and `openChapter`, `goTo` and the keys know it. In `goTo`, the line with `desk!.close()` names the pages of the desk; add yours.

   <!-- from: apps/studio/src/game/desk.ts -->
   ```ts
   export const PAGES = ['hero', 'level', 'portrait', 'gear', 'skills', 'spells', 'bestiary'] as const
   ```

   Something of the story, such as a list of rumors, is kept by `Tale`, as `journalOpen` is. Then add a line to `openChapter`, one for closing and one for opening to `goTo`. If it cannot be read at any time, or is of no use to every party, say when in `chaptersOf`: Spells is there only if somebody prepares spells.
3. Write the page. It gets the Studio and the id of the selected hero, and reads the state from the session. `Foot` is the line of buttons at the bottom; every page ends with it.

   ```tsx
   export function DiaryPage({ studio, id }: PageProps) {
     const { shown } = studio.session!.snapshot
     return (
       <div className="g-page" data-page="diary">
         <section className="g-scroll">
           <Who studio={studio} />
           <Heading>Diary</Heading>
           <Row data-ui-start data-deed="Read" onClick={() => studio.desk!.choose('first')}>{shown.creatures[id]!.name} has written nothing yet.</Row>
         </section>
         <Foot studio={studio} plain />
       </div>
     )
   }
   ```

   `Who` shows the party, for a page about one hero. `Plank`, `Row`, `Choice`, `Heading`, `Rule` and `Bar` are the parts most pages are made of: [add-a-ui-component.md](add-a-ui-component.md).
4. Put it into `VIEWS`:

   <!-- from: apps/studio/src/gui/Book.tsx -->
   ```tsx
   const VIEWS: Record<ChapterId, ComponentType<PageProps>> = { map: MapPage, journal: JournalPage, hero: HeroPage, gear: GearPage, skills: SkillsPage, spells: SpellsPage, bestiary: BestiaryPage, camp: CampPage }
   ```
5. Say what the buttons of a controller do, in the markup of the page: `data-deed` for A, `data-ui-key` for X and Y. The keyboard then has them too, and the line at the bottom names them. How: [add-a-controller-button.md](add-a-controller-button.md).
6. If LT and RT should go from hero to hero on it, add its id to `people` in `#page` of `pad/pilot.ts`.
7. Lay it out in `gui.css` with `[data-page=diary]`, in units: `calc(2 * var(--u))` and no `px`. For small screens and large letters add rules with `[data-room~=narrow]` (one column) and `[data-room~=low]`.
8. Orders go through the commander, never into the state: `studio.commander!.order({ type: 'stand-up', actor: id })`. Putting something on and taking it off works between fights too, with `studio.dress(command)`; more in [show-items.md](show-items.md). Whether somebody may act is `studio.commander!.actor === id`.
9. The wheel of the menu has eight fixed places, and they are all taken on the road. Pages that people open often may take one, in `menuItems` of `game/menu.ts`. The others are one press of LB or RB away.

## Check

- `pnpm typecheck` names every place that still lacks the new id.
- `npx vitest run apps/studio/test/book.test.ts apps/studio/test/desk.test.ts` passes; adjust the tests that turn the pages.
- In the Studio: open the page with its key, its pennant and with RB. Then put the mouse away and do everything on it with the arrow keys and Enter.
- The same with **Settings, Size** at 200 %, and in a window as small as a phone.

## Pitfalls

- When a press moves things around on the page, the light may lose its place. `lightUp(element, studio.pad.active)` from `@fukuro/ui` brings it to where it belongs, as after a scroll was copied in `gui/SpellsPage.tsx`.
- Mark where the light should begin with `data-ui-start`. Otherwise it begins at the first button.
- Whatever has `data-about` is chosen as soon as the light is on it, in `desk.chosen`. So show what is chosen, and let the press do something with it.
- A page behind the one of the hero, such as `level` and `portrait`, is no chapter: name it in `isBehind` in `desk.ts` and in `openChapter`. B then leads back to the hero.
- A page that is longer than the screen scrolls inside, in an element with the class `g-scroll`. The right stick finds it.
