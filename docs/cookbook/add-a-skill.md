# Add a skill

Use this when a game needs a skill of its own, or wants fewer or other skills than the 35 of the rulebook.

## Files

| File | What you do there |
|---|---|
| `packages/rules-data/content/skills/<name>.yaml` | The skill, if every game should have it |
| the content pack of your game | The skill, if only your game has it. Also: which skills to drop, merge or replace |
| `packages/rules-data/content/classes/*.yaml` | Add the name to `skills:` of every class that is good at it |
| `packages/rules-data/src/handlers/general.ts` | Only if the skill does something that no handler in the [reference](../authoring/reference.md) can do |
| `packages/rules-data/test/skills.test.ts` | A test. For a new shared skill also the number of skills |

## Steps

1. Write the skill. `pnpm new skill "Dreaming"` makes the file.

   ```yaml
   id: skill.dreaming
   name: Dreaming
   text: Walk into the dreams of others. Getting out again is the hard part.
   ability: wis        # leave it out for a skill without an ability
   armor: false        # true: the armor check penalty counts
   untrained: false    # true: everyone may try; a number: up to this DC
   passive: shown      # hidden: players don't see the rolls made in passing
   studies: [fey]      # heroes recognise creatures of these types with it
   tags: [talking]     # it wins people over: with "who-rolls: by-skill" whoever talks rolls for it
   ```

2. Everywhere else the skill is called `dreaming`, without `skill.`: in the `skills` of classes, heroes and monsters, and in the command `check`. Only as a stat (`stat: skill.dreaming`) and as a tag (`tag: skill.dreaming`) it keeps the full name. A bonus from a feature:

   ```yaml
   id: feature.light-sleeper
   name: Light Sleeper
   text: +2 on Dreaming.
   kind: feat
   modifiers: [{ stat: skill.dreaming, value: 2 }]
   ```

3. If the skill does more than succeed or fail, give it code. It runs at `check.before` (change `dc`, add to `bonus`, set `automatic`) and at `check.after` (change `success`, or let something happen). Look for a fitting handler in the reference first. Otherwise write one:

   <!-- from: packages/rules-data/test/cookbook/add-a-skill.test.ts -->
   ```ts
   const failingHurts = defineHandler({
     name: 'failing-hurts', on: 'check.after',
     doc: 'Whoever fails the check by this much or more gets a condition.',
     params: z.strictObject({ by: z.number().int().default(5), feature: FeatureId, duration: Lasting }),
     run(ctx, event) {
       if (event.success || event.total > event.dc - ctx.params.by) return
       ctx.applyFeature(ctx.self, ctx.params.feature, { source: ctx.self, duration: ctx.params.duration })
     },
   })
   ```

   and name it in the skill, under `on:`. It then runs for everyone who uses this skill.

   <!-- from: packages/rules-data/test/cookbook/add-a-skill.test.ts -->
   ```ts
   const dreaming = {
     id: 'skill.dreaming', name: 'Dreaming', text: 'Walk into the dreams of others. Getting out again is the hard part.', ability: 'wis', untrained: false,
     on: { 'check.after': { handler: 'failing-hurts', params: { feature: 'feature.dazed', duration: { rounds: 1 } } } },
   }
   ```

4. If only one game should have the skill, or it should have fewer skills, write a pack. `without` drops skills, `replaces` merges them. To say one anew, define the same id again. To change single things of it: [change-what-the-engine-brings.md](change-what-the-engine-brings.md). In a game the same lies in files: `without:` in `game.yaml`, and `content/skills`.

   <!-- from: packages/rules-data/test/cookbook/add-a-skill.test.ts -->
   ```ts
   const myGame: ContentPack = {
     name: 'my-game',
     without: ['skill.appraise', 'skill.profession'],
     definitions: [
       { data: dreaming },
       { data: { id: 'skill.athletics', name: 'Athletics', ability: 'str', armor: true, replaces: ['skill.climb', 'skill.swim'] } },
     ],
     handlers: [failingHurts],
   }
   const content = rulesContent(loadDefinitions(), myGame)
   ```

   Nothing else has to change. Ranks, class skills and bonuses of a merged skill count for the new one, and a check with "climb" becomes one with Athletics. [`condensed.ts`](../../packages/rules-data/src/condensed.ts) is a complete list of ten skills made this way: `rulesContent(definitions, CONDENSED_SKILLS)`.

5. Write a test. Copy [the example of this recipe](../../packages/rules-data/test/cookbook/add-a-skill.test.ts) and take the numbers from the rules, not from the code.

## Check

```sh
pnpm validate                        # "… definitions, all fine."
pnpm explain skill.dreaming          # what it is and who names it
npx vitest run packages/rules-data   # all green
pnpm reference                       # only after a new handler
```

In the Studio the new skill is on every sheet under Numbers, Skills.

## Pitfalls

- A skill has no memory. Its code must not write to `ctx.instance.state`; that throws. Let it apply a feature that has a `state`.
- A natural 20 is no automatic success with skills, and a 1 no automatic failure.
- `without` only drops what an earlier pack has defined.
- A skill that takes the place of Bluff, Diplomacy or Intimidate needs `tags: [talking]` of its own.
- Code of a skill that is merged into another one no longer runs. Give the new skill its own `on:`.
- `ctx.skillCheck()` with a dropped skill just fails, without a roll. Ask `ctx.content.skill('name')` first if your handler should do something else then.
