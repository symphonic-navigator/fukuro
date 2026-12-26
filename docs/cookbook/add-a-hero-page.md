# Add a page to the heroes' window

Use this for a new page beside Hero, Level, Skills, Spells and Gear, such as a diary.

## Files

| File | What to do there |
|---|---|
| `apps/studio/src/game/desk.ts` | Add the id to `PAGES` |
| `apps/studio/src/ui/HeroWindow.tsx` | Add a line to `PAGES_SHOWN` and the component |
| `apps/studio/src/game/menu.ts` | Add it to the wheel of the controller |
| `apps/studio/src/ui/Table.tsx`, `dialogs.tsx` | A key for it, and its line in the help |

## Steps

1. Add the id. The order here is the order of the tabs, and of LB and RB:

   <!-- from: apps/studio/src/game/desk.ts -->
   ```ts
   export const PAGES = ['hero', 'level', 'skills', 'spells', 'gear'] as const
   ```
2. Add a line to `PAGES_SHOWN`, in the same order:

   <!-- from: apps/studio/src/ui/HeroWindow.tsx -->
   ```tsx
   { id: 'gear', name: 'Gear', glyph: 'bag', view: GearPage },
   ```
3. Write the component. It gets the Studio and the id of the selected hero, and reads the state from the session:

   ```tsx
   function JournalPage({ studio, id }: PageProps) {
     const { shown } = studio.session!.snapshot
     return <p>{shown.creatures[id]!.name} has written nothing yet.</p>
   }
   ```
4. Orders go through the commander, never into the state: `studio.commander!.order({ type: 'stand-up', actor: id })`. Putting something on and taking it off also also works between fights, with `studio.dress(command)`, and so does going up a level (`LevelPage.tsx`, with its thinking in `game/level.ts`);, with `studio.dress(command)`; more in [show-items.md](show-items.md). Whether somebody may act is `studio.commander!.actor === id`.
5. Add it to `menuItems` in `menu.ts`:

   <!-- from: apps/studio/src/game/menu.ts -->
   ```ts
   { id: 'gear', name: 'Gear', glyph: 'armor', run: () => desk.open('gear') },
   ```
6. In `Table.tsx`, a key is one line beside the others, and the help in `dialogs.tsx` gets its words in `KEYS`:

   <!-- from: apps/studio/src/ui/Table.tsx -->
   ```ts
   if (key === 'i' && !event.repeat) desk.toggle('gear')
   ```

## Check

- `pnpm typecheck` names every place that still lacks the new id.
- `npx vitest run apps/studio/test/desk.test.ts` passes; adjust the test that turns the pages.
- In the Studio: open the page with the key, with the tab, with RB, and from the wheel (hold RT).

## Pitfalls

- Mark the button where a controller should start with `data-ui-start`. Otherwise it starts at the first one.
- The window lies above the table but the skill bar stays usable below it. Don't cover it.
