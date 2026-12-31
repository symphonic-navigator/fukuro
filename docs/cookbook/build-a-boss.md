# Build a boss

Use this for an enemy that takes on a whole party alone. One big creature acts once while four heroes act four times, so more hit points are not enough. The example is `creature.bailiff`.

## Files

| File | What to do there |
|---|---|
| `packages/rules-data/content/creatures/<boss>.yaml` | The creature, as in [add-a-monster.md](add-a-monster.md) |
| `packages/rules-data/content/monster-abilities` | One idea of its own, one change at half its hit points, and help |
| `scenes/<scene>.yaml` | A place to try it, with `begins: fight` |

## Steps

1. Begin with one idea that asks the players for a decision. The Bailiff writes down who hurts him, and collects later. So everybody chooses each turn: hit him, pay, or let somebody else do it.

   <!-- from: content/monster-abilities/the-ledger.yaml -->
   ```yaml
   damage.dealt: { handler: apply-to-attacker, params: { feature: feature.in-debt, duration: combat, max: 3 } }
   ```

   Another idea that works: a blow that is announced a round before. [announce-a-blow.md](announce-a-blow.md) has all of it.

   Give a way out that costs something. Here the condition itself brings an action:

   <!-- from: content/conditions/in-debt.yaml -->
   ```yaml
   actions: [action.settle-up]
   ```
2. Make up for his missing turns. `opportunity-attacks` lets him answer more often, `extra-attack` strikes once more:

   <!-- from: packages/rules-data/content/monster-abilities/long-arm.yaml -->
   ```yaml
   rules: [{ rule: opportunity-attacks, set: 3 }]
   ```
3. Change the fight at half of his hit points. A whole feature can wait for it:

   <!-- from: content/monster-abilities/final-notice.yaml -->
   ```yaml
   when: { at-least: ["floor(stat.hp / 2)", hp] }
   ```
4. Give him a little help. The handler `summon` calls a weak creature, `uses` limits it:

   <!-- from: content/actions/call-a-clerk.yaml -->
   ```yaml
   uses: clerks
   handler: summon
   params: { creatures: [creature.lemure], rounds: 20 }
   ```
5. Set his `cr` two above the level of the party, and measure with the party he is for:

   ```sh
   pnpm sim --heroes fighter:4,rogue:4,cleric:4,wizard:4 --monsters bailiff --seed 1 --runs 60
   ```

   Turn one thing at a time: hit points first, then the damage of his idea, then help. Aim for a party that wins nearly always at its level, and loses more often than not one level below. The Bailiff: 95 % at level 4, 35 % at level 3, never at level 2.
6. Give the fight a plot in the scene, if it needs one: phases, a ritual, help over the wall, another way to win. [direct-a-fight.md](direct-a-fight.md) has all of it, and `scenes/broken-fort.yaml` shows it.
7. Build a scene, such as `scenes/counting-house.yaml`, and play it yourself. The simulator doesn't know if it is fun.

8. Let its fall be felt. The last blow goes by slowly, the camera is there, and its whole name stands large in the picture:

   <!-- from: content/creatures/bailiff.yaml -->
   ```yaml
   boss: true
   ```

   The sound is `boss-down` in `sounds/sounds.yaml`: [add-a-sound.md](add-a-sound.md).

## Check

```sh
pnpm validate                                                   # all fine
npx vitest run packages/rules-data/test/bestiary.test.ts        # a test for each of his abilities
pnpm sim --heroes fighter:4,rogue:4,cleric:4,wizard:4 --monsters bailiff --seed 1   # the numbers of his idea show up in the log
pnpm dev                                                        # open "The counting house" and press Play
```

## Pitfalls

- The simulator plays both sides. Its heroes see no plan behind his idea, so people do better than the numbers say.
- Pain that comes later must spare those who are down already, or it kills them without a choice.
- Things that hold somebody for a whole fight are no fun for the one player it hits. Give a save each round, or an action that ends it.
- Say in `text` what he does and when. Players need to see it coming.
