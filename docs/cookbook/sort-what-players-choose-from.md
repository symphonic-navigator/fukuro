# Sort what players choose from

Use this when a feat, spell, skill, class feature or item stands under "Other" on a page where somebody chooses, or when it shall be found under another tag. Also when an action of yours should be found by its tags in the book of skills.

## Files

| File | What you do there |
|---|---|
| The definition itself, such as `content/feats/<name>.yaml` | One line: `shelf` |
| `apps/studio/src/game/picking.ts` | The order of the groups, in `ORDER`. New heroes and new levels use the same lists |
| `apps/studio/src/game/skill-tags.ts` | The tags of the page Skills that come from the engine, and their order |

## Steps

1. Write `shelf`. The first word is the group it stands in. Every word is a tag, the first one too:

   <!-- from: packages/rules-data/content/feats/cleave.yaml -->
   ```yaml
   shelf: [Melee, Damage, Switch on and off]
   ```

2. Use words that are there already, as long as one fits: `grep -rh "^shelf:" packages/rules-data/content/feats | sort | uniq -c`. A new word is a new tag, and nothing else has to be done for it. New groups stand behind those in `ORDER`.
3. For the picture on the card add `glyph`, a name from `packages/ui/src/glyphs.ts`.

   The rules carry `shelf` along and never read it. Two tags come from the engine: **Possible now** and, for skills, **Of your class**. The page of the feats begins with **Possible now**, once species and class are known.

4. Know how the tags work before you add one. Several tags mean all of them: "Melee" and "Defense" shows what is both. A tag shows how many cards would be left with it, and one that would leave none is dark. Y on the controller goes to the tags and back to the card, held it takes all of them off.

5. On the page **Skills** everything a hero can do has tags too. An action has the words of its `shelf`:

   <!-- from: packages/rules-data/content/actions/cleave.yaml -->
   ```yaml
   shelf: [Damage, Melee, Many at once]
   ```

   Two kinds of tags come by themselves: where it comes from (Spells, Class, Species, Feats, Items, Everybody), and what sort of thing it is (Attack, Maneuver, Tactic, Switch on and off, Potion, Scroll or wand). Do not write these into `shelf`. A tag that everything has is left out.

6. To use the same bar on a page of your own, take `Tags` from `@fukuro/game/ui`. It brings Y along:

   <!-- from: apps/studio/src/parts/skills.tsx -->
   ```tsx
   <Tags of={tags} first="[data-ability]" onTag={orders.tag} onClear={orders.clearTags} />
   ```

   `first` is a selector: the first thing in the list. Outside of a page of the book, name in `area` what holds both. In the engine itself, `TagBar` and `TagKey` are in `packages/ui/src/tags.tsx`.

## Check

```sh
pnpm validate
npx vitest run apps/studio/test/making.test.ts apps/studio/test/skill-tags.test.ts
```

## Pitfalls

- A tag is for whoever searches, so it says what something is good for. "Damage" helps, "Chapter 5" does not.
- Three tags are plenty. A tag that is on everything finds nothing.
- Do not write numbers of skills or how a spell is aimed into a text: the cards show both by themselves. A skill says what it is and, in brackets, what one more point would make of it. A spell says how it gets to somebody and what is rolled. Only where a handler or the ground rolls, the action says it: `roll: Will negates`.
