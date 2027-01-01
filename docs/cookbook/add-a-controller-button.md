# Add something to a button of the controller

Use this when a button should do something new, or when a new page or dialog needs buttons of its own. The keyboard goes through the same tables, so it gets every button too.

A question with two to four answers needs none of this: `Ways` gives each of them its button. See [ask-the-player-something.md](ask-the-player-something.md).

## Files

| File | What to do there |
|---|---|
| The page itself, such as `apps/studio/src/parts/camp.tsx` | Buttons that belong to one page: only markup |
| `apps/studio/src/pad/pilot.ts` | Buttons on the road and in a fight: the deed, in the layer where it counts |
| `apps/studio/src/gui/Controls.tsx` | Its line in `BUTTONS`, if it means something new for the whole game |
| `apps/studio/src/game/key-table.ts` | A key of the keyboard: its line in `KEYS`, and in `FOOT` if it belongs into the line at the bottom |
| `apps/studio/src/game/menu.ts` | Or: a place on the wheel of the menu (LT), or one on the wheel of orders that is no order, such as Formation and Camp |
| `apps/studio/src/game/orders.ts` | Or: an order for the whole party, on the wheel of RT and at the bottom of the screen |

## Steps

1. For a page or a dialog, write it into the markup. Nothing else is needed: the button works, the line at the bottom names it, and so does the keyboard.

   <!-- from: apps/studio/src/parts/camp.tsx -->
   ```tsx
   <Plank data-ui-start data-deed="Sleep" data-ui-key="y" glyph="sleep" disabled={noRest !== null} onClick={() => orders.rest()}>Sleep</Plank>
   ```

   | Attribute | What it does |
   |---|---|
   | `data-ui-key="y"` | This button of the controller presses it, wherever the light is. Usual are `x`, `y` and `rs`. `up`, `down`, `left` and `right` are the cross: then only the stick moves the light, as in the bestiary. While it is `disabled` it does not count |
   | `cap="y"` on a `Plank` | Only shows the sign, for a plank whose button stands somewhere else. A `Plank` with `data-ui-key` shows its sign by itself, so never write a `<Cap>` into it. `cap={null}`: no sign |
   | `data-ui-hold="Suggest"` | On a button with `data-ui-key`: what the same button does when it is held. The element hears `ui-hold` |
   | `data-ui-letter="f"` | This letter of the keyboard presses it, in any window but not while somebody writes. Add a line to `key-table.ts` |
   | `data-ui-words="Kind"` | What the line at the bottom says, if the label is too long for it |
   | `data-deed="Sleep"` | What A does while the light is on it. Empty: nothing, and the line says nothing |
   | `data-ui-start`, in dialogs `data-first` | Here the light begins |
   | `data-about="…"`, `data-ability="…"` | Is chosen in `desk.chosen` as soon as the light is on it |
   | `data-ui-mark="false"`, `"true"` | X marks it or takes the mark away, X held and a direction marks all it passes. The element hears `ui-mark` with `true`, `false`, or nothing for "the other way". `data-ui-mark-words` says it differently |
   | `data-ui-many` | A held asks how many. The element hears `ui-many` |
   | `data-ui-group="bag"` | A list the light does not leave on its own when the thing under it goes away. Shift and a click mark a range in it |
   | `data-ui-lane` | A list that stands beside others: up and down stay in it, and leave it only for what lies straight above or below. Without it the end of a list throws the light over to a longer one beside it |
   | `data-ui-here` | In such a list: whoever comes from the side lands here, for example on the chapter that is open |
   | `data-ui-stick` | The right stick, left and right, turns this one from wherever the light is |
   | `data-ui-scroll` | The right stick, up and down, scrolls this one first |
   | `data-ui-turn` | Left and right change a value. `Choice` from `@fukuro/ui` does all of it. `data-ui-turn="upright"`: up and down change it, left and right go to the next one |
   | `data-ui-walk` | On what holds such rows: the left stick walks on to the sides, and only the cross changes values. For a page with a list beside it, so that the stick leads back to the list |
   | `data-ui-press` | The light can go to something that is no button, such as a part of a drawing. It hears a click |
   | `data-ui-move` | It goes where the player pushes, in all four directions, and the light stays on it. The element hears `ui-move` with `up`, `down`, `left` or `right`. Only while it is being carried: otherwise nobody gets away from it |
   | `data-ui-back="To the list"` | B does this first while the light is on it. The element hears `ui-back` |
   | `data-ui-skip` | The light passes by. For what has a button of its own already |
   | `data-ui-calm` | The light gets here only when somebody walks here. For what must not be pressed by accident, and should not shine all the time: **Play** beside the score |
   | `data-ui-window="…"` | On the outermost element: this window is open, and only its buttons count |
   | `data-ui-sure` | On a question that shows plainly what a press does: the first press counts, also for whoever just had a mouse in the hand |
   | `data-ui-beside` | On something outside of it that may be reached as well |

   When the light comes to something, that element hears `ui-light`, and so does everything around it. The character screen uses it to tell more about a card.

   In React `ref={hears({ 'ui-mark': (on) => … })}` listens to them, and `{...picking}` with `if (picks(event)) return` in the click lets the mouse (right button, Ctrl, Shift) and a finger (long touch) mark too. `ItemSlot` does all of it with `onMark` and `onMany`. `packages/game/src/sieve.tsx` is the line for kinds and order, `packages/game/src/ask.tsx` has the questions `Choose`, `Dial` and `NameIt`, where a name is written with keys or picked letter by letter.

   Elements with `role="tab"` in a dialog are turned with LB and RB, without any more markup.
