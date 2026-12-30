# Add music to a scene

Use this when a place, or only a part of it, shall have its own music, another one for fights, a list of tracks, or a sound that never stops, such as a fire.

## Files

| File | What you do there |
|---|---|
| `music/*.mp3` | The recordings (also `ogg`, `opus`, `m4a`, `flac`, `wav`). Git ignores them in the engine |
| `music/<list>.yaml` | A list of tracks |
| `scenes/<scene>.yaml` | The fields `music`, `music-areas` and `hour` |
| `apps/studio/src/game/music.ts` | Only when you want another mix: how loud each track is while people talk or fight |

`scenes/festival-green.yaml` is a small, complete example.

## Steps

1. Put the recordings into the folder `music` of the game. A track is called like its file, in small letters and with hyphens: `Heavy Song (Live).mp3` is `heavy-song-live`. The end of a track fades into the next one by itself. Recordings `music-<name>.mp3` in `assets/heroes/files` are tracks too, called `<name>`.

2. If several tracks shall take turns, write a list. Scenes name it like a track. In the Studio: **Lists of tracks** in the panel of the scene.

   <!-- from: music/green-by-night.yaml -->
   ```yaml
   name: The green by night
   order: shuffle
   tracks: [brawl, tavern]
   ```

   `order` is `in-turn` (one after the other, then from the beginning) or `shuffle` (each one once, then shuffled anew, never the same twice in a row).

3. Name the music in the scene:

   <!-- from: scenes/dry-cellar-tavern.yaml -->
   ```yaml
   music: { calm: tavern, fight: brawl, around: hearth }
   ```

   | Field | When it sounds |
   |---|---|
   | `calm` | While nobody fights. During a conversation it steps back to what the player has chosen, a third unless changed |
   | `fight` | From the first blow to the last. Without it the calm music goes on |
   | `around` | All the time, under the music |

   Each of them is a track, a list, `silence`, or a script.

   `loud: 0.7` beside them makes all music of this scene quieter; an area says its own. How loud one track is everywhere: the **Mixer**, in [design-the-sound-of-a-place.md](design-the-sound-of-a-place.md).

4. For a part of the scene, draw an area: **Music and sound area** in the palette of the Studio, or **Draw an area** in the panel of the scene. In the file:

   <!-- from: scenes/festival-green.yaml -->
   ```yaml
   - key: fire
     name: By the fire
     shapes: [{ at: [18, 5], size: [5, 5], round: true }]
     music: { around: hearth }
   ```

   - `at` is the middle and `size` the width and depth, in squares. `turn` in degrees and `round` are optional. Several shapes make one area.
   - `heights: [8, 20]` keeps it to floors between these heights, in feet.
   - The leader of the party decides. Where areas overlap, the smallest one counts.
   - What an area does not say is as in the scene. `calm: silence` makes it quiet.

5. By night another music than by day needs no code. `hour` says what time it is when the game begins; without it noon, with the mood `night` 23, and with `dusk` 19.

   <!-- from: scenes/festival-green.yaml -->
   ```yaml
   music: { calm: { script: by-hour, params: { day: green-by-day, night: green-by-night } } }
   ```

   `day-begins` (6) and `night-begins` (20) can be given too. Anything else that shall decide: [add-a-music-script.md](add-a-music-script.md).

## Check

```sh
npx vitest run apps/studio/test/music.test.ts apps/studio/test/story.test.ts   # in a game: pnpm check
pnpm dev       # open the scene, press ▶ beside a music, then Play; Settings has a slider for music
```

## Pitfalls

- Browsers stay silent until the first click. Play is one.
- A missing recording is no mistake. Nothing sounds, and only the panel says "no recording". A misspelled name looks the same.
- A list and a recording must not have the same name.
- During a fight the area stays the one where it began.
- The clock moves with the game: six seconds per round, and by the effect `advance-clock` and by rest. It does not change the light.
- Recordings belong to somebody. Whatever is put into a page or a repository that others can open needs a license for it.
- Music with singing fights with the voices. Take instruments only where people talk.
