# Show all levels of a class

Use this when players shall see what a class or an archetype brings later, before they choose it. The screen for making a hero shows five levels beside the card, and all of them behind **All levels**.

## Files

| File | What you do there |
|---|---|
| `content/classes/<name>.yaml` | `table`, `choices` and `ahead` |
| `content/archetypes/<name>.yaml` | `ahead` of the archetype |
| `packages/rules/src/outlook.ts` | How all of it is put together. You need not change it |

## Steps

1. Do nothing for what is written already. `table`, `choices`, the feats and the ability points of every level are read from the content. Give a choice a `name` and a `text`, otherwise its key is shown.
2. What comes later and stands nowhere else goes into `ahead`. That is a feature that grows on its own, or something the game cannot do yet:

   <!-- from: packages/rules-data/content/classes/fighter.yaml -->
   ```yaml
     - { at: [6, 10, 14, 18], name: "Bravery +{n}", from: 2, text: "More on Will saves against fear.", of: feature.bravery, plays: true }
   ```

   | Field | What it says |
   |---|---|
   | `at` | On which levels |
   | `name` | `{n}` grows by 1 each time, beginning with `from` |
   | `choice: true` | The player chooses something there |
   | `of` | The feature or choice it is a part of. An archetype that takes that one away takes this one, too |
   | `plays: true` | The game can already do it. Without it the page says that it is not in the game yet |
   | `instead` | Only in archetypes: names from the `ahead` of the class whose place it takes |

3. As soon as the game can play something from `ahead`, move it into `table` or `choices` and delete the line.

## Check

```sh
pnpm validate          # says when "of" or "instead" names nothing
npx vitest run packages/rules/test/outlook.test.ts packages/rules-data/test/backgrounds.test.ts
pnpm dev               # "Make the hero", page "Class", "All levels"
```

## Pitfalls

- `ahead` never changes a hero. It is a promise to the reader, so compare it with the rulebook.
- The page ends at the highest level of the game: `highest-level` in the settings, 20 at most.
