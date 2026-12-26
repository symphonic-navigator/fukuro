# Add something to a button of the controller

Use this when a button should do something new, or when a new screen needs its own buttons.

## Files

| File | What to do there |
|---|---|
| `apps/studio/src/pad/pilot.ts` | The deed, in the layer where it counts |
| `apps/studio/src/ui/PadBar.tsx` | Its line in `PAD_HELP` |
| `apps/studio/src/game/menu.ts` | Or: a piece of the wheel, if it isn't needed often |

## Steps

1. Decide where it counts. Each place has a method that returns a layer: `#table`, `#bar`, `#window`, `#buttons`, `#editing`, and in a story `#roam` and `#talk`. Layers lie on each other; the topmost one that knows a button wins.
2. Add the deed. `words` appear in the line of hints, `run` happens on the press:

   <!-- from: apps/studio/src/pad/pilot.ts -->
   ```ts
   rs: { words: '5-foot step', run: () => commander!.arm({ kind: 'step' }) },
   ```
3. For something on a long press, add `hold`. Then `run` waits until the button is let go early. With empty `words` only the long press is shown:

   <!-- from: apps/studio/src/pad/pilot.ts -->
   ```ts
   y: { words: '', hold: { words: this.#studio.hasStory(editor.scene) ? 'Play' : 'Fight', run: () => this.#studio.play() } },
   ```
4. To take a button away in an upper layer, give it a deed without `run`: `x: { words: '' }`. To keep one out of the hints, add `quiet: true`.
5. Write the button into `PAD_HELP`.

## Check

- `npx vitest run packages/ui/test/deeds.test.ts` passes: layers, long presses, hints.
- In the Studio, press the button. The line at the bottom must show its words before you press it.

## Pitfalls

- A button means the same everywhere: A does, B goes back, X leads to skills, Y ends or sends off, shoulders are previous and next. Don't break that for a single screen.
- `run` and `hold` on the same button must not harm each other: whoever lets go too early gets `run`.
- The tables are built anew in every frame. Keep them free of slow work.
