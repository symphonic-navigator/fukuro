# Add something that is only there to be sold

Use this for loot that is good for nothing but money: a pelt, a pound of saffron, a silver bowl. In the bag it lies with the **Goods**, it is for sale without a mark, and the next merchant is offered it with one press.

## Files

| File | What you do there |
|---|---|
| `content/items/<name>.yaml`, or an item in `stories/<name>/*.yaml` | The thing, with `goods: true` |
| `scenes/<scene>.yaml` | Where it is found: [add-loot.md](add-loot.md) |
| the merchant, or `trade` in the settings | `goods`, only if they shall pay less than all of it |

## Steps

1. Give the item `goods: true` and a price in gold. As content of a game:

   ```yaml
   id: item.silver-bowl
   name: Silver bowl
   text: Somebody has scratched the crest off, and not very well.
   slot: none
   goods: true
   price: 12
   weight: 1
   ```

   In a story the same field works: `{ id: item.fox-pelt, summary: Somebody will want it., name: Fox pelt, price: 4, goods: true }`. The engine brings `item.salt`, `item.pepper` and `item.saffron`. How to give it a picture: [draw-an-item.md](draw-an-item.md).

2. Put it somewhere: `loot: [{ item: item.saffron }]` on an enemy, or `items` in a chest.

3. Merchants pay all it is worth, as the rulebook says of trade goods, and never more. To change that:

   ```yaml
   goods: 0.8                                    # on the merchant
   trade: { goods: 0.8 }                         # in the settings, for all of them
   articles: [{ of: item.saffron, ratio: 0.5 }]  # on the merchant, for this one
   ```

   `ratio` on a merchant does not count for goods, `ratio` on an article does.

4. Nothing else. The player can say **Not for sale** to keep it, and the game remembers that for every further one. Nothing is sold before the player shakes on it.

## Check

```sh
pnpm validate                                        # goods without a price, or with `fits`, are faults
npx vitest run packages/crpg/test/goods.test.ts      # trade goods
pnpm dev                                             # find it, open the bag, turn to "Goods"
```

## Pitfalls

- Whatever a quest needs is never for sale, `goods` or not. It lies with the quest things.
- `tags: [junk]` is something else: pieces nobody buys, which **Take all** leaves lying.
- Something that can also be worn or used may be `goods` too. Then it lies with the goods and not with the weapons, so leave it out if the player should think about it.
