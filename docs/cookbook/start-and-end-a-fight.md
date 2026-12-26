# Start a fight, let others join, and end it

Use this in code that begins fights, and in stories that have to know how one ended.

## Files

| File | What you do there |
|---|---|
| your code | `beginFight`, `fightRound`, `endFight` from `@fukuro/crpg` |
| your dialogue or quest | The outcomes `won`, `lost`, `fled`, `parted` |

## Steps

1. Begin it. Everybody who is close or belongs to them takes part. `first` strikes before all others, `unaware` misses the surprise round.

   <!-- from: apps/studio/test/nightwatch.test.ts -->
   ```ts
     const begun = beginFight(t.world, [t.ids['r2']!], deps, { first: t.ids['pell']! })
   ```

2. At each new round ask who else has heard it, and execute the commands. Those who come walk through the real scene, in real time.

   <!-- from: apps/studio/test/nightwatch.test.ts -->
   ```ts
       const next = fightRound(world, state, deps)
       world = next.world
       for (const c of next.commands) { const r = execute(state, c, content); if (r.status !== 'done') throw new Error(JSON.stringify(r)); state = r.state }
   ```

3. Give a way out. The command `escape` takes one creature out, with `all: true` the whole side. The options say why it is not allowed. One gets away with enough distance to every enemy who can see them; the rule `escape-distance` changes how much.

4. End it with `endFight`. Those who got away stand there again. Whoever lay on the ground when the others fled is carried off with an injury, or whatever `leftBehind` in the settings says.

5. In a story, say how it goes on. `fled` and `parted` (both sides lost each other) count as `lost` if you leave them out.

   ```yaml
   then: { won: quiet-now, lost: end, fled: they-got-away }
   ```

## Check

<!-- from: apps/studio/test/nightwatch.test.ts -->
```ts
  expect(world.brawl!.coming).toEqual(expect.arrayContaining([t.ids['chief'], t.ids['gh1']]))
```

```sh
npx vitest run packages/crpg/test/meet.test.ts packages/rules/test/layers.test.ts apps/studio/test/nightwatch.test.ts
```

## Pitfalls

- Without `fightRound` nobody comes to help, and a fight in which nobody finds anybody never ends. With it, it ends after three rounds without contact.
- `state` of the fight is not `world.game`. `endFight` brings it back.
- Whoever acts outside the fight never gains an action by it: those who come late roll for initiative when they arrive.
