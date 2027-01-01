# Add a chest, or loot on somebody

Use this when there shall be something to take: a chest, money and things on an enemy, or the stash of the party at home.

## Files

| File | What you do there |
|---|---|
| `scenes/<scene>.yaml` | `objects` for chests, `money` and `loot` on creatures |
| your quest | Only if it waits until somebody has been searched |

## Steps

1. A chest is an object of the scene. Its key has to be free.

   <!-- from: scenes/old-watchtower.yaml -->
   ```yaml
   - kind: chest
     key: war-chest
     name: War chest
     at: [14.5, 20.5]
     money: 145
   ```

   Its things stand in `items`, in the way equipment is written: `[{ item: item.longsword, enhancement: 1 }, { item: item.potion-of-haste }]`. `turn` in degrees, `height` in feet, `state: locked` with `dc` works as with [doors](add-a-door-or-lever.md), and `key-item` is [the key](use-an-item-on-a-thing.md). A locked chest can also be [smashed](let-chests-be-smashed.md).

   Once somebody has opened it, it stands there with its lid up, also in saved games. `state: open` has it open from the beginning. An own model for `asset` needs a part that swings: [draw-a-floor-or-stairs.md](draw-a-floor-or-stairs.md).

   `hidden: <key of a secret>` keeps it out of sight until the heroes [find that](hide-something.md).

2. `stash: true` on a chest opens what the party has at home. All such chests are the same one, in every scene.

   ```yaml
   - { kind: chest, key: home, name: Our chest, at: [2, 10], stash: true }
   ```

3. Enemies leave what they wear and wield. `loot` is what they have with them and don't use, `money` is in gold:

   ```yaml
   - { key: g1, monster: creature.goblin, at: [9, 17], money: 3, loot: [{ item: item.potion-of-cure-light-wounds }] }
   ```

   When the words at the end of a fight are gone, a message says what lies there: "Left behind: 3 gp and Potion of Cure Light Wounds". What the story asks for comes first, then what is worth most. Things with the tag `junk` are not in it.

   In a game with this in `game.yaml` the loot opens by itself instead, as one list of what everybody just beaten had with them. It waits until the words about the victory are gone, and a conversation that goes on after the fight waits until the window is closed. If nobody had anything, no window opens, and what the player leaves there stays with the fallen:

   ```yaml
   settings:
     loot: { opens-after-a-fight: true, together: 30 }
   ```

   Whoever has fallen lies there with a mark, dead or only unconscious, also characters of the story. If an unconscious character comes round, they take back what the party has left them. A bag: there is something to get. **empty**: there never was anything. **looted**: the party has been through it. One click opens everything in sight within ten feet as one list; `loot: { together: 30 }` in the settings of the game says how far. Chests always open one by one. Money lies in it as the first tile, and Y takes all of it, money included. On the road Y does the same without opening anything (with the mouse, **Take all** in the mark, or Y while the pointer is on it); the window opens only if something did not fit. Locked chests and the stash have to be opened.

   An item of the story can lie with an enemy too, such as the key of a jailer. Write it into `loot` in the scene, and tell the proof of the quests where it comes from: `sources: [{ where: on the jailer, when: { fate: character.jailer, is: dead } }]` on the item. A playthrough gets it with `{ get: item.jailers-key }`. Then no conversation gives it away a second time.

   Somebody who is beaten without a fight, by a trick or in a [sequence](show-a-sequence.md), leaves everything with this effect, and the party finds it in the same way. It has to come before they depart:

   ```yaml
   effects: [{ do: leave-behind, with: { character: character.thief } }, { fate: character.thief, becomes: departed }]
   ```

4. A story hears of it once per body, with the character, or the key of a creature the story does not know:

   ```yaml
   when: { happened: looted, with: { who: character.thief } }
   ```

5. In code: `takeAll(world, deps, ['chest:war-chest'])`, `moveItems(world, deps, 'bag', ids)`, `lootState(world, 'body:goblin-1')`. Containers are `bag`, `notes` ([what there is to read](add-something-to-read.md)), `stash`, `chest:<key>`, `body:<creature>`, `pile:<number>` and `merchant.<name>`. They all live in `game.containers`, and an item in one of them is `{ at: 'in', container }`. `forSale(world, deps, keys, on)` marks stacks of the bag for the next merchant, or takes the mark away, and `isForSale(world, deps, stack)` asks for it. The marks are `world.sale` and go with the last thing of the stack. [Trade goods](add-trade-goods.md) need no mark; those the player wants to keep are `world.kept`.

## Check

```sh
npx vitest run packages/crpg/test/goods.test.ts apps/studio/test/goods.test.ts   # all green
npx vitest run apps/studio/test/story.test.ts                                   # scenes and stories fit together
pnpm dev                                                                       # open the scene, press Play
```

## Pitfalls

- Whoever holds Alt reads the name of every chest and door the party has been able to see. So give each a `name`, and `hidden` to those nobody shall know of yet.
- `prop.chest` among the `props` is furniture. What opens is an entry in `objects`.
- A chest is filled once. A new `items` list changes nothing in a saved game that has seen the chest.
- The bag carries what the whole party can lift. What does not fit stays where it is. `bag-limit: false` in the settings of a story switches that off.
- Scenes that begin with a fight have nobody who walks around afterwards, so nothing is picked up there.
- The Studio shows chests but has no button to place them yet. Write them into the file.
