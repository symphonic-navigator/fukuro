# Write an ambient script: lightning, sounds and light directed by code

Use this when the mood of a place shall follow a plan or react to something: a storm that comes closer, a gust that makes the lamps duck, a bell once the story is told. For rain, wind and a storm that is always the same no code is needed: [make-weather.md](make-weather.md), [design-the-sound-of-a-place.md](design-the-sound-of-a-place.md).

An ambient script is a [show](add-a-show.md). It has everything a show has, and nothing it does changes the game.

## Files

| File | What you do there |
|---|---|
| `code/shows/<name>.ts` in the folder of the game | The script |
| `code/index.ts` | Lists it in `shows`: [add-game-code.md](add-game-code.md) |
| `scenes/<scene>.yaml` | Says where and when it runs, or pick it in the Studio under **Look and shows** |
| `packages/game/src/passing-storm.ts` | `passing-storm`, a storm every game has. Use it, or copy it |
| `code/shows/drafty-house.ts` | A house in the wind, the example below |

## Steps

1. Maybe `passing-storm` is enough. It needs no code. The scene should not have a `storm` in its `weather` as well:

   ```yaml
   shows:
     - { show: passing-storm, with: { minutes: 8, rain: rain, indoors: rain-on-a-roof } }
   ```

2. Otherwise write your own. A loop that waits is the usual form:

   <!-- from: code/shows/drafty-house.ts -->
   ```ts
   await stage.wait(...(pause as Span))
   // The storm outside may answer the gust. It says no if it has only just struck.
   if (Math.random() < 0.3) stage.strike({ distance: 0.4, strength: 0.6 })
   ```

   | What | For |
   |---|---|
   | `wait(3, 12)` | Some time between 3 and 12 seconds, another one each time |
   | `strike({ distance, strength })` | Lightning, and its thunder a while later. Both go from 0 to 1. `delay`, `direction` and `sound` can be said too; the rest is chance. It returns `false` if the last one was less than 3 seconds ago |
   | `play('bell', { loud, at, pan, pitch, muffle })` | A sound by its name, once. `at` is a creature, spot or object of the scene: farther away is quieter |
   | `bed('rain', { loud, muffle, outside })` | A sound that never stops, or just a number for its loudness. It glides, so it may be called in `every`. `outside: true` makes it dull under a roof, a name puts another sound in its place there |
   | `bed('owl', 0)`, `bed('owl', null)` | Silences a bed of the scene, and gives it back |
   | `dim(level, seconds)`, `light(color, reach)` | The lamps of the scene, and lights of your own |
   | `inside` | Whether the leader is under a roof |
   | `lightning` | How bright the lightning is right now |
   | `game.state('state.x')`, `game.hour`, `on('change', …)` | The story, the time, and when something may have changed |

3. A gust, for example:

   <!-- from: code/shows/drafty-house.ts -->
   ```ts
   stage.bed(String(wind), { loud: 0.7, muffle: 1600 })
   stage.dim(0.55, 0.4)
   await stage.wait(0.5, 1)
   stage.play(String(rattle), { loud: 0.7, ...(at ? { at: String(at) } : {}) })
   ```

4. Say where it runs. `area` is the key of an area in `music-areas`, and the leader decides. `when` asks for a state of the story, `during` is `calm`, `fight` or `talk`. All of them can stand together:

   <!-- from: scenes/night-at-the-well.yaml -->
   ```yaml
   shows:
     - { show: drafty-house, area: hut, with: { at: hut } }
   ```

   The script begins when the leader comes in, and everything it did is undone when they leave: its beds fade, the lamps are as before.

5. Give it [`params`](give-a-script-parameters.md) for whatever somebody may want to turn, `sound` and `span` among them. With `live: true` it goes on while they do; then read `stage.with` each time, as both examples do, and not once at the beginning.

## Check

```sh
npx vitest run packages/game/test/shows.test.ts apps/studio/test/weather.test.ts   # in a game: pnpm check
pnpm validate
```

`pnpm validate` names an area or a show that does not exist. Then press ▶ beside it in the Studio. It runs at once, wherever the area is, together with the sound and the weather of the scene.

## Pitfalls

- Use `strike` for lightning, not `flash`. It obeys the player's setting (Full, Soft, Off), the roof, and the 3 seconds between two. `flash` knows none of that.
- A script begins anew after loading, and whenever the leader comes back into its area. Nothing of it is saved. What shall last belongs into a state of the story.
- `Math.random()` is fine here, because nothing in the game depends on it. A lightning that hurts somebody is a matter for a [script of the rules](write-a-script.md).
- `play` with an `at` that is not in the scene ends the script, and the Studio says so. A recording that is missing is no mistake: it stays silent.
- Two scripts want the same bed: the one that began last counts.
- Clean up nothing. After the end no `wait` comes back, so a loop without an end is fine.
