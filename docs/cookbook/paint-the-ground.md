# Paint the ground

Use this when ground of your game shall look like something of its own: moss, runes, glowing slime, soot. Also to put a sign over ground that is blessed or enchanted, or to draw our water in your way.

What the ground *does* is in [add-a-ground.md](add-a-ground.md). For a color you need no code.

## Files

| File | What you do there |
|---|---|
| `content/grounds/<name>.yaml` | `look` says which paint and which color |
| `code/grounds/<name>.ts` in the folder of the game | A paint of your own |
| `code/index.ts` | Lists it in `grounds`: [add-game-code.md](add-game-code.md) |

## Steps

1. Is one of ours enough? Say it in `look`, and give it a color.

   | `like` | What it is |
   |---|---|
   | `water` | Shallow water with light moving in it |
   | `oil` | A dark film that shimmers |
   | `film` | A smear in the color of the ground. This is what comes if `like` is missing |
   | `ice` | Pale, with cracks |
   | `fire` | Charred ground with embers, and flames. Without a `color` they look like any fire; with one, the flames have it |
   | `web` | Threads |
   | `steam` | Clouds, and nothing on the floor. White without a `color` |
   | `pit`, `spiked-pit`, `acid-pit`, `hungry-pit` | Holes: walls of earth, with spikes, with a glowing pool, and walls that chew. For ground with `deep` |

   `sign` puts another paint over it, in `signColor`: for blessed water that is still water. With `like: ground.water` a version keeps what the water says, and needs only the sign.
2. Write your own. `paint` is called once and gives back what a pixel looks like, in the shader language of three.js.

   <!-- from: apps/studio/test/other-game/code/grounds/soot.ts -->
   ```ts
   export const SOOT = defineGroundPaint({
     name: 'soot',
     doc: 'Black dust in ripples.',
     paint({ at, cover, tint, noise }) {
   ```

   | You get | What it is |
   |---|---|
   | `at` | The place in the scene, in squares |
   | `cell` | The place in its own square, 0 to 1 |
   | `cover` | How much of the ground is here. 1 in the middle, frayed at the edge. Multiply the opacity with it |
   | `tint` | The color from the definition, or else the `color` of the paint |
   | `time` | Seconds |
   | `noise(at)` | A tile of noise that repeats: slope `xy`, height `z`, fine veins `w`, all 0 to 1 |

   | You give back | What it is |
   |---|---|
   | `color`, `opacity` | Always |
   | `glow` | Light of its own, for the dark |
   | `rough` | 0 is wet, 1 is dry |
   | `slope` | Which way it leans: waves and bumps. About -1 to 1 |

3. Does something rise from it? `rises: 'flames'` or `rises: 'steam'`. Without `paint` only that is seen.
4. Is it a [pit](dig-a-pit.md)? Then it has `hollow`: how the inside looks. `paint` is only what lies around the edge.

   <!-- from: packages/render/src/grounds.ts -->
   ```ts
   const SPIKED_PIT: GroundPaint = { name: 'spiked-pit', doc: 'A hole with spikes on its bottom and its walls.', color: '#7d6a58', paint: edge, hollow: { paint: earth, spikes: '#b9b4aa' } }
   ```

   | In `hollow` | What it is |
   |---|---|
   | `paint` | Color, `glow` and `rough` of walls and bottom. It gets `at`, `tint`, `time` and `noise` as above, `deep` (0 at the edge, 1 at the bottom) and `bottom` (1 there, 0 on the walls) |
   | `spikes` | Spikes in this color, on the bottom and the walls |
   | `pool` | The bottom is flat, like something poured in |
   | `breathes` | The walls move, this many squares |
5. List it, and name it in the definition: `look: { like: soot, color: "#1a1a1c" }`.

   <!-- from: apps/studio/test/other-game/code/index.ts -->
   ```ts
   export default defineCode(() => ({ grounds: [SOOT] }))
   ```

   A paint with the name of one of ours takes its place, everywhere.

## Check

```sh
pnpm check    # a paint that nobody has painted, with the one that was meant
npx vitest run packages/render/test/grounds.test.ts apps/studio/test/other-game.test.ts    # in the engine
pnpm dev
```

Give a scene the ground (`ground:` in its file) and look at it by day, at night, on a slope, and with the graphics on Low.

## Pitfalls

- Each `noise` reads a texture for every pixel. One to three are good. Do not use `mx_noise_float` here: it costs many times as much.
- Every pair of paint and color is one more thing to draw. Ten puddles of one color are one, ten colors are ten.
- Low leaves out `rough`: water does not mirror there. It has to be water by its color too.
- Do not tell two grounds apart by color alone. Give one of them a shape.
- An error in `paint` is said in the console, and the ground stays without a picture. What it does goes on.
- Clouds of spells that are no ground keep the violet squares of the interface.
