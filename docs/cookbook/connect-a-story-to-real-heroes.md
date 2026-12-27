# Connect a story to real heroes

Use this when the skills, classes and bags of the rules engine should count in dialogues and quests: the hero's own Diplomacy decides, and a letter from a quest lies in their backpack.

## Files

| File | What you do there |
|---|---|
| `<story>/settings.yaml` | `host: ./host.ts` in place of `vocabulary` and `casts` |
| `<story>/host.ts` | Builds the rules, the host and the parties that the validator plays with |
| your game | `storyHost()`, `storyWorld()`, and `afterFight()` after a fight |
| nothing in `packages/story/src` or `packages/rules/src` | |

Complete ones are `packages/crpg/examples/tollgate` (small) and `packages/crpg/examples/lighthouse`.

## Steps

1. Write `host.ts`. Items of the story become items of the rules, and the other way round, so nothing has to be described twice.

   <!-- from: packages/crpg/examples/tollgate/host.ts -->
   ```ts
   export const rules = rulesContent(loadDefinitions(), storyItems(loadFolder(fileURLToPath(new URL('.', import.meta.url))), loadRules()))
   export const host = storyHost(rules)
   /** The story may give away whatever the rules have. */
   export const definitions = itemsForStory(rules)
   ```

2. Make the parties. `creatures` says which creature of the rules a character is. Whoever has none can talk, but has no sheet and cannot fight. `addMonster()` takes creatures of the rules, `addHero()` any person: `hero('rogue', 1)` is a ready-made one, and `side: 'bystanders'` keeps them out of the party's fights. To give somebody other skills: `{ ...hero('wizard', 3), skills: { 'knowledge-engineering': 3 } }`, in ranks.

   <!-- from: packages/crpg/examples/tollgate/host.ts -->
   ```ts
   return storyWorld(state, { creatures: { 'character.warden': result }, here: ['character.warden'] })
   ```

3. Write the content as always. `skill:` takes every skill of the rules without `skill.`. `pnpm story list words <story>` shows the facts:

   | Condition | |
   |---|---|
   | `{ fact: class, of: anyone, includes: rogue }` | somebody in the party is a rogue. Archetypes count, too |
   | `{ fact: level, of: main, at-least: 5 }` | |
   | `{ fact: ancestry, of: speaker, is: dwarf }` | also `alignment` and `type` |
   | `{ fact: trained, of: anyone, includes: knowledge-engineering }` | somebody has a rank in it |
   | `{ fact: pronoun, of: main, is: she }` | she, he or they. `pronoun` in the hero says it; without it: they |
   | `{ fact: path, of: speaker, includes: … }` | a mythic path |
   | `{ fact: feature, of: speaker, includes: … }` | a feat, a class feature, a spell at work, a condition |
   | `{ fact: heaven-and-hell, of: speaker, at-least: 40 }` | where they lean to: [add-a-leaning.md](add-a-leaning.md) |

   <!-- from: packages/crpg/examples/tollgate/tollgate.yaml -->
   ```yaml
   when: { fact: class, of: anyone, includes: rogue }
   ```

4. Add words of your own game. `w` is the `World` of the rules, so everything that a handler can do works here.

   <!-- from: packages/crpg/test/story.test.ts -->
   ```ts
   const host = storyHost(rules, {
     facts: { wounded: { kind: 'flag', doc: 'Below half of the hit points.', read: (w, who) => w.hp(who) * 2 < w.stat(who, 'hp').total } },
     effects: { bless: { params: {}, doc: 'A blessing until the next rest.', run: (w, params, who) => { if (who) w.applyFeature(who, 'feature.bless', { source: who, ends: [{ on: 'rest' }] }) } } },
   })
   ```

5. In the game, keep `{ story, world }` together. The game of the rules is `game.world.game`; there is no second one. After a dialogue has started a fight, let the rules fight it and tell the story:

   <!-- from: packages/crpg/test/story.test.ts -->
   ```ts
   const after = afterFight(game.world, fought, rules)
   ```
   <!-- from: packages/crpg/test/story.test.ts -->
   ```ts
   const reported = story.report(game, after)
   ```

   Then `story.resume(reported.game)` goes on with the conversation, if one was interrupted. Whatever else changes the world goes through `story.report(game, { world, events })` as well, for example when the heroes find something.

## Check

```sh
pnpm typecheck
pnpm story check <story>          # proven for every cast
npx vitest run packages/crpg/test/story.test.ts
```

## Pitfalls

- Do not keep a copy of the game of the rules beside the story. Every commit returns a new one in `game.world.game`.
- Features see the tag `dialogue` in every check of a conversation, and `target` is whoever is on the other side.
- A feature may ask something before or after a roll. Then `story.choose()` returns `question`; go on with `story.answer()`.
- The dice of a conversation are its own as long as the setting `dice` is `fixed`. Those of the fights do not move.
- The chance shown does not know what a feature does only at the moment of the roll.
- The rules do not know money yet. Use a state with `owner: party`, as the lighthouse does.
- "never-reached" often means that none of your parties can do it. An option that asks for training needs a cast with training.
