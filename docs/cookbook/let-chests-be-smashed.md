# Let chests be smashed, and say what survives it

Use this to set how risky it is to smash a locked chest, for the whole game, for one chest, or for a single thing in it. Smashing works without any of this: every locked chest can be struck, and each thing in it breaks with a chance of 35%.

## Files

| File | What you do there |
|---|---|
| `game.yaml`, under `settings`, or `stories/<name>/settings.yaml` | `breakage`, for all chests of the game |
| `scenes/<scene>.yaml` | `breakage` on a chest or on a thing in it, and `breaks` for how strong the chest is |

## Steps

1. For the whole game, as a share from 0 (nothing ever breaks) to 1 (nothing survives):

   ```yaml
   breakage: 0.5
   ```

2. For one chest, and for one thing in it. The closest one counts: the thing, then the chest, then the game.

   ```yaml
   - kind: chest
     key: strongbox
     at: [6, 3]
     state: locked
     dc: 25
     breakage: 0.6
     money: 40
     items:
       - { item: item.longsword, enhancement: 1, breakage: 0.1 }   # good steel
       - { item: item.potion-of-haste, breakage: 0.9 }             # thin glass
       - { item: item.dagger }                                     # 0.6, like the chest
   ```

3. How much the chest stands. Without a word it is the wooden one of the rulebook.

   ```yaml
   breaks: { hp: 60, hardness: 10 }   # iron
   breaks: false                      # nobody can, a key or a lockpick it has to be
   ```

4. What happens in the game:
   - A click on a locked chest offers **Smash it open**, beside picking the lock, and says how likely things break. It is never done without asking. With **Attack** (X), one click on the chest is enough.
   - Whoever strikes hardest does it. Every blow takes a round and hits. Damage counts as far as it is more than the hardness. If nobody gets through, they say so.
   - Each thing rolls once, when the chest gives way. What breaks leaves `item.debris`, called "Broken +1 Dagger". Nobody buys it, and **Take all** leaves it lying, because it has the tag `junk`.
   - Coins go in ten heaps, and each heap rolls with the chance of the chest.
   - Keys (`fits`) and everything the story needs never break.

5. A story hears of it as the event `object`:

   ```yaml
   when: { happened: object, with: { object: strongbox, state: broken } }
   ```

6. In code: `act(world, { do: 'use', who, object: 'strongbox', how: 'smash' }, deps)`. The event `smashed` says what was lost. `breakageOf(chest, settings, item)` is the chance, `strongest(world, deps)` the one to send.

## Check

```sh
npx vitest run packages/crpg/test/smash.test.ts apps/studio/test/goods.test.ts   # all green
pnpm story check <folder>                                                       # after a change to the settings
pnpm dev                                                                        # press Play, click on the chest
```

## Pitfalls

- A story that waits for `state: open` does not hear of a chest that was smashed. Let it listen for `broken` too, or say `breaks: false`.
- Two things in one chest that are the same in every way have the same chance: the first one that names a chance counts.
- Only locked chests can be smashed, not while a fight is going on, not with the key in the bag, and never the stash.
- The dice belong to the saved game. Loading and doing exactly the same again gives the same result.
