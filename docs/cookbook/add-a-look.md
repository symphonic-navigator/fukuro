# Add a look for the whole picture

Use this when the finished picture shall look like something else: a drawing, an old film, a dream. `hand-drawn`, a comic, is always there. `code/looks/old-film.ts` is a small example.

## Files

| File | What you do there |
|---|---|
| `code/looks/<name>.ts` in the folder of the game | The look |
| `code/index.ts` | Lists it in `looks`: [add-game-code.md](add-game-code.md) |
| `scenes/<scene>.yaml` | `look: <name>`, if one scene always wants it |

## Steps

1. Write it. `paint` is called once and gives back the color of a pixel, in the shader language of three.js.

   <!-- from: code/looks/old-film.ts -->
   ```ts
   export const OLD_FILM = defineLook({
     name: 'old-film',
     doc: 'Brown and grainy, with scratches, as from an old projector.',
     paint({ at, uv, pixel, time }) {
   ```

2. It has these to work with:

   | What | For |
   |---|---|
   | `color` | This pixel, with everything the quality adds |
   | `at(uv)` | The picture at another place: for blurring, trembling, edges |
   | `depth(uv)` | How far away it is there, in squares: for outlines and fog |
   | `uv`, `pixel` | Where this pixel is, 0 to 1, and how large one is |
   | `time` | Seconds |

3. With `plain: true` the engine leaves out soft corners, glow and dark edges. A drawing does not need them, and it saves their passes.

4. Choose it. A show comes first (`stage.look('old-film')`), then a [screen](add-a-screen.md), then what the player has set, then the scene (`look: old-film`).

## Check

```sh
pnpm typecheck
pnpm dev    # Settings, "Look": every scene shows it at once
```

Look at a dark scene, a bright one and the cave. In the console of the browser `studio.stage.passes` says how many passes one picture takes: with a look there must not be more than without. Do it once with `?gl` at the end of the address too; that is the older kind of graphics.

## Pitfalls

- Every `at` and `depth` reads a texture for every pixel. Ten of them are fine on weak chips, fifty are not.
- Colors are those of the screen, 0 to 1. The light has been worked out already.
- Measure widths in `pixel`, not in parts of `uv`. Otherwise lines get thicker on small windows.
- The interface, names and health bars lie above the picture. A look does not touch them.
- For something that jumps, such as a hand that draws anew, use `floor(time.mul(6))`: six times a second.