2. For the road or a fight, decide where it counts. Each place has a method in `pilot.ts` that returns a layer: `#roam`, `#table` (a fight), `#bar` (the light is in the action bar), `#changing` (the book above the bar), `#page`, `#mapped`, `#goods`, `#talk`, `#buttons`, `#editing`. Layers lie on each other; the topmost one that knows a button wins.
3. Add the deed. `words` appear in the line at the bottom, `run` happens on the press:

   <!-- from: apps/studio/src/pad/pilot.ts -->
   ```ts
   rs: { words: 'Back to the party', quiet: true, run: () => this.#home(tale), hold: { words: '', keys: 'Alt', run: () => this.#studio.set({ showUses: !this.#studio.settings.showUses }) } },
   ```
4. For something on a long press, add `hold`. Then `run` waits until the button is let go early. With empty `words` only the long press is shown. `keys: 'N'` in `hold` says which key does it on a keyboard, if it is not the button's own key held:

   <!-- from: apps/studio/src/pad/pilot.ts -->
   ```ts
   y: { words: '', hold: { words: this.#studio.walks(editor.scene) ? 'Play' : 'Fight', run: () => this.#studio.play() } },
   ```
5. To take a button away in an upper layer, give it a deed without `run`: `x: { words: '' }`. To keep one out of the line, add `quiet: true`. The line has room for about six.
6. A letter of the keyboard for the road is a line in `apps/studio/src/story/keys.ts`, for a fight in `apps/studio/src/ui/Table.tsx`. Then tell the player: a line in `KEYS` of `game/key-table.ts`, from which the page "Controls" and the help of the Studio are made, and one in `FOOT` if it is used often. That line never gets a second row above the skills, in no window: what does not fit is left out from the end. So put what matters most first, and look at 1280 x 720 with a party of three, where the row for the road is full. `apps/studio/test/key-table.test.ts` fails as long as it is missing. In windows, `packages/ui/src/keypad.ts` says which key is which button.
7. A place on the wheel of the menu is an entry in `menuItems`. Every one leads straight to a page, and never to another menu. There are eight, and a place never moves, because the thumb learns where it is. Whatever cannot be used now stays there with a `problem`. The middle of every wheel is neutral: a stick that is back there, or a mouse on the hub, has chosen nothing, and letting go closes the wheel. Only a stick that springs back a moment before the trigger still counts (`SPRUNG` in `pilot.ts`).
8. An order for the whole party is an entry in `orderItems`. The buttons at the bottom of the screen come from the same list. `on` lights it up while it holds. `orderWheel` in `game/menu.ts` puts Formation, Get ready, Camp and Potions behind them. That makes eight, and the wheel is full: a new order can only take the place of another. The last place, left of the top, leads to the page of potions, and `heroWheel` keeps it there in a fight, behind the heroes: the same push finds it in both. What is about one hero, such as going alone, is not there: `aloneItem` in the same file. The shapes come from `FORMATIONS` in `packages/crpg/src/run.ts`, and stand on a wheel of their own, `formationWheel`. A wheel that leads to another one calls `desk.setWheel` in its `run`; the next one waits for A, because nothing is held any more.

   <!-- from: apps/studio/src/game/orders.ts -->
   ```ts
   { id: 'attack', name: 'Attack somebody', glyph: 'sword', note: 'Whoever goes first strikes first', on: armed, problem: busy, run: () => tale.arm() },
   ```

