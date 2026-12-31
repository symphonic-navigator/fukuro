# Let a key open something, or an item be put to a thing

Use this when something in the world waits for one item: a key for a chest, a ruby for the eye of a statue, a crank for a winch. Whoever has it uses it with one click, and it is used up by that. Nobody carries old keys around for twenty levels.

## Files

| File | What you do there |
|---|---|
| `packages/rules-data/content/items/<name>.yaml` | The item. In a game: `content/items`, or among the items of a story |
| `scenes/<scene>.yaml` | `key-item` or `with-item` on an entry in `objects`, and the item as `loot` on somebody or in a chest |
| your story | Only if it shall hear of it |

## Steps

1. The item. `fits: one` means that it is made for one thing in the world. The engine has `item.brass-key` as an example.

   ```yaml
   id: item.crypt-key
   name: Crypt Key
   text: Black iron, and colder than it should be.
   slot: none
   fits: one
   ```

   | `fits` | Once it is used | Merchants |
   |---|---|---|
   | `one` | gone | do not buy it, whatever price it has |
   | `many` | stays, for the next lock | do not buy it, whatever price it has |
   | not there | gone | buy it if it has a price: a ruby, a flask of oil |

   In a story the same field stands on the item, beside `name` and `summary`. `story: true` goes together with it: the lock may use up such a key.

2. A key: `key-item` on a door, a trapdoor or a chest with `state: locked`. With `dc` the lock can be picked as well.

   <!-- from: scenes/old-watchtower.yaml -->
   ```yaml
   - { kind: chest, key: tool-box, name: Tool box, at: [16.8, 8.6], turn: 90, state: locked, key-item: item.brass-key, items: [{ item: item.light-hammer }, { item: item.handaxe }], money: 0.7 }
   ```

3. Somebody has it, or it lies somewhere.

   <!-- from: scenes/old-watchtower.yaml -->
   ```yaml
   - { key: g2, monster: creature.goblin, at: [8, 20], money: 1.6, loot: [{ item: item.brass-key }] }
   ```

4. Anything else: `with-item`, on any kind of object. For something that only waits, take a `device`.

   ```yaml
   - kind: device
     key: statue
     name: Statue with one eye
     asset: prop.rock
     at: [8, 10]
     with-item:
       item: item.ruby
       words: Put the ruby in          # what players read
       without: An eye is missing      # what they read as long as they don't have it
       does: [{ set: crypt, to: open }] # as with levers
   ```

   It waits until everything in `does` is so, and then asks for nothing any more. Without `does` nothing changes in the scene, and the story hears of it each time.

5. A story hears of it as the event `used-item`. `gone` says whether the item was used up.

   ```yaml
   when: { happened: used-item, with: { object: statue, item: item.ruby } }
   ```

6. In code: `act(world, { do: 'use', who, object: 'box', how: 'unlock' }, deps)`, and `how: 'put'` for `with-item`. `usesOf(world, scene, 'box')` has them only while the party has the item.

   <!-- from: packages/crpg/test/links.test.ts -->
   ```ts
    expect(t.order({ do: 'use', who: t.mira, object: 'statue', how: 'put' })).toBeNull()
    expect(t.world.objects['crypt']).toBe('open')
   ```

## Check

```sh
npx vitest run packages/crpg/test/links.test.ts apps/studio/test/goods.test.ts   # all green
pnpm validate                                     # no unknown-item, key-for-sale or key-for-two
pnpm dev                                          # take the item, click on the thing: the bag has it no more
```

## Pitfalls

- A key for several locks needs `fits: many`. With `fits: one` the first lock uses it up. The check says `key-for-two`; that is fine if the party finds as many keys as there are locks.
- If somebody picks the lock, or a lever opens it, a key with `fits: one` goes too, unless another thing in the same scene still waits for it. An item without `fits` is never taken away like that.
- A key with `fits: one` that turns up when its lock is open already does not go into the bag. The player reads **Found, but of no use any more**, with its name. The story hears that the party got it (`obtained`), and that it is gone. All scenes of the game count: as long as one lock for it is still shut somewhere, also where nobody has been yet, the party keeps it.
- It is kept all the same if no lock names it as its `key-item` (only the story uses it), if the lock was not `locked` at the beginning, or if somebody has paid a merchant for it. In a conversation it goes when that is over.
- If a story opens the lock with `set-object`, the key stays until the party touches the thing.
- A lock that a story locks again does not open with a key that is used up. Give it `fits: many`, or a `dc`.
- Doors on the way open by themselves with the key, and use it up.
- Nothing is put to a thing during a fight.
