# Add a merchant

Use this when somebody shall buy and sell, with prices of their own, or with goods that only turn up once something has happened.

## Files

| File | What you do there |
|---|---|
| `stories/<name>/*.yaml` | The merchant, and things that exist only in your story |
| the dialogue of the merchant | One option that opens the shop |
| `game.yaml`, under `settings`, or `stories/<name>/settings.yaml` | Prices for all merchants, only if yours differ from the rulebook |
| `stories/<name>/hooks.ts` | Only if the shelf needs code: [add-a-story-hook.md](add-a-story-hook.md) |

## Steps

1. Say who sells and what is on the shelf.

   <!-- story: tavern -->
   ```yaml
   id: merchant.apothecary
   summary: Sells what others are afraid to touch.
   character: character.apothecary
   asks: 1.1       # what they ask, as a share of what a thing is worth. 1 if you leave it out
   ratio: 0.4      # what they pay, as a share of what they ask. 0.5 if you leave it out
   stock:
     - { id: tonic, item: item.tonic, count: 5 }
     - { id: old-tonic, item: item.tonic, count: 1, price: 1 }
     - { id: river-water, item: item.river-water, when: { obtained: item.cellar-key } }
   articles:
     - { of: group.trinkets, price: 3, ratio: 0.9 }
     - { of: item.beer, refuses: Not in this house. }
   restock: { days: 3 }
   ---
   id: character.apothecary
   summary: Sells what others are afraid to touch, and has nothing else to say.
   name: The apothecary
   ---
   id: item.tonic
   summary: Tastes of roots.
   name: Tonic
   price: 5
   ---
   id: item.river-water
   summary: Water from the place where the key was lost.
   name: River water
   price: 2
   ```

   | Field | Meaning |
   |---|---|
   | `stock` | The shelf. Without `count` there is no end of it. `price` in gold replaces what the thing is worth |
   | `when` | Any [condition](../authoring/story.md) of a story, on an entry or an article |
   | `as` | What is special about this one, for things of the rules: `{ id: sword, item: item.longsword, as: { enhancement: 1 } }`, or `masterwork`, `properties` |
   | `articles` | Other terms for one item or a group, also for things the merchant only buys. `refuses` is what they say instead of buying |
   | `goods` | What the merchant pays for [trade goods](add-trade-goods.md), as a share of what they are worth. 1 if you leave it out |
   | `restock` | The shelves are full again after so much time |

2. Things of the rules, such as `item.longsword`, have a price already. A thing of your own needs one, like the tonic above, or nobody buys it. Keys and the like (`fits` on the item) are never bought.

3. Open the shop from a dialogue. `then` says where the conversation goes on once the window closes. A merchant whose character has no dialogue opens the shop at a click, without this step.

   ```yaml
   - id: trade
     text: What do you sell?
     summary: The player looks at what Hedda sells.
     effects: [{ start: trade, with: { merchant: merchant.innkeeper } }]
     then: { done: counter }
   ```

4. Other prices for every merchant of the story go into `settings.yaml`, or for the whole game under `settings` in `game.yaml`. The particular beats the general: settings, merchant, `articles` (the last one that fits), entry in the stock.

   ```yaml
   trade: { asks: 1, ratio: 0.3, goods: 1 }
   ```

5. Money outside of a shop: `{ do: earn, with: { gold: 50 } }`, `{ do: pay, with: { gold: 5 } }`, and the condition `{ fact: money, of: main, at-least: 5 }`. Deals can be asked for: `{ happened: bought, with: { item: item.horn-powder } }`, and `sold` in the same way.

6. In code, a deal is one thing: everything on the counter, both ways, or nothing. What the party sells pays for what it buys, and makes room for it.

   ```ts
   const offer = { buys: [{ key, entry, count: 2 }], sells: [{ key: mine, count: 1 }] }
   quote(world, deps, shop, offer)   // { get, give, after, weight, because }: the sums, and why not
   trade(world, deps, shop, offer)   // the new world, one event for each thing, and the price
   ```

   The player lays things on the counter (A one, X the whole stack), sees the price and the purse after it, and nothing changes hands before **Shake on it** (Y). What is “for sale” in the bag goes on the counter with one press: whatever the player has marked, and [trade goods](add-trade-goods.md) by themselves.

`stories/tavern/shop.yaml` is a complete example: beer once the rats are gone, for nothing once the house pays.

## Check

```sh
pnpm story stamp stories/<name>
pnpm story check stories/<name>     # no "no-price", no "pays-too-much"
pnpm dev                            # open the scene, press Play, talk to them
```

## Pitfalls

- `pays-too-much`: with a `ratio` above 1 one can sell a thing for more than it costs, again and again.
- `count` holds for the whole game, not for a visit. Without `restock` what is sold out stays so.
- What the party sells stays on the shelf, for the usual price. Merchants never run out of money.
- Items with `story: true` or `quest: true` cannot be sold: [make-a-quest-item.md](make-a-quest-item.md).
- Dead, gone or hostile merchants sell nothing. `preflight` with `on: trade` can forbid it for other reasons.
- Something a quest needs, on sale without end, gives the validator many more situations. Keep such things off the shelf, or `count` them.
