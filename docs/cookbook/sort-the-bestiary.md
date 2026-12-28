# Sort the bestiary, or show more in it

Use this when the bestiary should have one more way of grouping, ordering or choosing whom it shows, or when an entry should say something new about a creature. Nobody writes entries: everything is read from the creature and from what the party has found out. What they find out, and how, is in [let-heroes-know-their-enemies.md](let-heroes-know-their-enemies.md).

## Files

| File | What to do there |
|---|---|
| `packages/crpg/src/bestiary.ts` | Groups, orders, whom to show; an entry with its versions, as plain data |
| `packages/crpg/test/bestiary.test.ts` | A test with a party that knows some creatures |
| `packages/game/src/pages.ts`, `apps/studio/src/gui/beast.ts` | What a page gets of a creature, `Beast`, and where it comes from. What the party does not know is null there |
| `apps/studio/src/parts/bestiary.tsx` | What an entry shows. `Known` has the four parts. The book and the window in the fight share `About` |
| `packages/rules/src/lore.ts` | What a creature is made of, `Study`, if a new number should be read from it |
| `apps/studio/src/game/bestiary.ts` | Only for a new button: what is chosen right now |

## Steps

1. A new way of grouping is one entry in `BEAST_GROUPS`. `of` says in which groups a creature stands; it may be several. `versions[0]` is the strongest version the party has met. `order` names groups in their own order, `last` those that come at the end; all others go from A to Z.

   ```ts
   Size: { of: ({ versions: [v] }: Beast) => [v!.study.size], order: ['small', 'medium', 'large'] },
   ```
2. A new order is one entry in `BEAST_ORDERS`, with the smallest number first. It has one direction, the one that helps most, and `words` say which. Creatures with the same number go by name.

   <!-- from: packages/crpg/src/bestiary.ts -->
   ```ts
   Challenge: { words: 'strongest first', by: ({ versions: [v] }: Beast) => -v!.study.challenge },
   ```
3. Whom to show is one entry in `BEAST_SHOWS`: `true` for those who stay.
4. That is all for these three. LT and RT, left and right on the cross, and Y go through the lists as they are, and so do Tab, comma and full stop, and the mouse.
5. Something new in an entry: add it to `Study` in `packages/rules/src/lore.ts`, and decide to which of the four parts it belongs. Put it into `Beast` in that part, fill it in `beast.ts`, and show it in `Known`, in the branch of that part. Outside of its part a page would know what the party has not found out.
6. An older, bigger or leaner version of a creature needs nothing here. `under` in the creature puts it into the same entry. Only versions the party has met are listed.

## Check

- `npx vitest run packages/crpg/test/bestiary.test.ts apps/studio/test/bestiary.test.ts` passes.
- `pnpm dev`, press Play in `scenes/cave-lake.yaml`, then Y at an enemy, and A for the book. Go through all groups, orders and choices with the buttons, with the keys and with the mouse. Whoever is read stays open.
- The same with **Settings, Size** at 200 %, and in a window as small as a phone.

## Pitfalls

- A group may only say what the party knows. `What hurts it` asks first whether the nature of the creature is known.
- With a mouse only a click chooses. Pointing at a creature must not change the entry, because the way over to the text leads across others.
- The chance to hit is shown in the fight and not in the book: it depends on who stands where. It is always shown, also for strangers.
- "Where first met" is the name of the scene. Regions that were joined into one large scene have the name of that scene.
- What was read already is remembered by the save, not by the rules. A creature is new again as soon as more is known about it.
- The names of versions should end alike, such as Ghoul and Old Ghoul. The entry is called by what they have in common.
