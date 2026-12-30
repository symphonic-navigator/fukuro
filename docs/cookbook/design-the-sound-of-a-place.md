# Design the sound of a place

Use this when a scene, or a part of it, shall sound like the place it is: wind, water or a crowd that never stops, an owl now and then, and the room that all of it stands in. Also when something shall make the music step back. Music has [its own recipe](add-music-to-a-scene.md), rain and thunder [too](make-weather.md).

## Files

| File | What you do there |
|---|---|
| `scenes/<scene>.yaml` | `sound` of the scene, and `sound` of an area in `music-areas` |
| `sounds/mix.yaml` | The kinds of rooms, and who steps back for whom |
| `sounds/<name>-<take>.mp3` | The recordings: [add-a-sound.md](add-a-sound.md) |
| `packages/crpg/src/soundscape.ts` | Every field, and the arithmetic |

## Steps

1. Say it in the scene:

   ```yaml
   sound:
     beds: { wind-in-trees: 0.4, water-at-jetty: { loud: 0.2, muffle: 900 } }
     noises:
       - { sound: owl, every: [25, 70], loud: 0.3, hours: [20, 6] }
     room: forest
   ```

   | Field | What it means | Without it |
   |---|---|---|
   | `beds` | Sounds that never stop, each with its loudness from 0 to 1 | none |
   | `noises` | Sounds that are heard now and then, each from another side | none |
   | `noises.every` | Seconds from one time to the next, anywhere between the two | `[15, 45]` |
   | `noises.fights` | `true`: also while people fight | silent in a fight |
   | `loud` | 0 to 1 | 0.5 |
   | `muffle` | Nothing higher gets through, in Hz: a wall, or a long way | clear |
   | `hours` | From when to when. `[20, 6]` is the night | always |
   | `room` | A kind from `mix.yaml`, or one of your own | open air |

2. For a part of the scene, give an area a `sound`. It is the same list as for music, so an area can have one of them or both:

   <!-- from: scenes/festival-green.yaml -->
   ```yaml
   - key: tent
     name: Under the canvas
     shapes: [{ at: [28, 5], size: [8, 6] }]
     sound: { room: chamber }
   ```

   The leader of the party decides where one is. Beds, noises and room are each taken from the smallest area that says something about it, or else from the scene. `beds: {}` and `noises: []` make it quiet.

3. Turn the room, if none of the kinds fits. `like` names the one it begins with:

   ```yaml
   room: { like: cave, high: -8, seconds: 5 }
   ```

   | Field | What it means |
   |---|---|
   | `low`, `mid`, `high` | The equalizer, -24 to 12 decibels |
   | `reverb` | How loud the echo is, 0 to 1 |
   | `seconds` | How long it lasts |
   | `after` | Seconds until it begins. A large room answers later |
   | `bright` | The echo has nothing above this many Hz. Earth and cloth swallow what is high, stone gives it back |

   Steps, blows, weather, beds and noises go through the room. Music, voices and dice do not.

4. A kind for the whole game, and the ducking, are in `sounds/mix.yaml`. A game has a file of its own: what it says counts, and the rest stays as in the engine.

   ```yaml
   # sounds/mix.yaml
   rooms:
     tin-shed: { name: Tin shed, low: -4, high: 3, reverb: 0.35, seconds: 0.6, after: 0.005, bright: 9000 }
   ducking: { by: [thunder-near, collapse], up: 1.5 }
   ```

   | Field of `ducking` | What it means | Engine |
   |---|---|---|
   | `voices` | Spoken lines in conversations and remarks make the others step back | `true` |
   | `calls` | Calls in a fight do it too. They come with every other blow, so the music pumps | `false` |
   | `by` | Sounds, by name, that do the same | `[thunder-near]` |
   | `music`, `around` | What is left of the music, and of everything that never stops | 0.5, 0.65 |
   | `down`, `up` | Seconds to step back, and to come again | 0.15, 0.9 |

5. Or do all of it in the Studio, with your ears. It writes the same files:

   - Open the scene. **Sound** in the panel on the right has what never stops, what is heard now and then, and the room. **▶ Hear the place** plays it without starting the game, **Clap** shows the echo.
   - **Draw an area** (or **Music and sound area** in the palette) for a part of the scene. What an area does not say is as in the scene, and **Nothing of that here** makes it quiet.
   - **Keep** makes a room that you have turned yourself a kind for the whole game.
   - **Ducking** says who makes music and surroundings step back, how far, and how fast they return.

6. How loud everything is, in the whole game, is in the same file. The **Mixer** of the Studio writes it, below. 1 is as it is, 2 twice as loud, and at most 4:

   ```yaml
   # sounds/mix.yaml
   groups: { steps: 0.7, voices: 1.2 }
   sounds: { rain-evening: 0.6 }
   tracks: { tavern: 0.8 }
   voices: { hedda: 1.3 }
   ```

   | Field | Names |
   |---|---|
   | `groups` | `voices`, `music`, `places` (weather, beds, noises), `steps`, `fights`, `magic`, `dice` |
   | `sounds` | Sounds. What borrows its recordings from another one changes with it |
   | `tracks` | Tracks, not lists |
   | `voices` | The voice of a hero, or else the character without `character.`, or `narrator` |

   Group and name count together, on top of what `sounds.yaml`, the scene and the player say. For one place only: `loud` beside `calm`, `fight` and `around` in the `music` of a scene or an area, and `loud` of each bed and noise.

7. Press **Mixer** at the top while you play, or in the sections Music and Sound while you edit. **Heard just now** has whatever sounds, the newest first, each with a slider: play until something is too loud, and turn it down where you stand. It counts while you move it, and is written into `sounds/mix.yaml` of the game when you let go. A page on the web cannot write there; it keeps the changes in the browser, and **Copy what I have changed** gives you the text.

## Check

```sh
npx vitest run packages/crpg/test/soundscape.test.ts apps/studio/test/place-sound.test.ts   # in a game: pnpm check
pnpm validate
```

`pnpm validate` names a room that does not exist. Then listen: **Hear the place**, **Clap**, and walk through it with Play.

## Pitfalls

- Do not put steps, blows or beds into `by`: the music would pump. Only what is really in front belongs there. A sound played at less than a quarter of its loudness never makes anybody step back.
- The player can turn the ducking off (Options, **Step back for voices**), and chooses how loud music is during conversations. Do not rely on either.
- A missing recording is no mistake: it stays silent. The panel says so.
- Cut and level recordings before: beds about 10 decibels quieter than voices, and the same sound twice in a row is noticed, so make two takes of a noise.
- Nothing of this is in the state of the game, and it takes nothing from its dice.
