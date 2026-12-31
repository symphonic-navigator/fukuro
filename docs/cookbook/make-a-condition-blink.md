# Make a condition blink

Use this when a condition is so bad that players must not miss it, or when one blinks that should not.

A serious condition is seen in three places: its symbol at the portrait blinks, its name stands over the figure during a fight, and it is called out in red when it comes. On enemies the name stands still, in gold: there it is good news.

## Files

| File | What to do there |
|---|---|
| The condition, in `content/conditions` | `serious: true` or `serious: false`, if the default is wrong |

## Steps

1. Look whether you have to do anything. A condition is serious by itself if its `rules` take away the chance to act (`can-act: false`), sight (`blind`) or control (`control`), or make somebody `helpless` or `prone`.
2. If it is bad for another reason, say so:

   <!-- from: packages/rules-data/content/conditions/injured.yaml -->
   ```yaml
   kind: condition
   serious: true
   ```

3. If it should stay quiet in your game, bring the condition with `serious: false` in the content of the game: [change-what-the-engine-brings.md](change-what-the-engine-brings.md).

## Check

- `npx vitest run packages/crpg/test/lasting.test.ts apps/studio/test/serious.test.ts` passes.
- `pnpm dev`, start a fight, and let somebody get the condition.

## Pitfalls

- If everything blinks, nothing does. A penalty of 2 is not serious.
- Give it a `glyph`: without one a star blinks at the portrait. [add-a-symbol.md](add-a-symbol.md)
- Whoever has asked their system for less motion sees it bright red and still. Do not say anything through the blinking alone.
