# Make something a quest item

Use this for whatever a quest needs: a letter, a key to the next place, a ham. In the bag, a chest and a shop it has a mark, and in the filters it lies under **Quest**. It does not leave the party: nobody can sell it, put it down, leave it in a chest or smash it. If a companion wears it and leaves, it stays.

## Files

| File | What you do there |
|---|---|
| `stories/<name>/*.yaml` | The item, with `story: true` or `quest` |
| `content/items/<name>.yaml` | The same with `quest`, if the item stands there |

## Steps

1. If the item stands only in the story, say it there:

   <!-- story: tavern -->
   ```yaml
   id: item.torn-map
   summary: Half of it is missing.
   name: Torn map
   story: true
   ```

2. If it has a file in `content/items`, because it has a text, weight or use of its own, say it there. The story takes it over:

   ```yaml
   id: item.torn-map
   name: Torn map
   text: Half of it is missing.
   slot: none
   quest: true
   ```

3. Choose how much the player may do with it:

   | You write | Mark and filter | Can be sold and lost |
   |---|---|---|
   | nothing | no | yes |
   | `quest: true`, or `story: true` in a story | yes | no |
   | `quest: may-go` | yes | yes |
   | `story: true` with `quest: false`, in a story | no | no |

4. With `may-go` the quest has to have an answer for whoever has sold it. The check finds out: [close-a-quest.md](close-a-quest.md).

## Check

```sh
pnpm validate
pnpm story check <folder>
npx vitest run packages/crpg/test/goods.test.ts apps/studio/test/goods.test.ts
pnpm dev                       # get it, open the bag (I), turn to "Quest"
```

## Pitfalls

- An effect of the story, or a lock with `key-item`, can still take it. That is what it is there for.
- The stash at home takes it: from there it can always be fetched.
- A key with `fits` is not a quest item by itself. No merchant buys it, but it can be put down. Give it `quest: true` if a quest goes on behind the door.
- A picture of its own: [draw-an-item.md](draw-an-item.md).
