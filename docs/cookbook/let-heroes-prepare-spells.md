# Let heroes prepare other spells

Use this when a class prepares its spells for the day, from the whole list like a cleric or from a book of its own like a wizard. Also when you change who may prepare when.

## Files

| File | What you do there |
|---|---|
| `packages/rules-data/content/classes/<name>.yaml` | `casting`: slots, and `written` for a book. In a game: `content` |
| `packages/rules/src/prepare.ts` | What can be prepared, and what a new plan does. Nothing to change for a new class |

## Steps

1. Give the class `casting` with `kind: prepared`. Without `written` everything on the list can be prepared, as soon as there is a slot for it.

2. For somebody who prepares from a book, say how it grows:

   <!-- from: packages/rules-data/content/classes/wizard.yaml -->
   ```yaml
   written: { first: 3, each: 2 }
   ```

   `first` and the bonus of the ability at level 1, `each` with every level after it. Cantrips are all in it. The hero chooses them with the level. Scrolls add more: see [add-scrolls-and-wands.md](add-scrolls-and-wands.md).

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
   - A cantrip counts once, however often the plan names it. It can be cast as often as one likes, so a second one would waste the slot.
   - `preparable` lists what can go into the slots, `usefulSlots` how many are worth filling. `planProblem` says in words why a plan does not work. `planned` shows what would become of it, without doing it.

5. Somebody who can change spells at any time has a feature with this rule:

   ```yaml
   rules:
     - { rule: prepares-anytime, set: true }
   ```

## Check

```sh
npx vitest run packages/rules/test/prepare.test.ts
pnpm validate
```

- The tests pass, and `pnpm validate` names no spell that is "not in the spellbook".

## Pitfalls

- `spells` in the command replaces the plan. What you leave out is taken out.
- `known` of a wizard is the book. `known` of a class with `kind: spontaneous` is what they can cast.
- Heroes and saves from before there were written books keep what they had prepared, and may choose the rest when they next open the page for levels.
