# Let heroes prepare other spells

Use this when a class prepares its spells for the day, from the whole list like a cleric or from a book of its own like a wizard. Also when you change who may prepare when.

## Files

| File | What you do there |
|---|---|
| `packages/rules-data/content/classes/<name>.yaml` | `casting`: slots, and `written` for a book. In a game: `content` |
| `packages/rules/src/prepare.ts` | What can be prepared, and what a new plan does. Nothing to change for a new class |
| `packages/crpg/src/spells.ts` | The page as data: slots, spells, scrolls to copy, lists, taking back |
| `apps/studio/src/game/spells.ts` | What the buttons of the page do |
| `apps/studio/src/gui/spells.ts` | The same, ready to be shown: what a page gets as `data` and `orders` |
| `apps/studio/src/parts/spells.tsx` | The page Spells of the book, key U. Those who prepare nothing see what they know and what is left of the day (`known`). A game can [replace it](replace-a-page.md) |

## Steps

1. Give the class `casting` with `kind: prepared`. Without `written` everything on the list can be prepared, as soon as there is a slot for it.

   Cantrips are not prepared, and nobody chooses them, whatever way the class casts. Any number above 0 in the first place of `slots` or `known` gives all cantrips of the list, for good and as often as one likes. With 0 there the class has none. How many the rulebook allows makes no difference. A new spell with level 0 on the list is there for everybody at once. A feature gives one from another list with the handler `book-spells` and level 0, and a handler of your own on `spellbooks.assembling` takes one away by putting it into `forbidden` of the book.

2. For somebody who prepares from a book, say how it grows:

   <!-- from: packages/rules-data/content/classes/wizard.yaml -->
   ```yaml
   written: { first: 3, each: 2 }
   ```

   `first` and the bonus of the ability at level 1, `each` with every level after it. The hero chooses them with the level. Scrolls add more: see [add-scrolls-and-wands.md](add-scrolls-and-wands.md).

3. Ready-made heroes name what is written in `known`, and what lies in the slots in `prepared`. What is prepared counts as written.

   ```yaml
   spells:
     class.wizard: { known: [action.sleep, action.shield], prepared: [{ spell: action.sleep, level: 1 }] }
   ```

4. In code, a plan is the whole list for one book. The command changes it:

   ```ts
   execute(state, { type: 'prepare', actor: 'iselin', book: 'class.wizard', spells: [{ spell: 'action.shield', level: 1 }] }, content)
   ```

   - After a night, and before the first spell of the day, it is all ready at once.
   - Later only slots that are still empty give a spell the same day. A slot whose spell was taken out waits for the next night: `used: true`.
   - Cantrips in a plan mean nothing. Older saves and lists still name them. `cantripsOf` says which ones somebody has.
   - `preparable` lists what can go into the slots, `usefulSlots` how many can be filled. `planProblem` says in words why a plan does not work. `planned` shows what would become of it, without doing it.

5. Somebody who can change spells at any time has a feature with this rule:

   ```yaml
   rules:
     - { rule: prepares-anytime, set: true }
   ```

6. Slots kept for some spells, and spells that take more than one: [let-heroes-study-a-school.md](let-heroes-study-a-school.md). In code, `fitOf` and `excess` say what fits, and `slotsNeeded` what a spell costs.

7. The page needs nothing from you. It is in the book as soon as somebody in the party prepares spells, for every class and every level, with the highest level on top. Symbols come from the `glyph` of the spell, or else from what the spell does.

   - A press puts a spell into a slot of its level, or of the next one above with room. If nothing fits, the page says why: `noRoom`. X takes one out. Cantrips are only named, below the spells.
   - Scrolls whose spells fit into the book stand on top, and a press copies them.
   - A list keeps what everybody has prepared, under a name. Lists are in the save as `spellLists`. `fitted` leaves out what somebody cannot prepare, so an old list never breaks.
   - Another button for the page: a method in `game/spells.ts` that calls `#do` with the commands, so that it can be taken back, and a line of markup as in [add-a-controller-button.md](add-a-controller-button.md).

## Check

```sh
npx vitest run packages/rules/test/prepare.test.ts packages/crpg/test/spells.test.ts apps/studio/test/spells.test.ts
pnpm validate
```

- The tests pass, and `pnpm validate` names no spell that is "not in the spellbook".

## Pitfalls

- Time goes on while the page is open. `takeBack` puts back only the books and scrolls of that change, never the whole game, and does nothing once a spell was cast or a night has passed.
- `spells` in the command replaces the plan. What you leave out is taken out.
- A slot that becomes empty, because a spell was taken out or a ring gives one more, is filled on this page. It is no level: the sign for a new level does not come for it, and the page for levels does not ask.
- `known` of a wizard is the book. `known` of a class with `kind: spontaneous` is what they can cast.
- Heroes and saves from before there were written books keep what they had prepared, and may write down the rest on the page for levels.
