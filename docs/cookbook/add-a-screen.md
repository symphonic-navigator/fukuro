# Add a title screen, credits or another screen

Use this for what a player sees before, between and after the scenes: title, intro, loading, pause, game over, credits, or a chapter page. A screen is a scene as background with shows, a look and music, and a component on top. Each of them may be left out.

## Files

| File | What you do there |
|---|---|
| `code/screens/<name>.tsx` in the folder of the game | The screen |
| `code/index.ts` | Lists it in `screens`: [add-game-code.md](add-game-code.md) |
| `scenes/<scene>.yaml` | The background. Any scene does |

## Steps

1. Choose the name. At these the program looks for a screen by itself, and shows its own if there is none:

   | Name | When |
   |---|---|
   | `title` | When the program starts, and after a game is over |
   | `intro` | After "new game", before the first scene |
   | `loading` | While something is being loaded: [show-what-is-loading.md](show-what-is-loading.md) |
   | `pause` | When the player stops for a moment |
   | `game-over` | When the party has lost |
   | `credits` | At the end of the game |

   In a [finished game](put-a-game-online.md) all of them count. While it starts, none of its code is there yet, so a picture shows instead of `loading`, `title.jpg`. [How to take it](put-a-game-online.md). What you leave out is there anyway: a title and a pause menu with everything a player needs, and "Credits" on that title if there are any. In the Studio nothing opens by itself.

   Any other name works too. Another screen has to lead there with `screen.go(name)`.

2. Write it:

   <!-- from: code/screens/title.tsx -->
   ```tsx
   export const TITLE = defineScreen({
     name: 'title',
     doc: 'The hall with its fires, and the menu.',
     scene: 'burning-hall',
     shot: { rotation: 30, tilt: 22, zoom: 18 },
     shows: [{ show: 'fire-show', with: { quiet: true } }, { show: 'slow-turn', with: { zoom: 18 } }],
   ```

   `look` and `music` go beside them. Everything that moves behind the text is [a show](add-a-show.md).

   `still: true` on the title says that `title.jpg` looks like its scene. A phone then shows the picture, and the scene is not fetched, built or drawn. Its music plays all the same, its shows do not run. A new game mostly begins somewhere else, so the files would have been for nothing. Everything else gets the living scene. Without `still`, phones do too. Keep the picture up to date: [put-a-game-online.md](put-a-game-online.md).

3. The component gets `screen`. Ask before you offer something, because not every program can do everything:

   <!-- from: code/screens/title.tsx -->
   ```tsx
   {screen.can('continue') && <button onClick={() => screen.do('continue')}>Continue</button>}
   ```

   The actions are `new-game`, `continue`, `load`, `settings`, `quit`, `install` (onto the home screen) and `update` (start a new version that is ready). On `pause`, `continue` goes on and `quit` leads to the title. `screen.go('credits')` opens another screen, `screen.done()` ends this one: back to the one before it, or on in the game.

4. Let text roll with the clock of the program, as `code/screens/credits.tsx` does:

   <!-- from: code/screens/credits.tsx -->
   ```tsx
   return screen.every((dt) => {
   ```

## Check

```sh
npx vitest run packages/game apps/studio/test/code.test.ts   # in a game: pnpm check
pnpm dev    # panel of the scene, "Screens of the game", press one. Escape leads back
pnpm play   # the finished game with your title
```

The check says when a screen names a scene, show or look that is not there.

## Pitfalls

- Every screen but the title needs a way out for a finger: a button that calls `screen.done()`, or an end of its own. Escape and a controller always lead out.
- Offer `load`, `settings`, `install` and `update` on your own title as well. Without them nobody finds the saves and the options there, or gets the game onto the home screen. `install` and `update` come and go while the title shows, so ask `screen.can` each time it is drawn.
- Use `<button>`, then a controller walks through them by itself.
- Begin the file with `/** @jsxImportSource @fukuro/game */`, as in [add-a-panel.md](add-a-panel.md).
- Creatures of the scene stand there as in a picture, without rings and health bars. Nobody acts.
- Shows on a screen run with `stage.preview` true, so one that waits for a fight begins at once.
- Browsers play no sound before the first click or key. Where that is so, the player waits before the title with "Press any button": your title is there already, but its buttons are hidden until then (`apps/player/frame/first-press.ts`). You need do nothing for it. Use `<button>` for whatever can be chosen, or it shows too early. Some browsers do not count a controller: then the title opens all the same, silent, and says that a click or a key brings the sound.
- The camera belongs to the screen. For a slow movement add `slow-turn`, or write a show.
