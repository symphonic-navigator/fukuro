# Add a place that is one whole landscape

Use this when walls and furniture from the palette are not enough: a cave, a tavern, a ship. A landscape draws itself, lights itself, and says which squares are open.

## Files

| File | What you do there |
|---|---|
| `assets/base/src/<place>/shape.ts` | The place as numbers: size, furniture, lights, and `blocks(x, y)`. No graphics |
| `assets/base/src/<place>/scape.ts` | The `LandAsset`: `build(quality)` makes the meshes, `update` moves what moves |
| `assets/base/src/index.ts` | Add it to `BASE_ASSETS` |
| `scenes/<scene>.yaml` | `land`, `mood`, `rotation`, `parts` |

`assets/base/src/tavern` is a room, `assets/base/src/cave` is ground that rises and falls.

A game keeps its places in its own folder: the same files under `code/assets/<place>`, and the `LandAsset` in the `assets` of `code/index.ts` ([add-game-code.md](add-game-code.md)). Then import from `@fukuro/game/three`, `/tsl` and `/land` in place of `three`.

## Steps

1. Write `shape.ts` first. Everything counts in squares. The rules only ask `blocks`:

   <!-- from: assets/base/src/tavern/shape.ts -->
   ```ts
   export function blocks(x: number, y: number): 'none' | 'movement' | 'sight' {
     if (x < 1 || y < 1 || x > SIZE[0] - 1 || y > SIZE[1] - 1) return 'sight'
   ```

   Give `blocks` the outline that is drawn, without a margin: figures keep the width of their ring from it by themselves, wherever there is room. Where a way is narrow, such as a door, they still go through. The ground is looked at four times per square each way, so give a thin post a radius of at least 0.18, or it is missed. Something flat that one stands on, such as a doorstep, belongs into `height`, not into `blocks`.

2. Build the meshes from the same numbers. For a room take the `Builder` in `tavern/geometry.ts`: `box`, `lathe` and `stone` collect everything in few meshes, and `build()` puts the steady light on every corner.
3. Fill in the `LandAsset`:

   | Field | Meaning |
   |---|---|
   | `size`, `blocks`, `rough`, `height` | What the rules and the feet need |
   | `rise(x, y)` | Only if somebody stands higher or lower and it counts, such as on a ledge with a room below: how many feet above 0 the ground lies for the rules. A square is five feet and one unit wide, so `height` 1.4 is `rise` 7. Without it the place is flat for the rules, whatever `height` draws. More than 1.5 feet from one quarter of a square to the next is a step nobody takes: that is an edge one can be pushed over. A `floor` of the scene can lie above such ground, and a `trapdoor` in it lets people down: [build-on-several-floors.md](build-on-several-floors.md) |
   | `glow(x, y)` | Steady light for whoever stands there, and from where it comes |
   | `seats` | Benches and stools somebody can sit on, by name: [let-somebody-sit.md](let-somebody-sit.md) |
   | `lamps` | Real lamps for the figures. The landscape itself does not have to use them |
   | `mood` | The name of the light that the editor chooses with it. For one of your own: [add-to-the-lists.md](add-to-the-lists.md) |
   | `parts` | Things that can change, with every way they can look: `{ 'cellar-door': ['closed', 'open', 'broken'] }` |
   | `anywhere` | It can lie beside other regions, because its shaders take off the place it is told: [join-scenes-without-a-seam.md](join-scenes-without-a-seam.md) |
   | `shelter(x, y)` | Whether one is out of the rain there. The [weather](make-weather.md) sounds different under a roof |
   | `build(quality, at)` | Gives `object`, `update(now, camera, lamps, people)`, `setParts(parts)` and `dispose()`. With pictures of your own, such as a reflection, also `resize(share)`. With light of your own also `setSky({ level, from })`: lightning, see [make-weather.md](make-weather.md). With files of your own, such as models, also `files()`: how many there are, and how many are still on their way. [The loading screen](show-what-is-loading.md) waits for them |

4. For ground, walls and weather take the tools in `packages/render/src/land`. Games import them from `@fukuro/game/land`:

   | Tool | For what |
   |---|---|
   | `noise`, `layers`, `cells`, `random`, `smooth` | Shapes that look grown. The same place always gives the same number |
   | `cloudy`, `ridges`, `pebbles`, `bakeTile`, `bakeTiles` | Textures that repeat without a seam, worked out while loading. `bakeTiles` puts several in one texture, so one material can draw wood, stone and straw |
   | `rainfall` | Rain around the middle of the picture. `lit` lets drops shine near lamps, `open` keeps them out from under roofs. Call `update(camera)` before each picture |
   | `rainRings` | Rings of drops on water and puddles, to be added to the normal |
   | `tiled` | Pieces of a mesh, so that only those in the picture are drawn |
   | `lookedAt` | Where the camera looks on the ground |
   | `swayed` | Grass, leaves, reeds: whatever a shader moves in the wind |

   **Grass in the wind** goes through `swayed`, never straight into `positionNode`. It is asked twice, for now and for one picture ago:

   ```ts
   const lawn = swayed(new MeshStandardNodeMaterial(), (seconds) => positionGeometry.add(vec3(sin(seconds.add(positionGeometry.x)).mul(0.05), 0, 0)))
   ```

   Then the soft corners leave it alone, and **Steady edges** knows where every blade was. Begin with `positionGeometry`, and take the time from `seconds`, not from `time`.

   **A sky from a picture:** put `around: { picture, level, seen }` into what `build` gives. `picture` is a texture that goes all the way round, twice as wide as high (equirectangular). It lights every material in the scene from all sides and is mirrored by water and metal, in the place of the plain colors of the mood. `level: 1` is as bright as the picture, `seen: true` shows it behind everything. The picture may come later: set `around` when it is loaded. The sun does not come from the picture, it is that of the mood: let it shine from where the picture has it.

   `mood: dusk` is the light of an evening with clouds. It counts as evening for the music, too. `mood: inferno` is dark above and red from below, for places with lava.

