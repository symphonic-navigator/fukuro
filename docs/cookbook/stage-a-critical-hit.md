# Stage a critical hit, or a blow of your own

Use this to change how critical hits look, to show another blow the same way, or to play one again with a longer flight of the camera.

This happens by itself:

- When a critical hit lands, time nearly stands still just before it. The camera comes close and goes around until it sees both from the side. Then sparks fly, the number appears, and everything goes on.
- In a fight this costs about 0.3 seconds more than every other blow.
- An arrow is followed on its way, and leaves ripples in the air.
- A critical attack of opportunity only comes closer, without going around. Somebody is running past, and that goes on.
- The camera looks for a side where nobody stands before them and no wall is behind it. It stays in the room and out of the ground.
- Skipping ends it at once. It does not begin while somebody else holds the camera or the player has moved it: then only time slows down.
- Players choose in the options, page "Game", "Critical hits": slow motion, short; slow motion, all around; like every blow. Who has asked their system for less motion begins with the last one. Where the camera follows nobody, it stays where it is.

## Files

| File | What you do there |
|---|---|
| `game.yaml`, `scenes/<name>.yaml` | `combat: { criticals: false }` leaves it out |
| `apps/studio/src/game/cues.ts` | `staged` on a `strike` or a `projectile`: this blow is staged |
| `packages/render/src/flight.ts` | `SHORT`, `NEAR` and `GREAT`: how long, how close, how far around. Pure numbers |
| `packages/render/src/stage.ts` | `#stageBlow` plays it |
| `packages/render/src/tempo.ts` | `tempo.hold`: slow motion for anything else |

## Steps

1. A game or a scene without it, for the whole game under `settings`:

   ```yaml
   combat: { criticals: false }
   ```
2. Another blow that should look like this gets `staged` in `cuesFor`. `usual` is what the player has chosen, `near` only comes closer:

   ```ts
   add({ type: 'strike', who: event.attacker, target: event.target, style: 'swing', staged: 'usual' })
   ```
3. Say it exactly if you want it otherwise. This counts whatever the player has chosen, so keep it for places where somebody has asked to see it:

   ```ts
   staged: { ...GREAT, seconds: 5, turn: 300 }
   ```

   | Of the staging | What it is |
   |---|---|
   | `seconds` | Until the blow lands, on the clock on the wall. A blow that takes longer by itself gets its time |
   | `after` | How long the picture stays after that |
   | `turn` | The camera goes around at least so far, in degrees, and on to the next good side. 0: it only comes closer |
   | `close` | How near it comes, in squares. For giants it stays farther away by itself |
   | `tilt` | How far it looks down in the end, in degrees |
4. To show a fight that is over once more, make its cues with the long flight for all critical hits, and play them:

   ```ts
   await stage.play(cuesFor(events, after, content, { critical: { ...GREAT, seconds: 4 } }))
   ```

## Check

```sh
npx vitest run packages/render/test/flight.test.ts packages/render/test/tempo.test.ts apps/studio/test/serious.test.ts   # all green
pnpm dev   # begin a fight, press F4, choose 20 for the next roll and let it stay, and strike
```

## Pitfalls

- What follows a staged blow begins when it lands, not when the arm is down again. Cues that move the camera or a figure wait until the picture is over: `WAITS` in `stage.ts`.
- Only one blow at a time is staged. Of several that land together the first one is.
- A longer `seconds` in `SHORT` is felt in every fight. Keep it under one second with `after`.
- Nothing may count on a wall clock in your own cues: in slow motion their time goes slower too, and that is right.
