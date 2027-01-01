# Let somebody burn in a cartoon

Use this when whoever dies on some ground shall go the way they go in an early cartoon: up in the air with the seat of their trousers on fire, around in circles, black as soot with two blinking eyes, and then a small heap of ashes that still looks at you. Nobody gets hurt in a picture here.

The lava of the engine does it by itself, for every creature and every hero. You need this recipe to give somebody words for it, for lava of your own, or to switch it off.

## Files

| File | What you do there |
|---|---|
| `content/creatures/<name>.yaml` | `look.cries.burnt`: what they scream, and what the ashes say |
| `content/grounds/<name>.yaml` | `look.ends: burnt`: whoever dies here burns like that |
| `assets/heroes/files/<voice>-burnt-<take>.mp3` | The same, recorded: [give-a-story-voices.md](give-a-story-voices.md) |
| `sounds/burnt-<name>.mp3` | The sounds: [make-steps-and-blows-heard.md](make-steps-and-blows-heard.md) |

## Steps

1. Give them one or two lines. The first stands over them while they run, the second over the heap.

   ```yaml
   look: { asset: figure.beast, voice: cook, cries: { burnt: ["HOT! HOT! MY APRON!", "Well done."] } }
   ```

2. Is it ground of your own? Say it in its look.

   ```yaml
   look: { like: fire, color: "#8a4bff", ends: burnt }
   ```

   Ground that is laid over lava as a version of it says it too. Without `ends` they fall over as everywhere else. To switch it off for the lava of the engine: `change: ground.lava` with a `look` that has no `ends`, see [change-what-the-engine-brings.md](change-what-the-engine-brings.md).
3. Record it, if they have a voice. One file has both lines, and it begins with the cue. It lasts 6.7 seconds:

   | Second | What happens |
   |---|---|
   | 0.2 | They shoot into the air. The screaming begins |
   | 1.1 | They run in circles |
   | 3.7 | Black as soot. Be quiet here, the eyes do the work |
   | 4.6 | They fall apart |
   | 4.8 | The ashes speak |
   | 6.4 | The eyes close |

   A voice without this recording calls what it has for `down`.
4. Somebody in a sequence or a scene of your own can burn as well: the cue of the stage is `{ type: 'burnt', who, cries }`. With `stays: 'lying'` they fall over and become no heap.

## Check

`pnpm check` names words that do not exist and lines that are missing. Then push somebody into the lava in the Studio and look at it. Skip it once too: the heap has to be there at once.

## Pitfalls

- It counts where they die, not of what. Whoever is beaten on lava burns as well. Whoever crawls out and dies beside it does not.
- Heroes never become a heap. They fall over, because somebody may still help them.
- It takes as long in a fast game as in a slow one. It is a joke, and jokes need their time. Whoever does not want to wait can skip it.
- Keep it harmless: shouting, swearing and smoke, never wounds.
