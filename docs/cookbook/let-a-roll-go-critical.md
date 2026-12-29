# Let a roll go critical

Use this when a natural 20 in a dialogue should be better than a success, or a natural 1 worse than a failure.

Both are optional, each on its own. A check without them works as always: 20 and 1 are only a high and a low roll.

## Files

| File | What you do there |
|---|---|
| the `.yaml` with the dialogue | `critical-success` and `critical-failure` in the `check`, and the nodes they lead to |
| `playthroughs.yaml` | One playthrough for each, with `rolls: [20]` and `rolls: [1]` |
| `content/items`, `content/actions`, `content/spell-effects` of the game | Only for a new gift, such as a drink. In the engine: `packages/rules-data/content` |

## Steps

1. Write the two nodes into the `check`, beside `success` and `failure`, which are still needed:

   <!-- story: tavern -->
   ```yaml
   id: character.brewer
   summary: The brewer, who is proud of her beer and careful with her money.
   name: The brewer
   groups: [group.townsfolk]
   dialogue: dialogue.brewer
   ---
   id: dialogue.brewer
   summary: The player asks the brewer for a free beer.
   voice: character.brewer
   start: [{ to: thirsty }]
   nodes:
     - id: thirsty
       text: Thirsty?
       options:
         - id: ask-free-beer
           text: And poor.
           summary: The player asks for a free beer.
           check: { skill: diplomacy, dc: 12, success: one-beer, failure: small-beer, critical-success: finest-beer, critical-failure: no-beer }
         - { id: ask-again, text: "Still thirsty.", when: { happened: check, with: { check: ask-free-beer, critical: failure } }, unavailable: hide, to: no-beer }
         - { id: bye-brewer, text: Good evening., leave: true }
     - { id: one-beer, text: "One beer. For the smile.", effects: [{ give: item.beer }], to: end }
     - { id: small-beer, text: "A small one. Everybody gets that.", effects: [{ give: item.beer }], to: end }
     - { id: finest-beer, text: "Take two. The second one is not for sale.", effects: [{ give: item.beer, count: 2 }], to: end }
     - { id: no-beer, text: "Water is in the river.", to: end }
   ```

2. Know what changes with them:

   | You write | Then |
   |---|---|
   | `critical-success` | A natural 20 always succeeds, whatever the DC, and goes there |
   | `critical-failure` | A natural 1 always fails, whatever the bonus, and goes there |
   | only one of them | The other number stays an ordinary roll |

   The chance that the player sees counts this in. The die shows the 20 in gold before it falls, and the card beside it names what is possible.

3. Let somebody remember it. Later conditions can ask, no state is needed:

   ```yaml
   when: { happened: check, with: { check: ask-free-beer, critical: failure } }
   ```

   `critical` is `success` or `failure`. It is missing in the log if the roll was an ordinary one.

4. A gift that helps in a fight is an item with a `use`. This is a drink for one of the party, +2 on attack rolls for an hour:

   <!-- from: content/items/grandmothers-bitter.yaml -->
   ```yaml
   tags: [potion]
   use: action.liquid-courage
   useLevel: 1
   ```

   An item of your own can use the same action. Give it with `effects: [{ give: item.your-drink }]` in the node.

5. `pnpm story stamp <folder>`.

## Check

```sh
pnpm story check <folder>    # tries all four ways, and says if one gets stuck or is never reached
```

`stories/tavern` has both, in the option `haggle`, with the playthroughs `the-best-deal-of-the-year` and `the-worst-deal-of-the-year`.

## Pitfalls

- What follows goes into the `effects` of the nodes, not into those of the option: those happen in any case.
- One roll in twenty is a 20. Put something nice there, but nothing that a quest needs.
- A critical failure must not close a quest for good. The check finds that and says `stuck`.
- What somebody remembers multiplies the situations of a quest, if the quest asks for it. If the check says `not-proven`, let the critical failure cost something beside the quest.
- A check is tried once in the whole game. With `once: no` a player rolls until the 20 comes.
- A feature that turns a failed roll into a success also saves from a critical failure: then it was simply a success.
- Where the game has [another roll](help-with-a-roll.md), a natural 1 can be rolled again too. `again: false` in the check forbids it.
- With `dice: fixed`, loading does not help: the same check gives the same number again.
