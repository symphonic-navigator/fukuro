# Find out why

Use this when an option is missing, a flag is set and nobody knows by whom, a quest does not go on, or the validator complains.

## Files

| File | What you do there |
|---|---|
| none | You only ask |

## Steps

1. Start from the question.

   | Question | Ask |
   |---|---|
   | Who changes this state, item or quest, and who asks for it? | `pnpm story why state.innkeeper-rapport <folder>` |
   | Why is this option not there? | `pnpm story talk character.innkeeper <folder>`, then type `why` |
   | What happens in this order? | Write a playthrough, then `pnpm story play its-name <folder>` |
   | Can this ever happen? | `pnpm story check <folder>`: `never-reached` names nodes, options and reactions that no way leads to |
   | How does the quest get stuck? | `pnpm story check <folder>`: the steps under `stuck` are a playthrough |

2. `why` works for everything with an ID: states, characters, items, quests, options, objectives and nodes. It prints the definition, then file and line of everything that changes it, and of everything that asks.

3. In a playthrough, look at a moment in the middle with `expect`:

   <!-- story: tavern -->
   ```yaml
   id: playthrough.how-rapport-moves
   summary: One joke costs one point of rapport, an excuse is only possible after more.
   do:
     - { talk: character.innkeeper, choose: [mock-beer, continue, good-night] }
     - { expect: [{ state: state.innkeeper-rapport, of: main, is: -1 }] }
     - { talk: character.innkeeper, choose: [mock-beer, continue, good-night] }
     - { talk: character.innkeeper, choose: [apologize, good-night] }
   expect: [{ state: state.innkeeper-rapport, of: main, is: 0 }]
   ```

   What did not come out as expected is explained part by part, with ✓ and ✗ and the values.

4. In code, `story.why(talk)` gives the same for the options at a moment, and `game.story.log` holds everything that ever happened, in order.

## Check

```sh
pnpm story play how-rapport-moves <folder>     # ends with "✓ as expected"
```

## Pitfalls

- An option that is `spent` was picked already. Options with a check can be picked once ever, unless `once: no`.
- A change inside of a conversation is not real before it ends. Outside, the old value is still there.
- Add `--json` to `check` if a program reads it.
