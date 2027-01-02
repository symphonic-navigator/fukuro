# Replace a piece of the screen with your own

Use this when the party, the order of turns, the action bar or the quest in the corner should look or work another way in your game: hearts instead of bars, a ring of skills, a quest on a scroll. To only move, hide or resize them, [arrange the screen](arrange-the-screen.md). For something new beside them, [add a panel](add-a-panel.md).

## Files

| File | What you do there |
|---|---|
| `code/parts/<id>.tsx` in the folder of the game | The piece |
| `code/index.ts` | Lists it in `parts`, and its styles in `css` |

## Steps

1. Copy ours: `pnpm new part party`. The others are `turns`, `quest`, `minimap`, `bar`, `log`, `news`, `moment`, `banner`, `score` and `dream`. It works like [a page](replace-a-page.md): the copy is yours, the program tells you when ours has changed, and if yours breaks, ours shows in its place.
2. Change it. Each piece gets everything ready-made:

   | Piece | `data` | `orders` |
   |---|---|---|
   | `party` | `fight`, `people`: each with `name`, `hp`, `maxHp`, `health` (0 to 1), `effects`, `selected`, `leads`, `waits`, `acting`, `ready`, `aimed`, `note`, `left` (what is left of the turn), `plight`, `growth` (a level is ready) | `press(id)` selects, looks at them, or aims at them; `open(id)` is their page |
   | `turns` | `round`, `surprise`, `blocks`: those in one block act in any order they like. Each with `name`, `hp`, `maxHp`, `health`, `up`, `mine`, `current`, `aimed`, `color`, `plight` | `press(id)`, `point(id)` when the mouse comes and `point(null)` when it goes, `look(id)` for all that is known |
   | `quest` | `quest` (`name`, `next`, `main`) or null, `followed` | `open()` is the journal, `way()` gives `feet` and `angle`, or null |
   | `minimap` | `name` of the scene, `turns` (with the view; otherwise north is up) | `open()` is the large map, `turn()` changes over, `bearings()` gives `turn`, `facing` and `way` to the quest, clockwise from the top in radians |
   | `bar` | `hero`, `fight`, `mine`, `waits` (somebody else has the turn: draw the places as something that cannot be pressed), `places` (twelve, the same for everybody; null is empty; each with `name`, `glyph`, `color`, `left`, `problem`, `on`, `aimed`, `lit`, `group`, `open`, `title`, `wanted`), `own` (twelve more, the open page of the player), `pages` (`name`, `open`, `mark`), `on` (what is switched on), `aiming` (`words`, `ready`, `finish` on the button, `press`: whether A or Y presses it on a controller, `note`: for whom it is on already), `asks` (a walk in a fight waits for a second press: `why`, `danger`, `again` and `press`: how to say yes, `deed`. Show it, or nobody knows why nothing happens), `attacks` (what is left of a full attack: `left`, `reach`, `asks`), `actions`, `turn` (who acts instead), `plight`, `computer` | `press(id)`, `explain(id)`, `change()`, `openPage(index)`, `confirm()`, `cancel()` |
   | `log` | `lines`, the newest last: each with `text`, `tone`, `kind` (`round`, `message`), `short`, `roll` (`natural`, `total`, `goal`, `against`, `good`), `because` ("flanking +2") and `details`, every number taken apart | `close()` |
   | `news` | `messages`, what was gained first, then the newest last: each with `kind` (`quest`, `item`, `level` and so on), `title`, `text`, `pictures`, `going`. What the party has gained has `pictures` (for `ItemPicture`) and goes first. Beside it three things that have happened at most, in a small window one in all; more wait | `dismiss(id)`, `hold(true)` as long as somebody reads |
   | `moment` | `moments`, what happens right now: each with `kind`, `title`, `text`, `sub`, `going`. `found` and `danger` (a trap) are what somebody notices, one at a time. `warn`, `said`, `note`, `bad`, `slain` (an enemy has fallen) and `lost` (one of the party is dying or dead) are plain words, two at most | `dismiss(id)`. They cannot be held: a mouse often rests where they stand |
   | `banner` | `banner`, or null: `id`, `kind` (`begin`, `won`, `fled`, `parted`, `show`), `title`, `sub`, `seconds`, `stays` | `dismiss(id)` puts it away before its time. Not while it `stays` |
   | `dream` | `dream`, or null: `id`, `phase` (`closing`, `dreaming`, `opening`), `seconds`, `colors`. More: [change-what-one-sees-of-a-night.md](change-what-one-sees-of-a-night.md) | `skip()` |
   | `score` | `voices` (who has a line, `writes`), `notes` (each with `who`, `title`, `beat`, `good`, `problem`, `fate`), `ropes` (`from`, `to`, `worth`, `helps`, `state`), `lines` (where a new turn begins, with its `round`), `next` (whose turn could be written as well), `chance`, `picked`, `offers`, `broken`, `onBreak`, `endTurns`, `gather` (who could wait for whom, and who acts before), `apart` (why nobody can gather now), `meeting` (somebody has asked for it), `message` | `pick(id)`, `move(id, beat)`, `remove(id)`, `ask(id)` who can help, `accept(index)`, `forget()`, `turnTo(who)`, `goOn()` writes beyond the line, `play()`, `change()`, `setOnBreak(way)`, `setEndTurns(on)`, `meet(true)` asks whether to gather, `gather()`, `close()` |

   Each field is explained in `packages/game/src/pages.ts`, in `Pages`.
