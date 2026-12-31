# Say how dangerous a place is

Use this when the nights in a forest shall be worse than those behind the village, or when wolves shall come here and the dead there. A **territory** is a part of a scene with a danger and tags. ("Region" is something else: [a scene inside of a larger one](join-scenes-without-a-seam.md).)

## Files

| File | What you do there |
|---|---|
| `scenes/<scene>.yaml` | `territories`, and `danger` and `tags` for the whole scene |
| `content/creatures/<name>.yaml` | `roams` and `band`: where a creature is at home, and how many go about together |
| `scripts/<name>.ts` | Only if data cannot decide who comes: a script `at: 'night'` |

How likely somebody comes at all is a rule of rest: [choose-how-a-game-rests.md](choose-how-a-game-rests.md). Without a risk nobody comes, however dangerous it is.

## Steps

1. Draw it in the Studio: **Territory with an outline** in the palette, a click for every corner, Escape when it is complete. Rectangles and single squares work too, as with [triggers](react-to-where-the-party-walks.md). In the file:

   <!-- from: scenes/fire-at-the-ford.yaml -->
   ```yaml
   territories:
     - { key: riverside, name: By the river, danger: 1, tags: [plains], outline: [[0, 0], [14, 0], [13, 18], [0, 18]] }
     - { key: old-wood, name: The old wood, danger: 3, tags: [forest], outline: [[14, 0], [34, 0], [34, 18], [13, 18]] }
   ```

   | Field | What it is |
   |---|---|
   | `key`, `name` | What scripts call it, and what you call it |
   | `outline`, `shapes`, `squares` | Where it is, on all floors |
   | `danger` | The challenge rating of a whole group that comes at night. 0: nobody comes |
   | `tags` | What kind of country it is |
   | `comers` | A script that says who comes: `{ script: name, params: { … } }` |
   | `nights` | What a night is like there, such as `{ risk: 0.5 }`. The same block as in the scene and the game: [choose-how-a-game-rests.md](choose-how-a-game-rests.md) |

2. Say only what is different. Each field is taken from the smallest territory that says it, then from the next larger one around it, then from the scene. So a wolves' den inside a wood needs a `danger` of its own and no `tags`.

3. Leave no gaps. Where nobody has said how dangerous it is, the Studio colors the squares while you draw, and it is listed among the problems and in `pnpm check`. The game goes on all the same: the lowest danger of what lies beside the gap counts there, and the log says so when the party sleeps there.

4. Use the tags that creatures know. A tag means those who roam such a country, and those who are such a thing: `forest` brings wolves and goblins, `undead` brings whatever is undead. Those of the engine roam `forest`, `plains`, `hills`, `mountains`, `underground`, `urban`, `heaven`, `hell`, `abyss`, `plane-of-fire` and the like. A tag may be any word: one that no creature knows is there for scripts.

5. Say it of your own creatures:

   <!-- from: packages/rules-data/content/creatures/wolf.yaml -->
   ```yaml
   cr: 1
   roams: [forest]
   band: [1, 12]
   ```

   As many of them come as the danger is worth in experience, eight at most. `roams: [any]` comes everywhere where nobody fitting is at home. Who has no `roams` comes only by what it is, such as `undead`.

6. Somebody in particular? `raiders` in the rules of rest names creatures and groups of the scene. Then those come, and of several the ones that fit the danger best. Once all of them are dead, the country takes over again.

7. Does it depend on the story, the hour or the weather? Write a script. An empty list: nobody. `null`: whoever would come anyway.

   <!-- from: apps/studio/test/other-game/scripts/night-shift.ts -->
   ```ts
   import { defineScript } from '@fukuro/game/scripts'

   export const nightShift = defineScript({
     name: 'night-shift', at: 'night', doc: 'After dark the machines walk, and never alone.',
     params: { least: { kind: 'number', doc: 'So many at least.', from: 1, to: 6, step: 1, default: 2 } },
     run({ tags, fitting, params }) {
       if (!tags.includes('foundry') || fitting.length === 0) return null
       const { creature, count } = fitting[0]!
       return Array.from({ length: Math.max(count, params.least) }, () => creature)
     },
   })
   ```

   | In `ctx` | What it is |
   |---|---|
   | `danger`, `tags`, `territory`, `camp` | The place the party sleeps at |
   | `fitting` | What the engine would choose from: `{ creature, count }` |
   | `die(6)` | A die of the game. The only chance a script may use |
   | `params`, `game`, `w` | As in [every script](write-a-script.md) |

## Check

```sh
npx vitest run packages/crpg/test/territories.test.ts packages/crpg/test/comers.test.ts packages/crpg/test/nights-by-country.test.ts
pnpm check     # gaps, two territories with one key, scripts nobody knows
pnpm dev       # choose a territory: "Who could come at night" lists them
```

## Pitfalls

- The danger does not grow with the party. That is meant: the player can go somewhere else.
- Small bands of a rulebook count too: goblins come by four at least, so none come where the danger is 1.
- Whoever comes because of the country is new every night. Each hero learns from raids only once at each level in each territory, so nobody can sleep for experience. The smallest territory counts, so many small ones are many places. Another rule: `experience` in [the rules of a night](choose-how-a-game-rests.md).
- The map does not show territories to players.
- In a scene that joins others, what a region says about all of itself counts for its piece. Whether there is a gap is decided over the seams.
- `placeKind(scene, { x, y })` in `packages/crpg` answers for any square. Use it for whatever else shall depend on the country.
