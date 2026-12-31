# Goods and trade: loot, containers, the shared bag, money, merchants

*2026-12-26. Asked for by Chris: "loot, containers and the shared inventory", and a trading system. What he decided is marked **[Chris]**. Marked **(call)**: a decision made while writing this; change it if you disagree.*

## What we want

- Loot and money are always shared. **[Chris]**
- The size of the shared bag is the sum over everybody in the roster. **[Chris]**
- Loot is what lies on the ground, and what is in containers. The stash at home is a container too. **[Chris]**
- Every container has the same filters as the bag. Categories with nothing in them are grey. Sorting by price per item, price of the stack, name, category. **[Chris]**
- The designer sets the ratio between buying and selling price. A merchant can have another one, and a merchant can have another one for a single article. **[Chris]**
- Stock can depend on the state of the story, also through a script that runs before the shop opens. "Once the monster is beaten, the magic dealer sells powder of its horn." **[Chris]**

**Not now:** experience, resting, the roster, crafting, haggling by a skill check, merchants who run out of money.

**Would be a failure:** magic things that lose their magic in a chest; a second list with other filters somewhere; a merchant one can get rich on by selling the same thing back and forth.

## One thing, five faces

The bag, a chest, the stash, what a fallen enemy leaves, and what one has sold to a merchant are the same thing: a **container**. It has an id, money, and the items that lie `in` it. So one window with two sides serves them all, with one list, one set of filters and one way to move things.

| Container | Id | Comes from |
|---|---|---|
| The bag | `bag` | always there |
| The stash at home | `stash` | always there |
| A chest | `chest:<key>` | `kind: chest` in the `objects` of a scene. With `stash: true` it opens the stash |
| Somebody who has fallen | `body:<creature>` | a fight, or any other death |
| Things on the ground | `pile:<number>` | somebody who puts something down |
| What a merchant has bought | `merchant.<name>` | the first sale |

- Heroes of the party carry nothing by themselves. What they don't wear lies in the bag, and everybody of the party reaches it, also in a fight, for the usual cost of actions. **(call)** Monsters and bystanders keep what they carry.
- Money is one whole number of copper pieces per container. The money of the party is the money in the bag.
- The bag holds as many pounds as all members of the party can lift by the rulebook (heavy load, by Strength and size), the reserve included, the dead not. Worn things don't count. **(call)** If somebody leaves and the bag is too full, nothing falls out; one only cannot take more. `bag-limit: false` in the settings of a story switches it off. Effects of a story always find room, so that no quest gets stuck.
- Items have a weight. Without it they weigh nothing.

## Loot

After a won fight, everything fallen enemies wore and carried lies with them. What the party threw is back in its bag; other things on the ground join the closest body. A body stays, and says how things stand: *full* (a bright mark), *empty* (there never was anything), or *looted* (the party has been through it). **[Chris]** A story hears of a search once per body, as the event `looted`. Natural weapons are no items. A creature in a scene can have `money`, and `loot`: things it has with it, but does not use. A click walks there and opens everything within two squares as one list, with "Take all".

Arenas that begin with a fight stay as they are: nobody walks there, so there is nothing to pick up. **(call)**

## What things are worth

By the rulebook: the price of the item, +300 gp for a masterwork weapon and +150 for armor. Enhancement and properties count together, squared: × 2000 gp for weapons, × 1000 for armor and shields. A property says how much it counts with `worth`. An item without a price is worth nothing, and nobody buys it.

## Trade

A merchant is a definition of the story, because its stock asks for the state of the story:

```yaml
id: merchant.apothecary
summary: Sells what others are afraid to touch.
character: character.apothecary
ratio: 0.4
stock:
  - { id: potion, item: item.potion-of-cure-light-wounds, count: 5 }
  - { id: horn-powder, item: item.horn-powder, count: 3, price: 120, when: { fate: character.monster, is: dead } }
articles:
  - { of: group.herbs, ratio: 0.9 }
  - { of: item.holy-symbol, refuses: Not in this house. }
hooks: [{ hook: rare-goods }]
```

