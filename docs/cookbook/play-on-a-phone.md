# Fit a piece of the screen to a phone

Use this when something you show on the road or in a fight has to work on a phone held sideways, or when you change what stands there.

## Files

| File | What happens there |
|---|---|
| `packages/ui/src/skin/room.ts` | Says with the word `palm` that a finger plays on a wide and low screen |
| `apps/studio/src/gui/palm.css` | Where everything stands then, and how large it is |
| `apps/studio/src/gui/palm.ts` | How many skills stand in the row, in which order, and what the menu leaves out |
| `apps/studio/src/gui/PalmMenu.tsx` | The round buttons in the corners, and the menu behind the three lines |
| `packages/ui/src/holds.ts` | Makes a right click of a finger that stays, also where the browser doesn't |
| `apps/player/frame/whole-screen.ts` | The first tap takes the whole screen |
| `apps/player/phone.ts` | `onPhone()`: what counts as a phone |
| Your game: `styles` and `parts` | The same words and hooks: [replace-a-piece-of-the-screen.md](replace-a-piece-of-the-screen.md) |

## Steps

1. Know what stands where. The browser or the app around it may leave no more than 700 × 290 pixels.

   | Place | What |
   |---|---|
   | Left edge | The faces: the party on the road, the order of turns in a fight |
   | Bottom | The weapon set in the hands, and one row of skills with pages |
   | Bottom right | Bag and orders, or the end of the turn with gathering above it |
   | Top right | The menu, on the road with the map beside it |
   | The middle | The world. Nothing stays there |

2. Ask for the word in your styles. `--big` is the size of everything that is pressed, `--edge` the distance from the border. Keep clear of the camera hole with `--g-left`, `--g-right`, `--g-top` and `--g-bottom`.

   ```css
   [data-room~=palm] .my-hourglass { position: absolute; right: calc(var(--edge) + var(--g-right, 0px)); top: calc(var(--edge) * 2 + var(--big)); width: var(--big); height: var(--big) }
   ```
3. Show something else there, not only smaller, with the hook. It is drawn anew when the phone is turned.

   ```tsx
   import { useRoom } from '@fukuro/game/ui'

   export const Moon = ({ name }: { name: string }) => (useRoom('palm') ? <i className="my-moon" title={name} /> : <p>{name}</p>)
   ```
4. Something new to do gets a line in `FOOT` in `apps/studio/src/game/key-table.ts`, as for every screen: [add-a-controller-button.md](add-a-controller-button.md). It is in the menu then. With `urgent` it shines there, and the menu has a dot. Only what is needed all the time gets a round button: a line in `ROUND` in `PalmMenu.tsx`, and its corner in `palm.css`.
5. A finger cannot hover. What the mouse shows on hovering, a finger shows while it stays. Give the element `onContextMenu` and `data-holds`; the click after it does not count.

   ```tsx
   <button type="button" data-holds="" onContextMenu={(event) => { event.preventDefault(); explain() }} onClick={act}>…</button>
   ```

   In the row of skills staying shows the card, and letting go closes it. Pushing the finger up locks a switch, or puts a skill in front of its group.

## Check

```sh
npx vitest run packages/ui/test/room.test.ts apps/studio/test/palm.test.ts
pnpm play    # then the tools of the browser: a phone, held sideways, 703 x 287 and 800 x 360
```

- `document.documentElement.dataset.room` contains `palm`. With a mouse, a controller or upright it does not.
- Nothing lies on top of anything else, and every button is at least 44 pixels wide and high.
- Swipe over the skills, open a group, hold a skill, change the weapon set, hold a face, end the turn.
- Upright a line asks for the phone to be turned. It goes away by itself.

## Pitfalls

- The tools of the browser have to send touches. A small window with a mouse keeps the old layout.
- As soon as a controller or a keyboard is used the word is gone, and all places of the bar are back.
- Rules for `narrow` and `low` hold there as well. If one of them wins, make yours more exact with `:not(#_)`.
- An iPhone gives no page the whole screen, and an app around the page may forbid it. Never count on the room.
