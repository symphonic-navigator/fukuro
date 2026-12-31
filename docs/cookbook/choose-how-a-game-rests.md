# Choose how a game rests

Use this to decide where the party may sleep, how dangerous that is, and what a resting place gives. The engine says nothing by itself: one can sleep anywhere, nobody ever comes, and a camp gives nothing more than a night.

## Files

| File | What you do there |
|---|---|
| `game.yaml`, under `settings`, or `stories/<name>/settings.yaml` | `rest`, `nights`, `rations`: the rule for all scenes. A [level of difficulty](make-a-level-of-difficulty.md) can change them |
| `scenes/<name>.yaml` | `rest`, `nights`: this scene, its parts, and what all its resting places have in common. `camps`: the resting places |
| `content/spell-effects/<name>.yaml` | What a resting place gives, if no feature of the engine suits |

## Steps

1. Pick a system. These work together, and everything a scene does not say comes from the settings:

   | You want | Write |
   |---|---|
   | Sleep anywhere, no danger | nothing |
   | Sleep only at resting places | `rest: camps` |
   | Sleep anywhere, but it is a risk away from resting places | `nights: { risk: 0.25 }`, and `raiders` in the scenes |
   | Sleep costs food | `rations: item.trail-ration`: [make-nights-cost-food.md](make-nights-cost-food.md) |

   ```yaml
   # game.yaml
   settings:
     nights: { risk: 0.25 }   # one night in four, away from camps. 0: nobody ever comes
   ```

   The rules of a night are one block, and every level can say it. Each field is inherited by itself, so a level writes only what is different there. The later one wins:

   | Level | Where |
   |---|---|
   | the game | setting `nights` |
   | the scene | an entry of `nights` without `shapes` |
   | a part of the scene | an entry with `shapes`. Of two that cover the party the later one wins |
   | a territory | `nights` in one of the `territories`: [say-how-dangerous-a-place-is.md](say-how-dangerous-a-place-is.md). Of two on top of each other the smaller one wins |
   | all camps | `camps: { ... }` inside of any of these, in the same order |
   | one camp | the camp itself |

   ```yaml
   # game.yaml: camps are not quite safe in this game, and all of them have food
   settings:
     nights: { risk: 0.25, camps: { risk: 0.05, supplies: true } }
   ```

   | Field | Meaning | Takes away what a level below says |
   |---|---|---|
   | `risk` | how likely somebody comes, 0 to 1 | `0` |
   | `raiders` | who may come, only in a scene | `[]` |
   | `supplies` | something to eat, `true` or for so many nights | `false` |
   | `boon` | what a whole night gives | `none` |
   | `experience` | what heroes learn from beating those who come: `once-a-level`, `always` or `never` | `always` |

2. Say in the scene who comes. There are two ways: how dangerous the country is and what lives there, then the engine sends whoever fits ([say-how-dangerous-a-place-is.md](say-how-dangerous-a-place-is.md)), or by name with `raiders`. Without either nobody comes, whatever the risk is. Names come first. Of `raiders`, one name of the list is chosen, and a group comes as a whole. Whoever is `away: true` waits outside until such a night. Whoever stands in the scene already walks over.

   <!-- from: scenes/fire-at-the-ford.yaml -->
   ```yaml
   nights:
     - { risk: 0.35, raiders: [gray, lean] }
   ```

   | Field | Meaning |
   |---|---|
   | `risk` | 0 to 1, here instead of what the game says |
   | `raiders` | creatures and groups of this scene. The dead stay away, and with nobody left the risk is 0 |
   | `shapes` | only in this part of the scene, with shapes like those of music areas. They say only what is different there |

3. Make a resting place. Every camp is safe, whatever the risk of the scene is. Only a `risk` of its own, or one in a block `camps`, changes that. In the Studio a click on a camp shows each rule and the level it comes from.

   ```yaml
   camps:
     - { key: cave, name: A dry cave, at: [12, 8] }                          # only safe
     - { key: inn, name: The inn, at: [30, 8], supplies: true }              # with food, always
     - { key: shed, name: Hunter's shed, at: [50, 8], supplies: 1 }          # with food for one night
     - { key: shrine, name: Shrine, at: [70, 8], boon: { feature: feature.bless, hours: 24 } }
   ```

   | Field | Meaning |
   |---|---|
   | `supplies` | Everybody eats, and the rations in the bag stay there. A number is for so many nights, then it is a camp like any other |
   | `boon` | A feature that everybody who comes along gets after a whole night, for so many `hours` (24 without them). It is seen like a spell, and the next night renews it |

4. Let the story hear of it, if it shall. `raided` has `hours` and `camp`, and comes instead of `rested`. What a reaction starts comes before the fight.

   ```yaml
   when: { happened: raided }
   again: true
   effects: [{ change: state.bad-nights, by: 1 }]
   ```

   Does it depend on the state of the world whether somebody comes? Then leave the risk at 0 and write a reaction to `rest-begins`: it can make somebody `hostile`, or call the rest off with `{ do: stay-awake }`.

5. Know what the engine does with it:

   - The dice are thrown when it is dark. Somebody comes after 1 to 7 hours.
   - The party gets back as much as those hours are worth, rounded down: after 4 of 8 hours half of the hit points, spells (the lowest first) and daily uses. Conditions stay. Whoever would have gone hungry gets nothing.
   - Nobody has eaten in such a night: the rations and the supplies of the camp are still there.
   - They come along the way they would walk, and are seen 35 feet away. Then the fight begins, and nobody is surprised.
   - The page Camp says before the sleep how large the risk is, whether there is food, and what the place gives.

## Check

- `pnpm check` finds raiders and features that are not there, and a risk with nobody who could come.
- `npx vitest run packages/crpg/test/nights.test.ts apps/studio/test/company.test.ts` passes.
- `pnpm dev`, open "The fire at the ford", press Play, walk away from the fire, press N and sleep. Set `risk: 1` to see it at once.

## Pitfalls

- Raiders are part of the scene, so there are only so many of them: nobody can sleep for experience. Whoever comes because of the danger of the country is new every night. So each hero learns from raids only once at each level in each [territory](say-how-dangerous-a-place-is.md); a scene without territories is one place. That is `experience: once-a-level`, and it counts for all raiders. `nights: { experience: always }` in the settings makes them count like any other fight.
- A party that sleeps because it is beaten meets them hurt. Take a group that a tired party can beat.
- A game that has replaced the page Camp has to show `place` itself: [replace-a-page.md](replace-a-page.md).
- A blessing or food said for the whole scene also counts at its camps. For the open country only: `camps: { boon: none }`.
- `boon` with a bonus of a type, such as `competence`, does not add up with a spell that gives the same type.