- **Asks** is the factor on the worth when the party buys (1 by default). **Ratio** is what the merchant pays, as a share of what the same merchant would ask (0.5 by default, as in the rulebook).
- From the general to the particular, and the last word counts: `trade:` in the settings of the story, the merchant, `articles` of the merchant (one item or a group), the entry in the stock. **[Chris]**, the order of the two in the middle is a **(call)**.
- Every entry and article can have a `when`, with the conditions stories have anyway. A hook at `stock` sees the state, and can offer, withdraw and price things. It runs each time the shop opens, and after each deal. It changes nothing: whoever wants to remember something uses a reaction or the event `bought`.
- `count` is how many there are in the whole game; without it there is no end. `restock: { days: 3 }` on the merchant fills the shelves again.
- Magic things: `as: { enhancement: 1 }` in an entry goes to the game as it is.
- What the party has sold stays on the shelf and can be bought back. The last deals can be undone until the shop closes. **(call)**
- Merchants always have enough money. **(call)**
- Items of the story marked `story: true` cannot be sold or left lying around.
- What belongs to a thing in the world, such as a key, is used at one click, is used up by that, and cannot be sold. **[Chris, 2026-12-27]** `fits: many` keeps it, for master keys. **(call)** A key whose lock was opened in another way is not carried on either. **(call)** One that is found only after that stays out of the bag, and the player is told. **[Chris, 2026-12-31]**
- A dialogue opens the shop with `{ start: trade, with: { merchant: merchant.apothecary } }`. Whoever has a shop and no dialogue opens it when one talks to them. `preflight` with `on: trade` can forbid it.
- Stories pay with `{ do: earn, with: { gold: 50 } }` and `{ do: pay, with: { gold: 5 } }`, and ask with `{ fact: money, of: main, at-least: 5 }`.

## The windows, second round

*2026-12-28. **[Chris]** wanted several things at once, everything within reach of the controller, and a deal that is prepared first and closed once. He approved the draft of these windows the same day.*

- One grammar for bag, chest and shop: A is this one, X this one as well, Y all of it together, B one step back.
- Nothing is bought or sold piece by piece. Both sides lay things on a counter; the sum, the purse afterwards and the weight are visible all the time. The deal is all or nothing, what is sold counts first, and it can be taken back until the shop closes. **[Chris]** Whoever leaves with things on the counter is asked.
- Taking all includes the money. **[Chris]** It works from the road, without a window. **(call)**
- "For sale" is a mark on a stack in the bag, kept in the saved game. A merchant is shown all of it with one press. **(call)**
- Goods are a kind of their own: what the next merchant is offered. Items that are only there to be sold (`goods: true`) belong to it by themselves. **[Chris, 2026-12-30]** What the player has marked shows there and with its own kind. The player can keep trade goods too, and the game remembers it. Merchants pay the full worth for them, as in the rulebook, unless `goods` says otherwise. **(call)**
- Later: the game finds other things the player would sell anyway, such as simple weapons or broken things. **[Chris, 2026-12-30]** Not built.
- The green arrow means: every number that changes gets better for this hero. If one gets worse, there is no arrow. **(call)**
- Both sides share the kind and the order. Other kinds stay in their place and go dim, so that nothing jumps. **(call)**

## Where it lives

| Package | What |
|---|---|
| `rules` | Containers and money in the state, weight, `carry`, worth. Knows no merchant |
| `story` | The kind `merchant`, the hook `stock`, and `shop()`: what is on the shelf right now, and by which numbers. Knows no price of anything |
| `crpg` | `goods.ts`: stacks, categories, sorting, moving, buying, selling. Chests and piles in the running world |
| `studio` | The window |

## Saved games

Format 4 of the rules. Whatever heroes of the party carried lies in the bag. The stash of older saves was a list of names; its items become real ones.
