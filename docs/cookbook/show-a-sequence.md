# Show a sequence

Use this when the game shall take the camera for a moment: a gate falls, somebody arrives, a place introduces itself. Afterwards the camera is back where the player had it.

## Files

| File | What you do there |
|---|---|
| `stories/<name>/sequences.ts` | The sequences: what each one changes, and what it shows |
| `stories/<name>/host.ts` | Hands them over, so that `pnpm story check` knows their names |
| `stories/<name>/*.yaml` | Starts them |

## Steps

1. Write the sequence. `effects` is what changes, `show` is what there is to see. Keep the two apart.

   <!-- from: apps/studio/test/falling-gate/sequences.ts -->
   ```ts
   import type { Sequence } from '@fukuro/crpg'

   export const sequences: Record<string, Sequence> = {
     'gate-falls': {
       doc: 'The gate falls shut, and somebody stands in front of it.',
       params: { slowly: 'flag' },
       // What changes, in this order. Everybody gets all of it, whether they watch or not.
       effects: [
         { do: 'set-object', with: { object: 'gate', to: 'closed' } },
         { do: 'arrive', with: { character: 'character.warden' } },
       ],
       // What there is to see.
       async show(stage) {
         await stage.look({ on: 'gate', rotation: 30, tilt: 25, zoom: 12 }, stage.with['slowly'] ? 3 : 1.5)
         stage.next() // The gate.
         await stage.wait(0.6)
         stage.next() // The warden.
         await stage.look({ on: 'character.warden', zoom: 5 }, 2)
         await stage.wait(1)
       },
     },
   }
   ```

   | On the stage | What it does |
   |---|---|
   | `look({ on, rotation, tilt, zoom }, seconds)` | Moves the camera. `on` is a character, `speaker`, the key of a spot or an object, or `[x, y]`. What you leave out stays. Without seconds it is a cut |
   | `wait(seconds)` | Holds the picture |
   | `move(who, movement)` | Somebody does a [movement](make-a-movement.md) once, such as `await stage.move('character.warden', 'curtsy')`. It goes on when the movement is over; without `await` other things happen meanwhile. `who` is a character, or `speaker` for whoever leads the party |
   | `walk(who, { from, to, run })` | Somebody walks or runs, around walls and through doors, until they are there. `from` and `to` are a character, `speaker`, the key of a spot, an object or a passage, or `[x, y]`. What you leave out is where they stand. Only for the eyes: see "Let somebody come running" below |
   | `say(bark, { on, height })` | Somebody says the lines of a [bark](../authoring/story.md) that fit, heard and read over their head, such as `await stage.say('bark.help')`. It goes on when the last one is said; without `await` other things happen meanwhile. `on` puts the words elsewhere: a character, the key of a spot, an object or a passage, or `[x, y]`; `height` is in feet above it. The story does not count it as said |
   | `hide(who)` | Somebody is not seen until `hide(who, false)`, or until the sequence is over: they are in a cupboard, or something else stands in for them. They can still speak. `hide('party')` takes everybody in the party out of the picture, for a close-up without backs in the way |
   | `sound(name, { loud, pitch, muffle })` | Plays a [sound](add-a-sound.md) and does not wait for it, such as `stage.sound('gong', { pitch: 0.7 })` |
   | `next()` | The next one of `effects` happens now. Those without a `next()` happen at the end |
   | `with` | What the story said |
   | `signal` | An `AbortSignal` for sounds of your own. It aborts when the sequence is over, however it ended |

   The button **Camera** (key C) shows rotation, tilt and zoom of what you see, in the same numbers.

2. Hand them to the host of the story:

   ```ts
   import { sceneHost } from '@fukuro/stories'
   import { sequences } from './sequences.ts'

   export const { host, casts, definitions } = sceneHost(import.meta.url, 'first-scene', { sequences })
   ```

3. Start it where the story can start something: in the effects of an option, a node or a reaction. Its outcome is always `done`.

   <!-- from: apps/studio/test/falling-gate/story.yaml -->
   ```yaml
   effects: [{ set: state.gate-shut, to: true }, { start: gate-falls, with: { slowly: false } }]
   then: { done: too-late }
   ```

   In a node, `effects` can start one too. Then it waits until the conversation is over, however it ends.

You never put the camera by or fetch it back. The engine does (`camera.push(true)` and its counterpart in `packages/render/src/camera.ts`), however the sequence ends:

| How it ends | What the player has then |
|---|---|
| Watched to the end | All effects |
| Skipped: Space, Enter, Escape, A or B on a controller, the button | All effects, at once |
| `show` throws an error | All effects, and a message |
| An effect fails | The game as it was before the sequence, and a message. A conversation that waited for it is over |
| The player leaves or loads another game | Nothing of it |

**Let somebody come running.**

