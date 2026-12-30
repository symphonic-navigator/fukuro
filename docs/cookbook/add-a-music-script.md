# Add a music script

Use this when something other than the place shall choose the music: the day, a state of the story, whether people talk. For day and night there is `by-hour` already: [add-music-to-a-scene.md](add-music-to-a-scene.md).

## Files

| File | What you do there |
|---|---|
| `music/scripts.ts` in the folder of the game | The script. It exports `scripts`, a list |
| or `scripts/` of the game | The same with `defineScript` and `at: music`: [write-a-script.md](write-a-script.md) |
| `scenes/<scene>.yaml` | Names it, in `music` or in one of the `music-areas` |

## Steps

1. Write it. A game needs the link to `@fukuro/crpg` in its `package.json`: [start-a-game.md](start-a-game.md).

   <!-- from: music/scripts.ts -->
   ```ts
   defineMusicScript({
     name: 'market-day', doc: 'Another music on every market day, while the sun is up.',
     params: {
       market: { kind: 'music', doc: 'On a market day' },
       usual: { kind: 'music', doc: 'At any other time' },
       every: { kind: 'number', doc: 'From one market day to the next', from: 1, to: 30, unit: 'days', default: 7 },
     },
     run({ day, hour, params }) {
       const market = day % Number(params['every']) === 0 && hour >= 6 && hour < 20
       return String(params[market ? 'market' : 'usual'])
     },
   }),
   ```

2. `run` gives back the name of a track or a list, `'silence'`, or `null` for "no opinion": then the scene decides after the area, and the calm music after the one for fights. It can look at:

   | Field | What it is |
   |---|---|
   | `hour`, `day` | The time, 0 to 24 with fractions, and the day, beginning with 1 |
   | `scene`, `area` | The name of the scene, and the key of the area or `null` |
   | `moment` | What is being chosen: `calm`, `fight` or `around` |
   | `fighting`, `talking` | What the party does right now |
   | `state(id)` | The value of a state of the story, such as `state('state.gate-open')`, or `undefined` |
   | `params` | What the scene has written, with the defaults filled in |

3. `params` say what the Studio asks for, with a slider for numbers that have two ends: [give-a-script-parameters.md](give-a-script-parameters.md). `kind` is `music`, `number`, `share`, `span`, `text`, `yes-no` or `choice`. One without a `default` has to be given.

4. Name it in the scene, or pick it in the Studio, where it stands under the lists and tracks:

   ```yaml
   music: { calm: { script: market-day, params: { market: fair-songs, usual: birds } } }
   ```

## Check

```sh
pnpm typecheck
npx vitest run apps/studio/test/music.test.ts apps/studio/test/story.test.ts   # in a game: pnpm check
pnpm dev       # set "Begins at" in the panel of the scene, press Play and listen
```

The check knows every script of the game and says which parameter is missing or unknown.

## Pitfalls

- It is asked several times a second. Answer from what you are given, without `Math.random()`, the clock of the computer or anything remembered outside. Otherwise the music jumps. For chance, name a list with `order: shuffle`.
- It only chooses. It cannot change the game.
- A script that fails counts as "no opinion", and the Studio says so once.
- A script of the game with the name of a ready-made one is reported by the check.
