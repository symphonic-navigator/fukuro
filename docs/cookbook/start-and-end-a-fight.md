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

   In a story the player reads why it began. `Tale` finds it out by itself, and the words stand in `apps/studio/src/story/meeting.ts`: [frame-a-fight.md](frame-a-fight.md).

2. At each new round ask who else has heard it, and execute the commands. Those who come walk through the real scene, in real time.

   <!-- from: apps/studio/test/nightwatch.test.ts -->
   ```ts
       const next = fightRound(world, state, deps)
       world = next.world
       for (const c of next.commands) { const r = execute(state, c, content); if (r.status !== 'done') throw new Error(JSON.stringify(r)); state = r.state }
   ```

3. Give a way out. The command `escape` takes one creature out, with `all: true` the whole side. The options say why it is not allowed. One gets away with enough distance to every enemy who can see them; the rule `escape-distance` changes how much.

   If the scene plans something for the fight, `aroundFight` does all of this at once, and events, phases, goals and things as well. Call it after every command. `Stage` runs a whole fight of a scene with nobody watching: `new Stage(scene, content, footprint, { seed }).play()`.

4. End it with `endFight`. Those who got away stand there again. Whoever of the party still lies on the ground gets up with an injury: [let-heroes-fall-and-get-up.md](let-heroes-fall-and-get-up.md). Fear, sleep and paralysis are over for them: [say-what-ends-with-a-fight.md](say-what-ends-with-a-fight.md). When the others fled, `leftBehind` in the `RunSettings` can say `captured` or `dead` instead.

5. In a story, say how it goes on. `fled` and `parted` (both sides lost each other) count as `lost` if you leave them out.

   ```yaml
   then: { won: quiet-now, lost: end, fled: they-got-away }
   ```

6. Enemies can leave as well: they flee, or they are spared when they beg. For the fight they count as beaten. The story hears `departed` for a character, and they never come back. Items the story asks about stay where they were seen last. Pass `matters` in the `RunDeps` to say which these are; `itemsThatMatter(story)` finds them.

7. If you run a fight yourself, let the others think. `tableOf` reads the scene, `makeUpMinds` comes at the beginning, `think` gives the next command, and `goOnThinking` comes after every command. `decide` answers questions of the rules. Save the minds with the fight; `readMinds` reads them.

   <!-- from: packages/crpg/src/simulate.ts -->
   ```ts
   const thought = thinks(actor) ? think(state, actor, minds, table) : null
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
- A fight that the story has called for blocks the story until it has ended. If it could not begin, such as after a fault in a script, `Tale` begins it again when the save is loaded.
