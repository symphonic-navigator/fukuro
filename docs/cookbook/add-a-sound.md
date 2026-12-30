# Add a sound, or change how one sounds

Use this when a game shall have a sound of its own, when one of the engine shall sound different, louder or not at all, or when code shall play one. Steps, blows and spells have names of their own: [make-steps-and-blows-heard.md](make-steps-and-blows-heard.md). Music is something else: [add-music-to-a-scene.md](add-music-to-a-scene.md). To let a place sound of something, no code is needed: [design-the-sound-of-a-place.md](design-the-sound-of-a-place.md).

## Files

| File | What you do there |
|---|---|
| `sounds/<name>-<take>.mp3` | The recordings (also `ogg`, `opus`, `m4a`, `flac`, `wav`). Git ignores them in the engine |
| `sounds/sounds.yaml` | How loud and how high each one is |
| `apps/studio/src/sound.ts` | `playSound` for a single one, `playAmbience` for what goes on and on |

The folder `sounds` of the engine is for every game. A game and its mods have a folder of the same name, and whoever lies above wins: a game that brings `thunder-1.mp3` replaces all takes of `thunder`.

## Steps

1. Record it more than once. `gong-1.mp3`, `gong-2.mp3` and `gong-3.mp3` are three takes of the sound `gong`; the engine takes turns with them and never plays the same one twice in a row. Cut the silence at the beginning off, or it comes late.
2. Say how it sounds, if it shall not play as it was recorded:

   ```yaml
   # sounds/sounds.yaml
   gong: { loud: 0.6, pitch: 0.9, vary: 0.03 }
   small-gong: { takes: gong, pitch: 1.6 }
   ```

   | Word | What it means | Without it |
   |---|---|---|
   | `loud` | 1 is as recorded, 0 is silent | 1 |
   | `pitch` | 2 is twice as fast and an octave higher | 1 |
   | `vary` | So much each time differs, 0.1 is a tenth up and down | 0.06 |
   | `takes` | Sounds like this other one, with the rest of the line on top | its own recordings |

   With your ears instead: the **Mixer** of the Studio, in [design-the-sound-of-a-place.md](design-the-sound-of-a-place.md). It comes on top of this file.

3. Code of the Studio plays it by its name:

   ```ts
   playSound('gong', { loud: 0.8, pan: -0.5, after: 0.3, muffle: 900 })
   playAmbience({ rain: 0.6, wind: { loud: 0.3, muffle: 700 } })
   ```

   `pan` is from -1 (left) to 1 (right), `after` in seconds, and `muffle` lets nothing higher through than so many Hz: a wall, a roof, a long way. `playAmbience` gets everything that shall go on right now. What is not named any more fades out, and changes glide over a second. The end of a recording is laid over its beginning, so it goes round without a seam.

## Check

```sh
npx vitest run apps/studio/test/sounds.test.ts   # in a game: pnpm check
```

## Pitfalls

- A missing recording is no mistake. Nothing sounds.
- `takes` has to name a sound, not a file: `gong`, not `gong-1`.
- The player's setting "Steps, fights and weather" counts for all of them. Never play a sound around it.
- Recordings belong to somebody: [say-what-may-be-done-with-a-game.md](say-what-may-be-done-with-a-game.md).
