# Give a scene weather: rain one hears, lightning and thunder

Use this when it shall rain, blow or thunder in a scene, or when a landscape of your own shall light up with the lightning. What else a place sounds like, and its echo: [design-the-sound-of-a-place.md](design-the-sound-of-a-place.md). A storm that follows a plan is an [ambient script](write-an-ambient-script.md). How rain looks is the business of the landscape: `rainfall` in [design-a-place.md](design-a-place.md).

## Files

| File | What you do there |
|---|---|
| `scenes/<scene>.yaml` | `weather`, and `roofs` if the landscape does not know its own |
| `sounds/<name>-<take>.mp3` | The recordings: [add-a-sound.md](add-a-sound.md) |
| `packages/crpg/src/weather.ts` | Every field, and the arithmetic of a lightning |

## Steps

1. Say it in the scene. A storm without rain is allowed, and so is rain without a storm:

   ```yaml
   weather:
     - around: rain
       indoors: rain-on-a-roof
       loud: 0.8
       storm: { every: [20, 60], thunder: { near: thunder-near, middle: thunder-middle, far: thunder-far } }
   ```

   | Field | What it means | Without it |
   |---|---|---|
   | `when: { state, is }` | Only while a state of the story has this value. The first weather in the list that holds counts | always |
   | `around` | The sound that never stops | none |
   | `indoors` | What one hears of it under a roof | `around`, dull and quieter |
   | `loud` | How loud these two are, 0 to 1 | 1 |
   | `storm.every` | Seconds from one lightning to the next, anywhere between the two. At least 3 | `[20, 60]` |
   | `storm.delay` | Seconds from a lightning to its thunder, for the nearest and for the farthest | `[2, 4.5]` |
   | `storm.jitter` | How much that varies, as a share of the time between the two | 0.15 |
   | `storm.strength` | How strong the strongest ones are, 0 to 1 | 1 |
   | `storm.thunder` | Sounds for `near`, `middle` and `far`. One that is missing is replaced by the closest one | silent |

   Every lightning rolls how far away and how strong it is. Both together make its light and the loudness of its thunder, and the distance makes the delay and how dull it sounds.

2. Say where the roofs are, with the same shapes as music areas (`at` is the middle). A landscape with `shelter(x, y)` needs none:

   ```yaml
   roofs:
     - { at: [4, 6], size: [8, 5] }
   ```

   Where the leader stands decides. Under a roof thunder is dull, and hardly any light falls in.

   The same roofs say what a house is for hidden things: [hide-something.md](hide-something.md).

3. A landscape that lights itself does not see the lamps of the scene, so it has to be told. Give what `build` returns a `setSky({ level, from })`: `level` is from 0 to 1, `from` points to the lightning. Add `BOLT` times `level` to what the sky lights, and mix the haze with `BOLT` by `level * HAZE_LIGHT`, as the stage does with the background. Both come from `@fukuro/game/land`. A show with a sky of its own reads `stage.lightning`: [add-a-show.md](add-a-show.md).

## Check

```sh
npx vitest run packages/crpg/test/weather.test.ts packages/render/test/lightning.test.ts apps/studio/test/weather.test.ts
pnpm validate
```

Then press Play in the Studio and wait: the first lightning comes sooner than the others. With `every: [3, 5]` you do not wait long.

## Pitfalls

- Some people cannot bear flashes. That is why a lightning flickers twice at most, why there are at least 3 seconds between two, and why the player can choose "Soft" or "Off" under Options, Picture. Whoever has asked the system for less motion begins with "Soft". Do not flash around it with something of your own.
- Nothing about the weather is in the state of the game, and it takes nothing from its dice. A lightning that shall hit somebody is a matter for a [script](write-a-script.md).
- Several scenes joined into one have the weather of the outer one. That of its regions does not count.
- A missing recording is no mistake: one sees the lightning and hears nothing.
- Cut thunder so that it begins at once, or the delay is no longer right.
