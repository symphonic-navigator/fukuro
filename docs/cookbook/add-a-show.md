# Add a show

Use this for something that runs beside the game without changing it: fire to music in a boss fight, a storm, a bell at midnight, a camera that walks around a title.

## Files

| File | What you do there |
|---|---|
| `code/shows/<name>.ts` in the folder of the game | The show |
| `code/index.ts` | Lists it in `shows`: [add-game-code.md](add-game-code.md) |
| `scenes/<scene>.yaml` | Says where and when it runs, or pick it in the Studio under **Look and shows** |

`code/shows/fire-show.ts` is a large example, `code/shows/slow-turn.ts` a small one.

## Steps

1. Write it. `run` sets everything up; the show then runs until it is not wanted any more.

   <!-- from: code/shows/slow-turn.ts -->
   ```ts
   export const SLOW_TURN = defineShow({
     name: 'slow-turn',
     doc: 'The camera goes slowly around the middle of the scene.',
     params: {
       seconds: { kind: 'number', doc: 'For one time around', from: 5, to: 300, step: 5, unit: 's', default: 90 },
   ```

   <!-- from: code/shows/slow-turn.ts -->
   ```ts
     let { rotation } = stage.camera.now()
     stage.every((dt) => {
       rotation += (360 / Math.max(5, Number(seconds))) * dt
   ```

2. `params` become controls in the Studio, with `from` and `to` a slider: [give-a-script-parameters.md](give-a-script-parameters.md). When one of them is changed, the show begins anew. One that reads `stage.with` each time can say `live: true` and goes on.

3. `stage` is everything a show has:

   | What | For |
   |---|---|
   | `group` | Your meshes. One square is 1; (x, y) of the scene is (x, z), and y points up |
   | `every((dt, now) => …)` | Before every picture |
   | `wait(seconds)` | In the time of the show, so a pause holds it too |
   | `on(event, …)` | `fight`, `peace`, `round`, `turn`, `health`, `down`, `cue`, `beat`, `pause`, `resume`, `change` |
   | `game`, `personIn(stage.game, 'boss')` | Who is there, how much life they have, states of the story |
   | `scene`, `place('boss')` | Size, walls and props; where somebody stands right now |
   | `strike()`, `play(sound)`, `bed(sound, loud)`, `wait(3, 12)`, `inside` | Lightning, sounds by name, sounds that never stop, a wait by chance, whether one is under a roof: [write-an-ambient-script.md](write-an-ambient-script.md) |
   | `light(color, reach)`, `dim(level, seconds)` | Lights of your own; those of the scene |
   | `flash()`, `shake()` | The whole picture once |
   | `camera.look(shot, seconds)`, `camera.release()` | Takes the camera and gives it back |
   | `sound(file)`, `audio` | A file from `code/files`; or sounds worked out on the spot |
   | `music.take(track, options)` | Plays a track instead of the music of the scene |
   | `look(name)` | [Another look](add-a-look.md) for the whole picture |
   | `edge(color, strength)`, `banner(title, { sub, seconds })` | A color around the edge of the picture, and large words across it: [frame-a-fight.md](frame-a-fight.md) |
   | `lightning` | How bright the lightning of the [weather](make-weather.md) is right now, 0 to 1. Ask in `every`, if the show has a sky of its own |
   | `with`, `preview`, `quality`, `calm`, `ran` | Parameters; whether somebody only tries it out; what the player has set; seconds it had run before the picture had to be built anew |

4. For something on the beat, say where the beats of the recording are, in `tempos` of `code/index.ts`, or when you take the track. A `loop` in whole bars goes round without a seam:

   <!-- from: code/shows/fire-show.ts -->
   ```ts
   const take = await stage.music.take(String(stage.with['track']), { from: SONG.breath, loop: LOOP, tempo: { bpm: SONG.bpm, first: SONG.drop } })
   ```

   Then `stage.on('beat', ({ beat, bar, of }) => …)`. Beat 0 is the first one; before it they are negative. Without the recording the beats come all the same.

5. Put it into a scene. `during` is `calm`, `fight` or `talk`, `when` asks for a state of the story, `area` for an area of the scene. Without them it always runs.

   ```yaml
   shows:
     - { show: fire-show, during: fight, with: { boss: ogre, share: 0.5 } }
     - { show: storm, when: { state: state.night, is: true } }
   ```

## Check

```sh
npx vitest run packages/game apps/studio/test/code.test.ts   # in a game: pnpm check
pnpm dev    # open the scene, "Look and shows", press ▶ beside the show
```

▶ runs it without a fight, with `stage.preview` true. A mistake ends the show, and the Studio says what it was. The whole report is under Settings, Error reports. To test what happens on which beat, keep that part free of three.js, as `code/shows/score.ts` does.

## Pitfalls

- Clean up nothing. Meshes, lights, sounds, music, camera and look go when the show ends. Only what you made without `stage`, such as a listener on the window, needs `stage.signal`.
- Call `light` at the beginning, not later: a new light makes the picture stutter. Low quality shows one, Medium two, High four. So the first one has to do alone.
- Do not start on `fight` only for the first time: after loading a game the show begins in the middle of it. `fight` is told then too, but look at `stage.game` for the rest.
- A material with a `positionNode` ignores the matrices of an `InstancedMesh`. Give place and size as attributes of your own: `Flames` in `packages/game/src/fire.ts`.
- Fire is there already: `import { Flames, flame, Sparks, boom, whoosh } from '@fukuro/game/fire'`. Flames, sparks and two noises, each in one mesh. `code/shows/fire-show.ts` uses all of them.
- A show that follows what somebody has on them reads `marks`: `stage.game.people.find((it) => it.key === 'boss')?.marks['feature.angry'] ?? 0`. Look on `change`, and once at the start.
- Many small things belong into one mesh. Each mesh costs time on weak graphics chips, and every one with a shadow costs it twice.
- At most one flash in half a second is shown, and hardly any for players who asked their system for less motion.
- `Math.random()` is fine here, because a show changes nothing in the game.