5. Use it in a scene. `rotation` is where the camera begins. `parts` ties a thing to the story: the first rule that holds wins, and without one the part looks as it did at first.

   <!-- from: scenes/dry-cellar-tavern.yaml -->
   ```yaml
   parts:
     cellar-door:
       - { state: state.door-broken, shows: broken }
       - { state: state.cellar-open, shows: open }
   ```

## A house that opens

While somebody of the party is in a house, its roof is gone, and so are the floors above them and the walls toward the camera. `openHouses` says which. Your landscape draws it.

```ts
import { openHouses } from '@fukuro/game/land'

const INN = { at: [16, 14], size: [11, 8], turn: 0.13, floors: [0, 2.4] } as const
const opening = openHouses([INN])
// In update(now, camera, lamps, people):
const gaze = camera.getWorldDirection(new Vector3())
const open = opening(people, Math.atan2(-gaze.x, -gaze.z), (house, leader) => hides(house, leader, camera.position))
const inn = open.get(INN) // undefined: closed, roof and all
```

- `size` is the room within the walls, `turn` is in radians. With 0 the front looks toward the greater y.
- `inn.storey` is the floor the party is on, from 0. Draw nothing above it. `floors` says how high each one lies, counted like `up` of the `people`. Somebody who leads counts first. With one floor leave `floors` out.
- `inn.low` are the walls to take down: `front`, `back`, `left`, `right`. Leave half a square of them, so that one sees where they stand. The others stay up to their top.
- The house stays open on the doorstep and while a friend is still in there. Only turning the camera chooses other walls.
- The last argument is for somebody behind the house. Say `true` if it stands between them and the camera. Leave it out if that cannot happen.
- Let heights move softly to their goal, and the first time at once.
- In the editor nobody leads. To see into the house there, pass one person in the middle of the picture: `[{ x, y, leads: true }]`.
- Floors that a scene puts up itself (`floors`, `walls`) need none of this: [build-on-several-floors.md](build-on-several-floors.md).

## Check

```sh
npx vitest run assets/base/test/tavern.test.ts   # write one like it: every open square can be reached
npx vitest run apps/studio/test/story.test.ts    # scene, parts and story fit together
pnpm dev                                         # look at it in Low, Medium and High, from all four sides
```

## Pitfalls

- Everything in a landscape opens by itself between the camera and the party, and in a fight for everybody who fights: a hole as large as the figure (`packages/render/src/clearing.ts`). Set `userData.stays = true` on a mesh that must not. What is glass or water stays as it is.
- A house somebody can go into is open as long as one of the party is in it: [the next part](#a-house-that-opens). Never let the distance or the tilt of the camera decide that, or the roof comes back while somebody zooms.
- A house that hides somebody outside: cut away the parts between the camera and the one who `leads` among the `people`. The place in the middle of the picture is no good for that: with a flat camera it lies far behind a house, though nobody is hidden. A closed house that hides nobody stays whole. Ask whether the line from the figure to the camera really goes through walls or roof, without a margin: whoever stands close to the near wall is not hidden. Look at it from close and flat, too, and keep the rain out of the picture of the open room as well. Drops in front of it look like a leaking roof.
- A dark place in which the heroes bring the light: `ours` among the `people` says who is one of the party. Let the ground shine around them in the shader, soften it when somebody comes or goes, and leave enemies without. Do not take `leads` for it: in a fight that is whoever acts, also a wolf. A light that the rules know, such as that of a spell, comes with `light` among the `people`: [let-somebody-carry-a-light.md](let-somebody-carry-a-light.md).
- A meadow that flickers, though it looks right in a still picture: the soft corners change with every blade that moves. Use `swayed`. To find out, set **Quality, Soft corners** to None.
- Sparks that burst and vanish on High, and are gone on Low: smooth edges guess what an attribute is beside a triangle, and for a thin blade the guess is far off. `clamp` everything that comes from an attribute before you count with it, most of all before `pow`.
- A reflection draws everything a second time. Leave it out while no water is in the picture, draw it no finer than it is read, and only the part of it that water shows: `frameOf` in the cave.
- Without tiles all of a landscape is drawn wherever one looks. `tiled` cuts a mesh into pieces that three.js can leave out.
- What is worked out while loading keeps the page still. Follow a ray of light only where something can be in its way.
- Leave rain, halos and smoke out of a reflection. Several transparent things over each other become blots in it.
- A square is open if its middle and at least half of it are free. Stools may stand in the way of the eye, but not of the feet: put them near corners of squares.
- Walls between the camera and the room have to go down. `update` gets the camera; the tavern cuts each wall the camera looks over.
- Work out light once and keep it (`tavern/light.ts`). Every real lamp costs each pixel in every picture, and a weak graphics chip feels it.
- Geometry that all levels of quality share must not be thrown away in `dispose()`.
- `build` also runs in tests, without a browser: no canvas, no pictures.
- The stage fades everything away between 60 and 150 units from the camera. Far mountains or a wide lake need `fog = false` on their material, and a haze of their own.
