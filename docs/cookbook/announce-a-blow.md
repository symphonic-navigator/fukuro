# Announce a blow, so that one can step out of it

Use this when an enemy shall do something terrible that everybody sees coming: signs on the ground that burst a round later, a breath that is drawn, a countdown on its horns. It costs no turn of thinking about odds. It costs moving away, or hurrying up.

Two things make it. A ground that lasts one round and then turns into another one is the announcement. A condition that stacks is the countdown.

## Files

| File | What you do there |
|---|---|
| `content/grounds/<sign>.yaml`, `<blow>.yaml` | What is seen, and what comes out of it |
| `content/monster-abilities/<name>.yaml` | When it happens |
| `content/conditions/<count>.yaml` | The countdown, if there is one |
| `code/grounds/<paint>.ts` | A shape for the sign: [paint-the-ground.md](paint-the-ground.md) |

## Steps

1. Write both grounds. The sign does nothing. `lasts: 1` and `then` are the whole announcement: it lies until the next turn of whoever made it, so everybody has one turn to get off.

   ```yaml
   # content/grounds/cracking-ice.yaml
   id: ground.cracking-ice
   name: Cracking Ice
   text: It sings. In a moment it breaks, and whoever stands here is in the middle of it.
   lasts: 1
   then: ground.shards
   state: { dc: 13 }
   look: { like: ice, color: "#9fe8ff", arrives: cracks }
   ```
   ```yaml
   # content/grounds/shards.yaml
   id: ground.shards
   name: Shards
   text: 3d6 cold damage, half after a Reflex save.
   lasts: 1
   state: { dc: 13 }
   on:
     ground.felt: { handler: harm-bearer, params: { dice: 3d6, type: cold, save: { type: ref, dc: state.dc } } }
   look: { like: ice, color: "#e8fbff", arrives: shards }
   ```

2. Say when. `pour-around` puts the sign under everybody the creature has a line to, or around itself with `around: bearer`. `size: 5` is one square on every side. A pillar in between helps. `count` and `reset-state` make it every fourth turn.

   ```yaml
   # content/monster-abilities/deep-breath.yaml
   id: feature.deep-breath
   name: Deep Breath
   text: Every fourth turn the ice under everybody it sees begins to crack. One round later it breaks.
   kind: monster-ability
   state: { turns: 0 }
   on:
     turn.started:
       - { handler: count, params: { key: turns }, band: early }
       - { handler: apply-to-bearer, params: { feature: feature.breath, max: 4 } }
       - { handler: pour-around, params: { ground: ground.cracking-ice, dc: "10 + floor(level / 2) + mod.con" }, when: { at-least: [state.turns, 4] } }
       - { handler: reset-state, band: late, when: { at-least: [state.turns, 4] } }
     creature.dropped: { handler: take-back-ground, params: { ground: ground.cracking-ice } }
   ```

   `take-back-ground` is the reward for whoever is quicker: it falls, and nothing breaks.

3. Show the countdown. A condition with `stacking: stack` stands beside the name with its number. With `look: { counts: <word> }` the figure of whoever has it gets that number as a word of its look, so a figure drawn in code can light a candle for each. It is built anew when the number changes.

   ```yaml
   # content/conditions/breath.yaml
   id: feature.breath
   name: Breath
   kind: spell-effect
   stacking: stack
   look: { counts: breaths }
   ```
   ```ts
   build: (look) => frostWorm({ glowing: Number(look['breaths'] ?? 0) })
   ```

4. Let it be heard. `arrives: cracks` in the look of a ground gives a flash in its color and plays `ground-cracks` whenever some of it appears. Without `arrives` a ground comes quietly.

5. Give something back afterwards. A round in which the creature has nothing left, such as a condition from `apply-to-bearer` at the first turn after the blow, turns the way out into a plan: away now, and then all at once.

6. Nothing has to be said about danger. In the last round of a ground, the engine counts what comes out of it as harm that is there already: the squares have stripes, the words beside the pointer say how much, and enemies and companions want to get off.

## Check

```sh
pnpm validate
npx vitest run packages/rules-data/test/handlers.test.ts packages/rules-data/test/harm.test.ts    # in the engine
pnpm sim --heroes fighter:2,cleric:2 --monsters <name> --seed 1 --runs 30
```

Then stay on the sign once, step off it once, and stand behind a pillar once. All three have to feel different.

## Pitfalls

- The sign ends at the turn of whoever poured it. With `lasts: 2` people have two turns, and the stripes come only for the last one.
- Whoever pours it is not spared. Make the creature immune to that kind of damage, or it will not stand there.
- Give the sign a shape of its own. In a place that is orange already, orange ground is no warning.
- The simulator's heroes leave late, because leaving a fight costs a blow too. People do better than its numbers.
- A fight that is over before the first blow has no announcement in it. Measure how many rounds it lasts, and count down from fewer.