3. Or write it from scratch. This is all of a quest on a scroll in the middle of the top:

   ```tsx
   /** @jsxImportSource @fukuro/game */
   import { definePart } from '@fukuro/game'

   export const STYLE = `
     .my-scroll { position: absolute; left: 50%; top: calc(var(--g-top, 0px) + 1 * var(--u)); translate: -50% 0; padding: calc(0.6 * var(--u)) calc(2 * var(--u)); border: 0; border-radius: calc(0.4 * var(--u)); background: #e9d9b0; color: #2a1c0c; }
   `
   export default definePart({
     id: 'quest',
     doc: 'The quest on a scroll.',
     show({ data: { quest }, orders }) {
       return quest && <button type="button" className="my-scroll" title="Open the journal" onClick={() => orders.open()}><b>{quest.name}</b><br />{quest.next}</button>
     },
   })
   ```

   Its styles go into `css`: `import quest, { STYLE } from './parts/quest.tsx'` and `defineCode(() => ({ parts: [quest], css: STYLE }))`.
4. Build it from the parts of the interface, all from `@fukuro/game/ui`: `Face` (what stands between its tags lies on the picture), `Bar` with `healthColor(health)`, `Glyph`, `CostMark` for an action, `Float`, `Needle`, `Frame`. `Effects` shows what is on somebody, as at our portraits. Above each symbol it says how long it still lasts, from `brief` (`3r`, `5m`, `24h`: rounds, minutes, hours); what nobody counts has none. `Belt` is both our rows as a whole, with what stands above them, for a `bar` that only changes what is around them.
5. What moves with every step, such as `way()`, is not in `data`. Ask for it in `every`, as `apps/studio/src/parts/quest.tsx` does, and write it straight onto the element. So does `bearings()` of the small map, in `apps/studio/src/parts/minimap.tsx`.
6. A compass of your own around the small map: `<LandAround sign={…} reach={14} />` draws the land in the middle, round, already turned, with everything the party knows of. `reach` is how many squares it shows to each side. `sign` says what a mark looks like, or null to leave it out. Everything around it is yours.

## Check

```sh
pnpm check   # in the folder of the game
pnpm dev     # walk, fight, aim at somebody, select somebody else
```

In the engine: `npx vitest run apps/studio/test/screen.test.ts`.

## Pitfalls

- `party` and `turns` place themselves: `interface/layout.yaml` moves whatever has their class. Keep `g-party` (on the road), `g-mates` (in a fight), `g-order`, `g-quest`, `news` or `g-belts` on the outermost element, or say in your styles where it stands.
- `minimap` keeps `g-minimap` on the outermost element, too. Small windows, the open log and the news make room by that name.
- On the road `party` shows everybody, in a fight ours leaves out the one who is `selected`: they have the large picture beside it.
- A `bar` without `Belt` shows `lit`, or nobody with a controller sees where they are. The controller and the number keys work on the places, with Shift on `own`, whatever they look like. The place of `lit` and the facts beside it: `chosen`, and `choose(id)` when the mouse comes to a place.
- In a `log`, put `data-newest` on the line where a controller begins, and `data-ui-scroll` on what scrolls. The panel around it, with its tabs, belongs to the program.
- `news` may not cover what people look at. Ours puts what has happened small at the side (`news`). While a page, a shop or a dark picture lies over the world, the program keeps back what has happened, and shows it afterwards. The log has all of it. Make what has `pictures` stand out: it often comes together with injuries and experience, while the player already reads what somebody says. A conversation holds nothing back: what changes hands in it is told at once, so leave its words free.
- `moment` stands where people look, so it has no panel. Give the letters a dark edge, and look at them on a bright meadow and in a dark cellar. Ours has `g-finds` for what is noticed and `g-calls` for plain words. What is noticed waits while a page, a conversation or the words of a fight stand there; plain words answer a click and come at once. Esc and B on the controller put away what is noticed, whatever your piece looks like.
- In `news` and `moment`, the program counts how long each message takes to read. `going` is the moment for your farewell: ours bursts, and after almost a second the message is gone. Draw it for those with `prefers-reduced-motion`, too, only quieter.
- In a `score`, put `data-pad="score"` on the outermost element and `data-note={id}` on the button of each note: with them the controller finds the sheet, walks over the notes and does its deeds there. Who can help, the broken rope and gathering are questions, so they need `role="alertdialog"` and a button with `data-first`. Ours has them in `g-helpers` and `g-written-ask`, and the light goes back to the sheet after these two.
- `problem` is a sentence that says why something does not work. Show it as dim, and let `press` be: the program then says why.
- They are drawn whenever something happens. Nothing slow in `show`.
- Use `var(--u)` for every size, and look at it in a narrow window.
- On a phone held sideways `party` and `turns` are columns of faces at the left edge, and `bar` is one row: [play-on-a-phone.md](play-on-a-phone.md). Holding a face calls `open` or `look`: of a hero their pages, of an enemy what is known.
