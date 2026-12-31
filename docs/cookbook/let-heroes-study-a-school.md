# Let heroes study a school, and turn away from others

Use this when a class can specialise in some of its spells: a slot more for them on every level, powers of its own, and spells that cost more in return. The wizard does it with schools of magic. An order that knows fire and hates water works the same way.

## Files

| File | What you do there |
|---|---|
| `packages/rules-data/content/class-features/<name>.yaml` | What somebody studies: `evoker.yaml` and the seven others. In a game: `content` |
| `packages/rules-data/content/class-features/opposed-<name>.yaml` | What they turn away from |
| `packages/rules-data/content/classes/<name>.yaml` | The two choices |
| `packages/rules/src/prepare.ts` | What fits into the slots. Nothing to change for a new school |

## Steps

1. The class asks. Two times level 1 means two picks:

   ```yaml
   choices:
     school: { at: [1], tag: arcane-school, name: Arcane School }
     opposition-school: { at: [1, 1], tag: opposition-school, name: Opposition School }
   ```

2. The school is a feature with the tag of the choice. `own-slots` gives one slot more on every level that the class can cast, only for spells with `tag`, or for the ones in `spells`. `leave-out` keeps somebody from turning away from their own school.

   ```yaml
   id: feature.flame-scholar
   name: Flame Scholar
   kind: choice
   tags: [arcane-school]
   on:
     spellbooks.assembling: { handler: own-slots, params: { book: class.wizard, name: Evocation, tag: evocation } }
     choices.listing: { handler: leave-out, params: { features: [feature.opposed-evocation] } }
   ```

3. What they turn away from makes its spells dearer. The rule `slots-needed` says how many slots one of them takes. It knows the spell, its school, its descriptors and the class by their tags:

   ```yaml
   rules: [{ rule: slots-needed, set: 2, when: { all: [{ tag: evocation }, { tag: class.wizard }] } }]
   ```

4. One pick can change what else there is to pick. `no-choice` takes a choice away, `offer-choice` adds one:

   ```yaml
   on:
     progression.assembling: { handler: no-choice, params: { progression: class.wizard, choice: opposition-school } }
   ```

5. Something chosen anew each day is an action with the handler `choose-one` and `instead: true`, a resource with one use `per: rest`, and `needs` so that nobody does it in the middle of a fight:

   ```yaml
   uses: ward-choice
   needs: { when: { not: { at-least: [fighting, 1] } }, else: not in a fight }
   handler: choose-one
   params: { features: [feature.warded-against-acid, feature.warded-against-cold], prompt: "against what?", duration: permanent, instead: true }
   ```

6. Powers that work by hit dice: `maxHitDice: class.wizard` in the target of an action, or the handlers `by-hit-dice` and `or-worse`.

7. A spell from the book without a slot, a few times a day: the action handler `take-from-book` lets the player choose one, and `spell-at-hand` on the same feature makes it ready. `bonded-object.yaml` in `class-features` and in `actions` show both. A handler of your own on `spellbooks.assembling` can fill `lent` of a book with anything else.

8. Say in `content/hero-kinds` and `content/heroes` what is picked if nobody picks. Whatever is missing there is filled with anything that fits.

The page Spells shows the slot that is kept, and spells that take two, by itself.

## Check

```sh
npx vitest run packages/rules/test/own-slots.test.ts packages/rules-data/test/schools.test.ts packages/crpg/test/spells.test.ts
pnpm validate
```

- `pnpm dev`, a hero with the school, page Spells: one slot on every level bears the name of the school.

## Pitfalls

- A modifier on `slots.1` gives a slot for anything. Only `own-slots` keeps it for some spells.
- `own-slots` needs at least one spell for every level, or the slot stays empty. A weaker one of the school in a higher slot is allowed.
- Whoever turns away from a school after they have prepared its spells may have too much in the slots. With a new level the last ones fall out.
- Resistances and bonuses that hold before the first choice belong into the school itself, with `when: { not: { any: [...] } }`.
