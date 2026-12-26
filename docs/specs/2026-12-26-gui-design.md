# The interface: party bar, skill bar, book, and the library under them

*2026-12-26. Asked for by Chris. Marked **(call)**: a decision made while writing this; change it if you disagree.*

## Why

The fight is playable, but it isn't pleasant to play. Everything a hero can do is a row of words that wraps, and the words change with every turn. We want the comfort of the great party RPGs of the last ten years, with a mouse and with a controller, in a style of our own. First the operation, then the beauty: the symbols are stand-ins.

**Goals**

- See the whole party at the bottom, pick any hero, and look at what they can do even when it isn't their turn.
- Skills and spells as symbols in a bar that the player arranges, with a sensible bar from the start.
- A book for skills and spells, and pages for each hero, one button away.
- Heroes who act one after another share their time: the player switches between them in the middle of a turn.
- One library that carries all of this, and later dialogue, inventory, trade and camp.

**Not now:** a release, level-ups, changing gear outside of what the rules allow in a fight, final symbols and portraits.

**Would be a failure:** anything that works only with a mouse; a hint at the bottom that says something else than what the button does; numbers that can't be unfolded any more.

## What the player sees

```
                 ( order of turns; heroes who act together are joined )

  combat log                                                      hint at the pointer


                     Brana   ● standard  ▶ move  ◆ swift      [ End turn ]
                  [1][2][3][4][5][6][7][8][9][0]
                  [ ][ ][ ][ ][ ][ ][ ][ ][ ][ ]    [Book] [Hero]
                      (Brana) (Pell) (Dagna) (Iselin)
```

- **Party bar.** A portrait each, with hit points, conditions and what is left of the turn. A click selects. If that hero acts together with the one whose turn it is, the click hands over the turn. A second click moves the camera there.
- **Skill bar.** Two rows of ten. A slot shows the symbol, the number of uses left, and a mark for the action it costs. What isn't possible now is dim and says why. Untouched bars fill themselves and follow the build; a bar the player has changed stays as it is until it is reset.
- **Heroes' pages.** One window with four pages: Hero, Skills, Spells, Gear. The party stands at its top.
- **Filling the bar.** Drag with the mouse. With a controller or a finger: take something in the book, then choose its slot. Taking a slot moves it, letting go outside empties it.

## Acting together

In the order of turns, a group is the acting creature and everyone who follows without a stranger in between, on the same side and played by the same hand. `switch` lets another one of the group go on. The turn of the first one waits with everything that is left of it. Each turn begins once and ends once, so durations count as before. The last one of the group ends the group.

## Controller

The house rules come first: a button means the same everywhere, and nothing the player can do is withheld. Published layouts of large console CRPGs agree on this skeleton, and we follow it: shoulders for previous and next, the left trigger for characters, the right trigger for the menus.

| Button | At the table | In the bar | In a window |
|---|---|---|---|
| Left stick, D-pad | point / into the bar | choose | choose |
| Right stick | turn and zoom | turn and zoom | scroll |
| A | go, strike | use | press, take, put |
| B | take back | back to the table | put back, close |
| X | into the bar | open the book here | put on the bar |
| Y | hold: end the turn | hold: end the turn | use now; on a slot: empty it |
| LB, RB | previous, next target | previous, next hero | previous, next page |
| LT | tap: next hero; hold: wheel of the party | same | previous hero |
| RT | tap: numbers of the creature; hold: wheel of the pages and panels | same | next hero |
| Right stick press | 5-foot step | | |

Holding a trigger opens a wheel, the left stick points into it, letting go chooses. **(call)** Slots are emptied only while a page is open: at the table Y ends the turn, and nobody should lose a slot by letting go too early. The 5-foot step moved from LT to the right stick, and the numbers of a creature from RT into the wheel.

## The library: three ways, one choice

| | How | For | Against |
|---|---|---|---|
| **A. Our own small library on React** | `packages/ui`: parts, themes by CSS variables, and an input core without React | Text stays sharp and readable by screen readers, everything can be tested, fits the Studio, and the browser does the layout | Effects inside the 3D scene need a second way |
| B. Drawn inside the 3D scene | WebGPU quads and texts | One picture, wild effects | We would write text, focus, scrolling and lists again; costs frames on weak graphics chips |
| C. Layouts as data | A description language for screens, played by an engine | Modders could change screens | A second language to learn and debug before we know what we need |