## Check

- `npx vitest run packages/ui/test/deeds.test.ts packages/ui/test/keypad.test.ts apps/studio/test/pad.test.ts apps/studio/test/orders.test.ts` passes: layers, long presses, hints, keys, orders.
- `pnpm hands` plays it with two simulated hands and says what is hard on them. Add your button to a task: [test-the-controls-with-two-hands.md](test-the-controls-with-two-hands.md).
- In the Studio, press the button. The line at the bottom must show its words before you press it.
- Without a controller: arrows move the light, Enter is A, Esc is B, X and Y are themselves, C is the right stick, Q and E are LB and RB, Tab is RT, page up and page down are up and down on the cross, comma and full stop left and right. Shift with the arrows marks, N asks how many, Z takes a deal back, or a change of the spells. R held is LT held, and on the road O held is RT held.

## Pitfalls

- Two or more directions of the cross that have words share one sign in the line of hints. Keep the words short, or the last hints fall off a small screen.
- A button means the same everywhere: A does, B goes back, X is the second deed, in a list "this one as well", Y ends or sends off, in a list "all of it together" or the next order, and pressed shortly in a fight looks closely at an enemy, X opens the action bar and held does the last skill again, on the road down on the cross sneaks, right opens the gear, up the party, left points and held takes the hero out of the group or back into it, in a fight the cross goes to the target that way, shoulders go to the next one, turn pages, those of the bar too, triggers go from hero to hero, and held they open a wheel: left the menu, right the orders, or the heroes in a fight, both with the potions. Don't break that for a single screen.
- A page of two halves, such as the map with the journal, has one stick for both. Show at the other half which button leads there (`.g-way-in` in `apps/studio/src/parts/map.tsx`), and let a stick that pushes on at the edge lead over as well. Otherwise players believe that half cannot be used.
- A text that changes with the light needs a `key`, so that the next one begins at its top.
- The right stick held explains the marked words, in every window that shows some. Give a page only its short press: [explain-a-word.md](explain-a-word.md).
- `run` and `hold` on the same button must not harm each other: whoever lets go too early gets `run`.
- The tables are built anew in every frame. Keep them free of slow work.
- A list that can run empty needs something the light can stay on, as `data-bare` in `parts/goods.tsx`. Otherwise it jumps to the closest button, and the next A does something nobody meant.
- B goes back one step only: first the marks, then the window. On the road it ends the pointing of the left stick last of all, `back` in `#roam`: a new step back goes before it. After a question the light returns to where it was; `role="alertdialog"` is what makes a question.
- Never `data-ui-key="start"`. In a finished game Start (Options) opens the menu of the game from everywhere, so the button would do nothing there, and the Studio does not show it. To go on, to finish or to begin is Y. `apps/studio/test/pad.test.ts` looks for it.
- Two buttons with the same `data-ui-key` in one window: the last one in the markup wins.
