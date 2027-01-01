# Let a house open for whoever is in it

Use this when a landscape of your own has a house one can walk into. While somebody of the party is inside, its roof is gone, and so are the floors above them and the walls toward the camera. `openHouses` says which. Your landscape draws it.

Floors and walls that a scene puts up itself need none of this: [build-on-several-floors.md](build-on-several-floors.md).

## Files

| File | What you do there |
|---|---|
| `code/assets/<place>/shape.ts` | The house as numbers: middle, size, turn, floors |
| `code/assets/<place>/scape.ts` | `update` asks which houses are open and lowers their parts |

The landscape itself: [design-a-place.md](design-a-place.md).

## Steps

1. Say where the house stands. `size` is the room within the walls, `turn` is in radians. With 0 the front looks toward the greater y. `floors` says how high each floor lies, the lowest first. With one floor leave it out.
2. Ask in `update(now, camera, lamps, people)`:

   ```ts
   import { openHouses } from '@fukuro/game/land'

   const INN = { at: [16, 14], size: [11, 8], turn: 0.13, floors: [0, 2.4] } as const
   const opening = openHouses([INN]) // once, in build
   // In update:
   const gaze = camera.getWorldDirection(new Vector3())
   const open = opening(people, Math.atan2(-gaze.x, -gaze.z), (house, leader) => hides(house, leader, camera.position))
   const inn = open.get(INN) // undefined: closed, roof and all
   ```

3. Draw nothing above `inn.storey`. That is the floor the party is on, from 0, and whoever leads counts first. With one floor only the roof goes.
4. Take down the walls in `inn.low`: `front`, `back`, `left`, `right`. Leave half a square of them, so that one sees where they stand. The others stay up to their top.
5. Say with the last argument whether the house stands between the camera and somebody behind it. Then it opens for them, too. Leave it out if that cannot happen.
6. Let heights move softly to their goal, and the first time at once.

## Check

```sh
npx vitest run packages/render/test/open-houses.test.ts   # what opens, and when
pnpm dev                                                  # walk in, zoom from far to near, turn, walk out
```

## Pitfalls

- Never let the distance or the tilt of the camera decide whether a house is open. The roof comes back while somebody zooms.
- The house stays open on the doorstep and while a friend is still in there. Only turning the camera chooses other walls.
- In the editor nobody leads. To see into the house there, pass one person in the middle of the picture: `[{ x, y, leads: true }]`.
- Rain in front of the open room looks like a leaking roof. Keep it out of the picture there.
