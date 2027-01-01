# Direct a fight: waves, phases, rituals and goals

Use this when a fight should have a plot: reinforcements in round 3, a boss who changes, a ritual to stop, or another way to win than to beat everybody.

## Files

| File | What you do there |
|---|---|
| `scenes/<scene>.yaml` | Add a plan to `fights` |
| `code/fights/<name>.ts` | Only if a script should have a say: [add-a-fight-script.md](add-a-fight-script.md) |

## Steps

1. Give the plan a key, and say `with` whom it counts. Without `with` it counts in every fight of the scene.

   <!-- from: scenes/broken-fort.yaml -->
   ```yaml
   fights:
     - key: siege
       with: [rite]
   ```

2. Events: when something is true, something happens, once. With `again: true` every time it becomes true.

   <!-- from: scenes/broken-fort.yaml -->
   ```yaml
         - { key: the-wall, when: { round: 3 }, do: [{ say: Ropes fly over the battlements. They are coming over the wall! }, { enter: [climber-1, climber-2], at: over-the-wall }] }
   ```

   Whoever comes later stands in the scene with `away: true`. As long as they are still to come, the fight is not over, even if no enemy is on their feet.

   Helpers of somebody: name whom they come for in `with`. Once all of those have fallen, nobody waits for `round` and `after` any more, and the fight ends with the last enemy on their feet. If others still fight, the helpers come at their time all the same. Without `with` the fight waits for every wave: right for a siege, wrong for the friends of a boss. A wave with `cleared` is always waited for.

   | `when` | True |
   |---|---|
   | `round: 3`, `after: 3` | From round 3 on; after three whole rounds |
   | `health: { of: boss, below: 0.5 }` | At or below half of their hit points |
   | `fallen: [a, b]`, `fallen: { of: gang, count: 2 }` | All of them, or so many of them, are out |
   | `enters: { who: heroes, place: gate }` | Somebody of them stands there |
   | `begun`, `done: { who: chief, what: altar }` | Is at it; has used it. The key of an object, or an action that takes a round or more. `begun` needs something with the cost `1-round` |
   | `object: { key: winch, is: down }` | It has this state |
   | `cleared: true` | No enemy is on their feet here |
   | `happened: the-wall` | This event, phase or goal of the plan has happened |
   | `any: [...]`, `not: {...}` | One of them; the opposite. Several fields together all have to be true |

   | `do` | What |
   |---|---|
   | `enter`, `at` | They join the fight, at a place or where the scene has them |
   | `say`, `who` | Words, of somebody or of the narrator |
   | `set`, `to` | An object gets another state |
   | `effects` | Effects of the story, as in quests: `[{ do: earn, with: { gold: 7 } }]` |
   | `end` | `won`, `lost` or `parted` |

   The blow that beats the last enemy ends the fight at once. What waits for it, such as `fallen: [a, b]`, still happens, right after the fight: `say`, `set` and `effects`. Nobody who is down says anything then. `enter` comes too late there: for a second wave after the first one ask `cleared: true`, that keeps the fight open.

3. Phases change one creature until the fight is over: how it thinks, and features it gains or loses. Here a ritual that was finished:

   <!-- from: scenes/broken-fort.yaml -->
   ```yaml
         - { key: ascended, of: chief, when: { done: { who: chief, what: altar } }, traits: [trait.brute], values: { strike: 1.6 }, gains: [feature.power-of-the-rite], heals: 1, says: Now you will see what we have waited for! }
   ```

   The ritual is a `device` with a `cost` of `1-round` and an action with `rounds`: [add-something-to-use-in-a-fight.md](add-something-to-use-in-a-fight.md). Tie its priest to it with a `post`, or he does something else.

4. Goals end the fight in another way. `text` is what players read.

   <!-- from: scenes/broken-fort.yaml -->
   ```yaml
         - { key: silence, text: Beat the Speaker of the Rite, when: { fallen: chief }, then: won }
   ```

   To hold out: `{ text: Hold out for six rounds, when: { after: 6 }, then: won }`. Players see how many rounds are left.

5. In large fights, `shared-initiative: true` in the settings of the story lets creatures from the same stat block act one after another.

## Check

```sh
pnpm game . check                        # keys that lead nowhere, events that never happen
pnpm sim --scene broken-fort --seed 1    # told blow by blow, with every word that is said
pnpm sim --scene broken-fort --runs 20   # who wins, how long it takes, and how often each event with a key happened
npx vitest run packages/crpg/test/direct.test.ts apps/studio/test/fort.test.ts apps/studio/test/directed.test.ts
```

## Pitfalls

- `after: 3` is the beginning of round 4. `round: 3` is the beginning of round 3.
- Everybody reads a phase in the behavior of the creature, not in a message. Give it `says`.
- When a goal is `won`, those who still stand leave. They do not count as killed, and a quest that wants them dead goes on waiting.
