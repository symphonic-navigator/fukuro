# Change what a night does

Use this when a curse, an item, a class or your game shall give back less in a night, or more, or do something before or after it. Without it one night heals everything.

## Files

| File | What you do there |
|---|---|
| a YAML file with features | `on: rest.before`, or `on: rest` for the morning |
| `stories/<name>/host.ts` | Code for everybody: `night` in the words of the host |
| `game.yaml`, under `settings`, or `stories/<name>/settings.yaml` | `night: rulebook`, if nights shall heal as in the rulebook |

## Steps

1. For one character, write a feature. Before every night there is a plan for each sleeper; `change-night` changes it.

   ```yaml
   id: feature.bad-dreams
   name: Bad dreams
   kind: condition
   tags: [lasting]
   on:
     rest.before: { handler: change-night, params: { heals: 0.5, spells: false } }
   ```

   | Param | Meaning |
   |---|---|
   | `heals` | The share of the hit points that come back |
   | `keeps` | Features that stay although they would be gone |
   | `ends` | Features that go although they would stay |
   | `spells`, `uses` | `false`: no spells, or no daily uses |

   A condition is gone after a night. The tag `lasting` keeps it, as above.

2. For something in the morning, listen to `rest`. It comes after the healing, with `who`.

3. For more, write a handler. The plan is the event: `hp` (points that come back), `ability`, `levels`, `ends`, `spells`, `uses`. This is the whole of `change-night`:

   <!-- from: packages/rules-data/src/handlers/general.ts -->
   ```ts
   run(ctx, night) {
     const { heals, keeps, ends, spells, uses } = ctx.params
     night.hp = Math.floor(night.hp * heals)
     night.ends = [...night.ends.filter((f) => !keeps.includes(f)), ...ends]
     if (!spells) night.spells = false
     if (!uses) night.uses = false
   },
   ```

4. For everybody at once, give the host two functions. `before` gets the plan, `after` comes when it is done. `w` is the `World` of the rules.

   <!-- from: packages/crpg/test/camp.test.ts -->
   ```ts
   const story = openStory(content, { definitions: [], words: { night: {
     before: (_, who, night) => { if (who === id('pell')) night.hp = 2 },
     after: (w, who) => { if (who === id('brana')) w.temporaryHp(who, 4) },
   } } })
   ```

   A host made with `sceneHost` takes them as `words: { night: { before, after } }`. The Studio needs them in the `words.ts` of the story too, as with all words.

5. For the night of the rulebook (1 hit point per level, conditions stay) write `night: rulebook` under `settings` in `game.yaml`, or into the `settings.yaml` of one story.

## Check

- `pnpm validate` finds nothing.
- `npx vitest run packages/rules/test/rest.test.ts packages/rules-data/test/handlers.test.ts` passes.
- In the Studio, rest with N: the morning says what everybody got back, and what is left.

## Pitfalls

- `rest.before` changes the plan, not the creature. What you change on the creature there is healed right after.
- The order of several features is their order on the creature. Two that halve make a quarter.
- In a night that is cut short the plan has only a share of everything, and `rest` does not come: it is not the morning.
- The dead sleep on. A night has no plan for them.
