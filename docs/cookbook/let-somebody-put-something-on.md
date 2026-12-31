# Let somebody put something on in a conversation

Use this when a companion takes their old things back, a guard makes everybody wear a badge, or a priest hangs something around a neck: the party has it, and somebody wears it as soon as it has been said.

## Files

| File | What you do there |
|---|---|
| `stories/<name>/*.yaml` | The effect `equip`, and lines that ask for `wears`. No code is needed for this |
| `scripts/<name>.ts` of the game | Only if it has to be decided what they put on |

## Steps

1. Say it with the effect `equip`, one for each thing, on a node, an option, a reaction or a quest:

   ```yaml
   - id: free-again
     effects:
       - { do: join, with: { character: character.smith } }
       - { do: equip, with: { character: character.smith, item: item.smiths-hammer } }
       - { do: equip, with: { character: character.smith, item: item.smiths-apron } }
   ```

   - It takes the thing out of the bag, from the chest at home, or from whoever of the party wears it, in this order. What was in its place goes into the bag.
   - If the party does not have it, nothing happens. So half of the things works as well, and no condition is needed.
   - It has to be somebody of the party. If they join at the same moment, `join` comes first.
   - Without `character` it is whoever talks.

   If they shall not stand there with empty hands, whatever the party has brought, add `arm`: they take a weapon and a shield out of the bag, the best of each that they are trained with. It fills only a free hand, so after `equip` it is what they do without their own things. It never takes what somebody else wears or has in a weapon set.

   ```yaml
       - { do: arm, with: { character: character.smith } }
   ```

2. Let the lines ask how it came out. Effects of a node happen before its lines are said, so `wears` knows it already:

   ```yaml
     lines:
       - { id: my-hammer, text: "My hammer! Where did you find it?", when: { fact: wears, of: character.smith, includes: smiths-hammer } }
       - { id: let-us-go, text: "Let's go." }
   ```

   `wears` lists everything somebody has on, weapons in their hands included, without the `item.` in front. `{ held: item.smiths-hammer }` asks something else: whether anybody of the party has it, wherever.

3. If they get it only later, offer it as an answer, for as long as it makes sense:

   ```yaml
       - id: your-hammer
         text: "This is yours, I think."
         summary: The smith gets the hammer back.
         when: { all: [{ held: item.smiths-hammer }, { none: [{ fact: wears, of: character.smith, includes: smiths-hammer }] }] }
         unavailable: hide
         to: hammer-is-back
   ```

4. If something has to be decided that YAML cannot say, write a script. `at: 'reached'` runs when a node is reached, `at: 'chosen'` when an answer was picked. Both can do everything that effects can, and take parameters that the Studio shows as controls.

   <!-- from: apps/studio/test/other-game/scripts/dress-for-work.ts -->
   ```ts
     run({ game, params, effect }) {
       const missing = WORK.filter((it) => game.test({ held: it }) && !game.test({ fact: 'wears', of: 'main', includes: it.replace('item.', '') }))
       for (const item of missing.slice(0, params.most)) effect({ do: 'equip', with: { item } })
     },
   ```

   Name it where it shall run:

   <!-- from: apps/studio/test/other-game/stories/beginning/gatekeeper.yaml -->
   ```yaml
       hooks: [{ hook: dress-for-work, params: { most: 1 } }]
   ```

   `reads` lists what it asks for, `writes` what it changes, here `writes: ['equip']`. The check of the story follows a script by these lists. Whatever stands in neither of them is refused. More about it: [add-a-story-hook.md](add-a-story-hook.md), [write-a-script.md](write-a-script.md), [give-a-script-parameters.md](give-a-script-parameters.md).

## Check

```sh
pnpm story check <folder>
npx vitest run packages/crpg/test/story.test.ts packages/story/test/hook-questions.test.ts apps/studio/test/other-game.test.ts    # in the engine
```

## Pitfalls

- A thing that goes into no slot, such as a potion, cannot be put on. Then nothing happens, too.
- A script on a node runs each time the node is reached, also when the conversation comes back to it.
- The player may take everything off again. If a story needs it to stay on, that is another rule.
- An answer that asks for `held` and `wears` lies at the end of a long way, and the check of the story may search for many minutes until it finds one. Where a playthrough has picked it, nobody has to search: write one for each such answer, with `{ get: item.smiths-hammer }` before it.
- Somebody who joins only for a while, or who has gone home, is not in the party. Ask for `{ in-party: character.smith }` as well, or the effect is refused.