**A**, with one lesson from C: what the buttons do is data, not code scattered over screens. **(call)**

`packages/ui` imports nothing of ours and knows no rules. It has:

1. **Deeds.** A screen says what each button does there: `{ a: { words: 'Strike', run } }`. Screens lie on each other in layers; the topmost one that knows a button wins, and a window stops everything below it. The line of hints is made from the same table that runs the buttons, so the two can't disagree.
2. **Focus.** Walks through whatever is on the screen by its geometry. No screen needs a map of its neighbours.
3. **Carrying.** One way to take something and put it down, for mouse, finger and controller.
4. **Parts.** Slot, symbol, portrait, party card, wheel, window with pages, card of facts, meters.
5. **Theme.** Colours, corners, lines and letters as variables. A class, a chapter or a mythic path can bring its own.

What a hero can do, and what stands in the bar, is game logic and lives in `packages/crpg` without any graphics (`kit`, `bar`). The bars are saved with the fight.

## Left to the builder

Sizes, wording, the drawing of the symbols, how the panels move on small screens.

## The painted die

Before a roll the hint shows a d20 whose sides are painted with what they would mean; every bonus paints some more. After the click the same die falls beside the target.

- The rules decide first. An event of a roll carries `natural` and `faces` (20 letters: miss, hit, may be critical), and everything on the screen comes from these two. A test plays whole fights and compares the paint with the outcome.
- `packages/crpg/src/throws.ts` turns events into throws, `apps/studio/src/game/tray.ts` lets them fall one after the other, `Die` in `packages/ui` draws. The session waits for the tray before it writes the log and plays the film, so nothing gives the number away.
- Own dice take about a second, those of others less, a second one in a row less again. Skipping ends all of them at once. With reduced motion the die just lies there.
- Recipe: [show a roll](../cookbook/show-a-roll.md).

## The score

A turn is written down like sheet music before it is played: one line for each hero, one column for each beat. Curves join a deed to whoever has something from it.

- **The rules look ahead, not the interface.** `packages/crpg/src/score.ts` runs the notes with the ordinary commands on a copy of the state. A dice kind `hoped` rolls what one hopes for: 11, and more only if that is not enough. So bonuses, reactions and conditions count without anybody listing them.
- **Links are found, not declared.** Each deed is left out once. If a later one then has fewer good sides, does less, or is not possible, there is a line. A new spell gets its lines by itself.
- **Beats come from the links.** Nobody plays before what they need, and each hero has one note per beat. A note can be told to wait, never to hurry past what it needs.
- **The dice stay real.** Playing sends the same commands one by one to the real state. The films of one beat run together, and so do its dice.
- **A broken melody stops.** After each beat the rest is rehearsed again. If something failed that a later note was built on, or a note is not possible any more, playing ends with the reason, and the rest stays on the paper to be changed.
- Only heroes who may act together have a line. Ending the turn, delaying and readying are not notes.
- While somebody writes, everything on the screen shows the hoped state, and the edge of the picture is violet, so that nobody takes it for the truth.
- Recipe: [write into the score](../cookbook/write-into-the-score.md).

## Gear

Pointing at a thing tries it on. The figure in the middle wears it, and the numbers move, before anything is done.

- **The rules do the comparison.** `packages/crpg/src/wear.ts` dresses a copy of the state and reads the numbers before and after. There is no list of what a ring does, so nothing can be forgotten or out of date.
- **An item is described by what it is, not by an id.** Goods on a shelf that nobody owns are shown and compared the same way as the sword in a hand.
- **Pictures are text.** Every item is a short list of pieces, each made of a material. The material brings light, shade and outline. So all pictures belong together, stay sharp at every size, and an agent can add one without a paint program. The magic lies on top and is drawn once for each property, not once for each item.
- **The frame says how good a thing is:** plain, masterwork, magic, great (an enhancement and properties worth +3 or more, counted together), broken.
- **Places take things, windows bring places.** A place has a name in the page, `worn:armor`, and the window that is open says what may land there. A chest or a shop joins in without the others knowing about it.
- **One booth for all heroes.** The figure has a small stage of its own, `packages/render/src/booth.ts`, with the same models as the table. It draws thirty pictures a second and only while the page is open. If the graphics chip refuses a second picture, the portrait stands there.
- **Rules:** `equip` and the new `stow` are free between fights. In a fight they need a move action and work only for the hands. Sheathing a weapon provokes.
