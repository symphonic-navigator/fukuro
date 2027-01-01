# Show what is loading

Use this to draw something of your own behind the loading screen, to know why it stays, or to make the program wait for a new kind of file, or for a new moment.

The player has one rule: nobody sees anything half finished, and nothing is pressed that does not answer. So a dark screen with a bar lies over everything until all figures have come and the picture runs smoothly.

| When | What shows |
|---|---|
| The program starts | `title.jpg` or the name, with a bar: [put-a-game-online.md](put-a-game-online.md) |
| A page before the game, the making of a hero, the first scene, a save, back to the title | The loading screen |
| From one scene to another | The name on the dark, and the bar below it |

A game has all of this without doing anything. In the Studio only the way from scene to scene waits.

## Files

| File | What you do there |
|---|---|
| `code/screens/` | In a game: a screen called `loading`. Not needed |
| `code/screens/*.css` | In a game: colors of the bar, a picture for each scene. Not needed |
| `apps/studio/src/game/arrival.ts` | `Arrival`: what it waits for and how long |
| `apps/studio/src/gui/Loading.tsx`, `arrival.css` | How it looks |
| `apps/player/frame/table.ts` | The moments when the screen goes up |

## Steps

Your own picture behind it:

1. Add a screen with the name `loading`, as in [add-a-screen.md](add-a-screen.md). Only its `show` counts. A `scene`, `look` or `music` is not used here: another scene is being built at that moment.

   ```tsx
   export const LOADING = defineScreen({
     name: 'loading',
     doc: 'A lantern in the dark, while the next place is made ready.',
     show: () => <div className="my-loading" />,
   })
   ```

2. Name and bar are drawn above it, so leave the lower edge free.

3. A picture for each scene: the element around it says where the party goes, with the file of the scene.

   ```css
   .arrival[data-place='old-cellar'] .my-loading { background: url('./cellar.webp') center / cover; }
   .arrival .loading-bar b { background: #e0b25a; }
   ```

   `data-place` is there before the first scene of a new game only; otherwise the screen has no place. From scene to scene the dark with the name shows, without your picture.

4. Move things with `transform` and `opacity` in CSS alone. The page is busy meanwhile, and everything else stands still.

Wait for something more:

1. A figure that fetches a file says so by itself, if it goes through `fromFile` (`assets/base`) or `person` (`assets/heroes`). Then there is nothing to do. The same goes for a thing with `loading()`, and `propFrom` gives it one: [add-an-asset.md](add-an-asset.md).

2. A landscape that fetches files, such as the models of its houses, says how many in `files()`: [design-a-place.md](design-a-place.md). Count one that could not be had as come.

3. Another thing that takes long and belongs into the first picture: count it in `figures()`, where `studio.ts` makes the `Arrival`. `coming` is how many are still on their way, `all` how many there are.

4. Another moment that builds a scene: put the screen up first, do the work, then take it away.

   <!-- from: apps/player/frame/table.ts -->
   ```ts
   await arrival.cover()
   ```

   `done()` waits until everything is there. `done(true)` only waits for the picture: for a page that lies over the scene. `drop()` takes the screen away at once, for when something went wrong. Always call one of them, in the error case too, or nobody can press anything ever again.

5. Pause the game while the screen is up, or somebody speaks behind it.

## Check

```sh
npx vitest run apps/studio/test/arrival.test.ts packages/render/test/model.test.ts apps/player
pnpm play   # in the tools of the browser: a slow network, and the cache off
```

Begin a game, save, load, go to another scene, go back to the title. No colored dolls, no old scene shining through, and every button answers at once when the screen is gone.

## Pitfalls

- The bar counts bytes of models. Recordings do not count: nobody waits for them. When everything has come there is still work, and nobody can say how much: then the bar has no end, only a light that moves.
- The screen does not wait forever. A slow machine gets its picture 2.5 seconds after the last file, smooth or not. If nothing at all comes for 20 seconds, the game begins, and a message says that some figures are missing.
- While a file is on its way nobody is seen at that place. Only if it cannot be had, the figure built by code stands in. It is asked for again the next time.
- Somebody who appears in the middle of a scene is not waited for. Name them in the scene with `away: true`, then their file is fetched beforehand.
- A file that is there takes a few hundred milliseconds all the same: the camera swings to its place meanwhile.
