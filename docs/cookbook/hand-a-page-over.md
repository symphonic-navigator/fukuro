# Make a page of the engine replaceable, or give it places for lines

Use this in the engine when you write a new page for the book or a new window. All pages of the book, the window with chests and merchants, and the conversation are done this way; and so is the page of reactions behind the hero; only levels and the portrait studio still live in `apps/studio/src/gui`. A page that can be copied knows no more than a page of a game: it gets data and orders, never the Studio.

## Files

| File | What to do there |
|---|---|
| `packages/game/src/pages.ts` | What the page gets, in `Pages` |
| `packages/game/src/contract.ts` | Its name in `PAGE_IDS`, or in `WINDOW_IDS` if it is a window outside the book or a piece of the screen; its places in `LINE_PLACES` |
| `apps/studio/src/gui/sheets.ts` | Where that comes from |
| `apps/studio/src/parts/<id>.tsx` | The page |
| `apps/studio/src/gui/Book.tsx` | One word in `PARTS`. A piece that is always on the screen: in `OURS` in `gui/Pieces.tsx` instead. If it was behind the page of the hero, out of `VIEWS` |

## Steps

1. Write down what the page shows and what it can do, in `Pages`. Ready-made: names, numbers and sentences, no IDs that have to be looked up, nothing from `rules`. What is impossible is a sentence that says why, or null. What the player should not know is null too: a page must not be able to give it away. Games are built on this, so later you may add fields, but not change or remove them.
2. Fill it in `SHEETS`:

   <!-- from: apps/studio/src/gui/sheets.ts -->
   ```ts
   camp({ tale: open }, party) {
     const tale = open!
     const { roster } = tale
   ```

   Orders call what the page has called until now: the commander, the tale, the desk. Check in there whether it is possible, not in the page.
3. Move the page to `apps/studio/src/parts/<id>.tsx`. The first line is `/** @jsxImportSource @fukuro/game */`, and it imports only `@fukuro/game`, `@fukuro/game/ui` and `@fukuro/game/react`. If it needs something only the program can draw, such as a portrait or the land on the map (`Land`), add it to `PageHost` in `packages/game/src/ui.tsx`, and to `hostOf` in `gui/PartPage.tsx`.
4. Name it in `PARTS`:

   <!-- from: apps/studio/src/gui/Book.tsx -->
   ```tsx
   const PARTS: Record<EngineChapter | 'reactions', unknown> = { map: MAP, journal: JOURNAL, hero: HERO, gear: GEAR, potions: POTIONS, skills: SKILLS, feats: FEATS, spells: SPELLS, formation: FORMATION, preparations: PREPARATIONS, bestiary: BESTIARY, library: LIBRARY, grounds: GROUNDS, companions: COMPANIONS, camp: CAMP, reactions: REACTIONS }
   ```

5. Give it places for lines where a game may want to say more: a name in `LINE_PLACES`, and `<Lines at="camp.person" about={p.id} />` in the page.
6. `pnpm new part <id>` can copy it from now on. Add its data and orders to the table in [replace-a-page.md](replace-a-page.md), and new places to [add-a-line-to-a-page.md](add-a-line-to-a-page.md).

## Check

- `npx vitest run apps/studio/test/parts.test.ts packages/game` says when the page imports something it may not.
- In a game: `pnpm new part <id>`, then `pnpm check` and `pnpm dev`. The copy has to look and work exactly like ours.

## Pitfalls

- A window outside the book, such as `goods` or `talk`, has no line in `PARTS`. The program draws the dialog, its frame and the button that closes it, and puts the part inside: `gui/GoodsWindow.tsx`, `gui/TalkWindow.tsx`.
- What `sheets.ts` calls takes the content from the session, and imports the Studio only as a type. Then it can be tested without a browser: `apps/studio/test/hero-pages.test.ts`.
- A new page of the book needs its line in `CHAPTERS` as well: [add-a-hero-page.md](add-a-hero-page.md).
- Moved an old page? Save the HTML of `[data-ui-window]` before and after, with the mouse and with the keys, and compare. Only the light of the frames (`--lx`, `--ly`) may differ.
- Every change of a page here tells all games with a copy of it to have a look. Do not reformat for nothing.
- Do not hand over the Studio, the tale or the session, not even as a function that gives them.