`stage.walk` is only what one sees. Where somebody stands afterwards is an effect, `go-to`, so that whoever skips finds them at the same place. `to` is `party`, for a place beside whoever leads it, `home`, for their own place in the scene, or the key of a spot, an object or a passage.

```ts
'warden-comes-running': {
  doc: 'The warden runs up to the party.',
  params: {},
  effects: [{ do: 'go-to', with: { character: 'character.warden', to: 'party' } }],
  async show(stage) {
    stage.next() // From now on the game knows the warden beside the party.
    void stage.look({ on: 'speaker', zoom: 11 }, 1)
    await stage.walk('character.warden', { from: [14, 2], run: true }) // And here one sees how they got there.
  },
},
```

Somebody goes away the other way round: `await stage.walk(who, { to: [14, 2], run: true })` first, and `go-to` with `to: home` after it. Let them begin and end where the camera does not look. Whoever is to be there at all needs `arrive` before it.

**Stay in a movement.**

`stage.move` shows a movement once, and then it is over. Whoever shall sit on the ground, kneel or hold a hand for the whole conversation that follows gets an effect, `stay-in`. They stay until `get-up`, or until they walk or fight. A save keeps it.

```ts
'friend-sits-down': {
  doc: 'The friend sits down beside the warden, and both look at the gate.',
  params: {},
  effects: [
    // Exactly there, looking toward greater y. Whoever stands in the way makes room.
    { do: 'go-to', with: { character: 'character.warden', to: [9.5, 7.2], facing: 0, exactly: true } },
    { do: 'stay-in', with: { character: 'character.warden', movement: 'sit-on-the-ground' } },
    // The party steps aside, out of the picture.
    { do: 'gather', with: { to: [6, 8], toward: 'character.warden' } },
    // Shoulder to shoulder: at the left hand of the warden, looking where the warden looks.
    { do: 'go-to', with: { character: 'character.friend', to: 'character.warden' } },
    { do: 'stay-in', with: { character: 'character.friend', movement: 'sit-on-the-ground' } },
  ],
  async show(stage) { stage.next(); stage.next(); stage.next(); stage.next(); stage.next(); await stage.wait(4) },
},
```

- The movement says when they stay: between its marks `stays` and `rises`, again and again. See [make-a-movement.md](make-a-movement.md).
- From one `stay-in` into another they glide over. Let the second begin as the first one stays.
- Write `stay-in` into the node that follows, too. Done twice it changes nothing.
- `{ do: get-up, with: { character: … } }` in a later node lets them do the rest of it. `{ do: go-to, with: { character: …, to: home, walks: true } }` sends them back to their own place on their own feet, once the conversation is over.
- Hands of two people meet where both movements say so. Shoulder to shoulder is 0.45 squares, 69 cm: a hand 34 cm `outward` is in the middle.

**Beaten without a fight.**

Somebody falls into a well, or is turned to stone. They are gone for good, and what they had shall not be missed. `leave-behind` lays it where they stand, and [the loot opens by itself](add-loot.md) if the game wants that after a fight. A conversation that follows waits until the window is closed.

```ts
effects: [
  { do: 'leave-behind', with: { character: 'character.warden' } },
  { fate: 'character.warden', becomes: 'departed' },
],
async show(stage) {
  await stage.move('character.warden', 'stagger')
  stage.hide('character.warden')
  await stage.say('bark.from-the-well', { on: 'well', height: 2 })
},
```

Write the same two effects into the node that follows, too. Done twice they change nothing, and the check, which plays without sequences, finds the loot there.

## Check

```sh
npx tsc --noEmit                # the types of sequences.ts
pnpm story check stories/<name>
pnpm check                      # in a game: says which effects speak of something that does not exist
pnpm dev                        # watch it once, and skip it once
```

## Pitfalls

- A thing that shall appear before the eyes of the player must not appear earlier, while the camera still looks elsewhere. Let a state hold it back: the story sets `state.gate-waits` where it starts the sequence, an effect of the sequence sets it to false, and the scene shows the thing when it is false. Saves from before have it false, too.
- What the story needs belongs into `effects`, never into code in `show`. Whoever skips does not see `show`.
- `pnpm story check` plays the story without the effects of sequences. So set states in the option that starts the sequence, as above, or in the node after it. Otherwise it warns that nothing ever changes them. `effects` of a sequence can be any effect, but it is the place for what one sees happen.
- Import only types and your own files in `sequences.ts`. The check reads it without a browser, so touch `document` or `Audio` only inside of `show`.
- Time stands still for everybody while a sequence runs, and nobody can start a fight in it. Let `{ start: fight, … }` follow it.
- `pnpm movement` lists the movements there are. A name that does not exist ends the show, with a message, and only when somebody watches it: so watch it once.
- Whoever sits, lies on the ground, is not there, or has a figure with clips of its own (a wolf, a goblin) leaves `move` out, and the show goes on at once.
- A game saved in the middle begins the sequence anew.
