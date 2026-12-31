# Join scenes without a seam

Use this when the party shall walk from one scene into the next without a dark picture: out of the village, into the wood. For a cave or a deep cellar, a [passage](lead-to-another-scene.md) is better.

## Files

| File | What you do there |
|---|---|
| `scenes/<region>.yaml` | One plain scene for each region. It can still be played by itself |
| `scenes/<whole>.yaml` | The joined scene: `regions` |
| `code/assets/<place>/scape.ts` | Only if a landscape shall lie somewhere else than at [0, 0] |

## Steps

1. Build each region as a scene of its own, at most 80 squares on a side. Leave the edges free where one shall walk across.

2. Name them in a scene that has nothing else, or only what belongs to all of them:

   <!-- from: scenes/mill-and-wood.yaml -->
   ```yaml
   regions:
     - { scene: mill-yard, at: [0, 0] }
     - { scene: mill-wood, at: [30, 0] }
   ```

   `at` is the outer corner of the region in the joined scene, in whole squares. `size` has to hold them all, up to 240 on a side. In the Studio: **Regions** on the right, then **Add a scene, without a seam**. The button with the name of a region opens its file. There the regions beside it are shown too, behind a golden line: fit fences, paths and trees to them. **Show what lies beside it** turns that off. Only what the open file says itself can be changed.

3. What comes from where:

   | From the joined scene | From the regions |
   |---|---|
   | `name`, `story`, `mood`, `light`, `hour`, `begins`, `rest`, `swap`, `look`, `shows`, `ground-name`, `rotation` | Everything that stands somewhere, hills, groups, patrols, fights, factions, `items`, `territories`, and `danger`, `tags` and `comers` for their own piece |
   | `floor`, wherever no region lies | `land`, `floor`, `parts` |
   | `music`, wherever a region has none | `music`, as an area as large as the region, and `music-areas` |
   | The party, if it has heroes of its own | Otherwise the party of the first region that has one. The heroes of all others are there only for trying their scene by itself |

   A region names the same `story` as the joined scene, or none.

4. From now on the joined scene is the place. Passages of other scenes, `travel`, `scene/key` in effects, `start` in `game.yaml` and `sceneHost` in the story name `mill-and-wood`, not a region. `pnpm check` says where one is left. Passages from one region to the other are for playing them by themselves: in the joined scene they are gone.

5. A landscape at another place than [0, 0] has to know where it lies. `build` gets that as its second parameter. Take it off in every shader that asks for the place in the world, and say `anywhere: true`:

   ```ts
   const place = (at: readonly [number, number]) => positionWorld.sub(vec3(at[0], 0, at[1]))
   const eye = (at: readonly [number, number]) => cameraPosition.sub(vec3(at[0], 0, at[1]))

   export const HILL: LandAsset = { id: 'land.hill', anywhere: true, /* … */ build: (quality, at = [0, 0]) => { /* materials with place(at) */ } }
   ```

   Nothing else changes. The object is put in its place by the stage, and camera, lamps and people in `update` are counted from its own corner.

6. Was a region out in the world already, in a release? Then saves know its name. This step moves them, if the region lies at [0, 0]:

   ```ts
   // saves.ts
   (save) => {
     if (save.place === 'mill-yard') {
       save.place = 'mill-and-wood'
       // The map of what was seen counts squares row by row, and the rows are longer now.
       save.tale.story.world.explored = null
     }
     return save
   },
   ```

   The people of the other regions come by themselves. More: [bring-old-saves-up-to-date.md](bring-old-saves-up-to-date.md).

## Check

```sh
pnpm map mill-and-wood      # all of it from above: is the way across the edge free?
pnpm check                  # a region the party cannot walk into, keys that are there twice, regions on top of each other, ways into a region
npx vitest run packages/crpg/test/regions.test.ts apps/studio/test/regions.test.ts
pnpm dev                    # open the joined scene, press Play, walk across
```

## Pitfalls

- Every key is there only once in all regions: `guard` in the village and `guard` in the wood are two people for the story. Nobody is renamed in secret, `pnpm check` says which. Heroes who stay out do not count.
- A landscape that is drawn beyond its own edge lies on top of its neighbour. Let it end where a neighbour begins.
- `mood` is one for all of them. A dark wood beside a bright village needs its own lamps or shade, not another mood.
- All regions are awake at once. Up to 160 × 80 squares and 150 people that is cheap. Measure beyond that: [find-out-what-is-slow.md](find-out-what-is-slow.md).
- A fight without `with` in a region counts only for the people of that region.
