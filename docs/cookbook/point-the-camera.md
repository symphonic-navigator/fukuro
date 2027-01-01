# Say where the camera looks by itself

Use this when something of your own happens on the table and the player has to see it, or when you want to know why the camera goes where it goes.

This happens by itself:

- In a fight the camera goes to whoever has the turn.
- If they shoot, cast or strike, their target comes into the picture too. The camera moves over first, and goes back only if that is not enough. It is there before the arrow flies, so nobody waits for it.
- Between two enemies it stays as far back as it is. On the player's turn, and after their own shot, it is as close as the player had it, with their hero in the middle.
- Whoever moves the camera while others act is left alone until the next turn. A zoom of the player always counts from then on.
- What somebody finds glows for 2.4 seconds, and the camera shows it, below the large words that name it. It stays as close as it is. If the finder is too far away to be in the picture too, nobody walks on meanwhile.
- The camera never leads to an enemy whom the party cannot see.

Players choose in the options, page "Game", "In a fight the camera follows": whoever acts and their target, whoever acts, only my heroes, never. With "never" a find only glows. Who has asked their system for less motion begins with "Whoever acts".

## Files

| File | What you do there |
|---|---|
| `apps/studio/src/game/cues.ts` | What happens on the table, as cues. **Your line goes here** |
| `packages/render/src/aim.ts` | `aimOf`: who aims at what, read from the cues |
| `packages/render/src/framing.ts` | `frameAll`: how to have several places in the picture. `frameBelow`: how to show a place below the words. Pure numbers |
| `packages/render/src/camera.ts` | `include`, `below`, `comeBack`, `glide` |
| `packages/render/src/tempo.ts` | `tempo.hold`: slow motion |
| `apps/studio/src/settings.ts` | `FOLLOWS`: the choices of the player |

## Steps

1. Give your event its cues in `cuesFor`. A `strike`, or a `cast` with what follows it, is enough: the camera reads the target from them.

   ```ts
   add({ type: 'cast', who: event.who, color: '#9fd0ff' })
   add({ type: 'projectile', from: event.who, to: event.target, look: 'orb', color: '#9fd0ff' })
   ```

2. Something has come to light? Use `gleam`. It glows, and the camera shows it:

   ```ts
   add({ type: 'gleam', who: event.who, at: { x: event.at.x + 0.5, y: event.at.y + 0.5 }, color: '#ffd98a' })
   ```

   `at` is the middle of a square, `height` is in feet.
3. A blow in slow motion with the camera around it has its own recipe: [stage-a-critical-hit.md](stage-a-critical-hit.md). Slow motion alone, for a cue of your own in `stage.ts`: `const go = this.tempo.hold(0.2)` slows everything on the table down until you call `go()`. It never ends by itself, and of several the slowest counts. What should take as long as a clock on the wall says meanwhile, gets a third argument: `this.#tween(seconds, step, 1)`. When the player skips, everybody lets go by themselves.
4. A whole scene with camera work is a sequence: [show-a-sequence.md](show-a-sequence.md). While it runs, nothing here moves the camera.

## Check

```sh
npx vitest run packages/render/test/framing.test.ts apps/studio/test/settings.test.ts   # all green
pnpm dev   # begin a fight with archers, zoom in close, and let them shoot
```

## Pitfalls

- Never move the camera from a cue of your own. Two of them at once would pull it to and fro.
- Reckon with every shape of window. Nothing may count on 16:9: `frameAll` takes the window that is there and leaves out what the interface covers.
- A cue that aims at a place names it in squares. Creatures go by their id, so that whoever is hidden stays hidden.
