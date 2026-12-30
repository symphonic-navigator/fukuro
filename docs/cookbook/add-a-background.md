# Add a background

Use this when the player shall be able to say what a hero did before the game began, and get a small gift for it.

## Files

| File | What you do there |
|---|---|
| `content/backgrounds/<name>.yaml` | The background: name, a sentence, what it gives |
| `content/background-gifts/<name>.yaml` | The gift: a feature of the kind `background` |

In the engine both folders lie in `packages/rules-data/content`.

## Steps

1. `pnpm new background "Smuggler"` and `pnpm new background-gift "Background Smuggler"` write one of each to start from.
2. Fill the background. `line` is said by the hero, in the first person: it stands on the card, and it becomes a part of the story on the first page of the character screen.

   <!-- from: packages/rules-data/content/backgrounds/smuggler.yaml -->
   ```yaml
   line: "I carried things that nobody was to see."
   group: By the water
   order: 2
   glyph: bag
   features: [feature.background-smuggler]
   ```

   Those with the same `group` stand together, lower numbers in `order` come first.
3. Fill the gift. Keep it small: the ones of the engine give +1 to three skills, or to two and a save, as a `trait` bonus. Two trait bonuses on the same thing do not add up.

   <!-- from: packages/rules-data/content/background-gifts/smuggler.yaml -->
   ```yaml
   kind: background
   modifiers:
     - { stat: skill.bluff, value: 1, type: trait }
   ```

   A gift is a feature like any other. It can have hooks, too: [all of them](../authoring/reference.md).
4. A hero who is written out gets one with `background: background.smuggler`. A script or a dialogue can ask for the gift like for any feature.

## Check

```sh
pnpm validate
npx vitest run packages/rules-data/test/backgrounds.test.ts
pnpm dev       # open "The festival green", "Make the hero", page "Background"
```

## Pitfalls

- The backgrounds of the engine are examples and name no place. A game leaves them out with `without: [background.*]` and brings its own. With none at all the page is gone.
- They are not the backgrounds or traits of any rulebook. Say so if you take a text from the open rules.
- A background is chosen once and stays. What changes during the game is a feature that a story gives.
