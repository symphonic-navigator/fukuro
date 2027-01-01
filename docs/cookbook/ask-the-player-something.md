# Ask the player something

Use this for every small window with a few answers: what to do with a chest, whether to leave, whether to strike back. The answers get their buttons by themselves, and a button means the same in every window of every game.

**The language:**

| Button | Keyboard | Answer |
|---|---|---|
| A (✕) | Enter | The first one: what most players want. The light begins there, and A always presses whatever the light is on |
| X (□) | X | The second one |
| Y (△) | Y | The third one |
| B (○) | Esc | The way back. It changes nothing, and stands last |

Each answer shows its button. Under the light it shows A, and its own button makes room for it: so every sign that can be seen is true. Who only wants to walk over to an answer and press A can do that, too.

**If something would be lost for good**, put the way back first. Then the light is on it, A and B both stay, and only X does it. Two hasty presses never lose anything.

## Files

| File | What it is |
|---|---|
| `packages/ui/src/ways.ts` | `wayKeys`: which answer gets which button. The only place that says so |
| `packages/ui/src/skin/ways.tsx` | `Ways`: the row of answers. `WayCap`: the sign alone |
| `packages/game/src/ask.tsx` | `Question`, `Choose`, `Dial`, `NameIt`: whole windows for pages |

## Steps

1. Put `role="alertdialog"` on the window. That makes it a question: nothing behind it can be pressed meanwhile.
2. Give `Ways` the answers, the main one first. Take it from `@fukuro/ui`, in a page or a part from `@fukuro/game/ui`:

   <!-- from: apps/studio/src/parts/score.tsx -->
   ```tsx
   <Ways ways={[{ words: 'Play on', run: orders.play }, { words: 'Change the rest', back: true, run: orders.change }]} />
   ```

   Something would be lost:

   <!-- from: apps/studio/src/gui/making/Asked.tsx -->
   ```tsx
   <Ways ways={[{ words: 'Stay', back: true, run: onStay }, { words: 'Leave', run: onLeave }]} />
   ```

   | Field | What it does |
   |---|---|
   | `back: true` | The way back. It gets B |
   | `quiet: true` | Smaller, for what matters less |
   | `problem` | Why it cannot be done now. It stays there, and its button does nothing |
   | `glyph`, `title` | A symbol, and more words for the mouse |
   | `brief` | What the line at the bottom says, if the words are too long for it |
   | `button` | Another button. Only if the game has this deed there everywhere |
3. A list of things to do with something is `Choose`. Up to three rows get buttons. In longer lists only the light chooses, because a button would mean something else each time.
4. In a window without a light, whose buttons are in `apps/studio/src/pad/pilot.ts`, write `<Ways still … />`: it only shows the signs. Keep the order of the table above in the pilot as well.

## Check

- `npx vitest run packages/ui/test/ways.test.ts` passes.
- Open the window in the Studio, once with a controller, once with the keyboard, once with the mouse. Press every button that is shown.

## Pitfalls

- Never write the signs yourself: they change with the controller and with the keys the player has chosen.
- More than three answers and a way back are too many. From the fourth on there is no button left, only the light.
- A conversation is no such window: there the answers are what the hero says, and the light chooses.
- Where A is needed for a list in the same window, such as the help before a roll, the main deed is on X and says so with `data-ui-key`.
