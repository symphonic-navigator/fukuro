# Add music to a scene

Use this when a place shall have its own music, another one for fights, or a sound that never stops, such as a fire.

## Files

| File | What you do there |
|---|---|
| `assets/heroes/files/music-<name>.mp3` | The recordings. The folder is not in the repository |
| `scenes/<scene>.yaml` | The field `music` |
| `apps/studio/src/game/music.ts` | Only when you want another mix: how loud each track is while people talk or fight |

## Steps

1. Put the recordings into the folder: stereo, about 112 kbit, one to two minutes. The end fades into the beginning by itself.
2. Name them in the scene:

   <!-- from: scenes/dry-cellar-tavern.yaml -->
   ```yaml
   music: { calm: tavern, fight: brawl, around: hearth }
   ```

   | Field | When it sounds |
   |---|---|
   | `calm` | While nobody fights. During a conversation it steps back to a third |
   | `fight` | From the first blow to the last. Without it the calm music goes on |
   | `around` | All the time, under the music |

## Check

```sh
npx vitest run apps/studio/test/music.test.ts
pnpm dev       # open the scene, press Play; Settings has a slider for music
```

## Pitfalls

- Browsers stay silent until the first click. Play is one.
- A missing recording is no mistake. Nothing sounds, and nothing is said about it.
- There is no music while a scene is edited.
- Music with singing fights with the voices. Take instruments only.
