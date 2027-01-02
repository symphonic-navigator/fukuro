# Replace a page of the interface with your own

Use this when a game should show a page of the book its own way: the companions as a constellation, the camp as a drawing. You begin with a copy of ours, and nothing in the engine changes. For one line more, [add a line](add-a-line-to-a-page.md). For a page we do not have, [add a page](add-a-page-to-a-game.md).

## Files

| File | What you do there |
|---|---|
| `code/parts/<id>.tsx` in the folder of the game | The page |
| `code/index.ts` | Lists it in `parts`, and its styles in `css` |

## Steps

1. Find the page. Who comes along, who stays at home, and the night are the page `camp`. `pnpm new part camp` in the game copies it to `code/parts/camp.tsx`. It enters it in `code/index.ts` as well, or says what to write if that file is written in a way it does not know. In the Studio: **Interface, Pages and windows, Copy** ([dress-a-game-in-the-studio.md](dress-a-game-in-the-studio.md)). It comes to this:

   ```ts
   import { defineCode } from '@fukuro/game'
   import camp from './parts/camp.tsx'

   export default defineCode(() => ({ parts: [camp] }))
   ```

   Every page of the book can be copied: `map`, `journal`, `hero`, `gear`, `potions`, `skills`, `feats`, `spells`, `formation`, `preparations`, `bestiary`, `library`, `grounds`, `companions` and `camp`. So can six windows outside the book: `goods`, the bag beside a chest, somebody who has fallen, or a merchant, `talk`, a conversation, `ready`, the card that gets the party ready, `difficulty`, the levels of difficulty, `quality`, that of the picture, and `replay`, who has done what in the last fight. What is always on the screen, such as the party and the action bar: [replace-a-piece-of-the-screen.md](replace-a-piece-of-the-screen.md).
2. `pnpm dev`, press Play, press N. It looks as before, but it is yours now.
3. Change it. The page gets everything ready-made:

   <!-- from: apps/studio/src/parts/camp.tsx -->
   ```tsx
   export default definePart({
     id: 'camp',
     doc: 'Who comes along, who stays at home, and the night.',
     show({ data: { people, wanting, noSwap, noRest, tonight, rations, place, canVisit, visiting }, orders }) {
   ```

   | It gets | What it is |
   |---|---|
   | `data` | What this page shows. For `camp`: `people` (those along first, each with `along` and `because`, why they cannot change places), `wanting` (who has something to say; a press is `talk(key)`), `noSwap`, `noRest`, `rations` (what is eaten tonight and by whom, or null), `place` (the risk of a raid, food that is there, and what a night here gives), `canVisit`, `visiting` |
   | `orders` | What it can do. For `camp`: `swap(id)`, `rest()`, `feed(id)`, `visit(on)` |
   | `party` | Everybody who belongs to the player: `id`, `name`, `classes`, `kin`, `hp`, `maxHp`, `health` (0 to 1), `dead`, `along`, `effects` (each with `name`, `harms`, `glyph`, `left`, `rounds`, `gives` and `words`, so that nobody has to guess how long a spell lasts), `character` |
   | `selected`, `select(id)` | The hero the player has selected |
   | `chosen`, `choose(key)` | What is picked on this page. It is forgotten when the page closes |
   | `open(page)` | Goes to another page: `open('hero')`. `open(null)` closes the book |
   | `game`, `change(effects)`, `every` | The same as in a [panel](add-a-panel.md) |

   What `data` and `orders` are on the other pages:

   | Page | `data` | `orders` |
   |---|---|---|
   | `journal` | `quests` (open ones first, each with `text`, `objectives`, `next`), `following`, `canShow` | `follow(quest)`, `show(quest)` on the map. `notes` and `read(note)` are still there for older copies: what was found to read has the page `library` now |
   | `library` | `acts` of the story, the newest first, each with its `name` and its `documents` (by place, the newest first; `read` is false until somebody has read it). `name` is null in a game without acts | `read(document)`. `<NoteList>` and `<NoteText>` do all of it |
   | `map` | `name`, `floors`, `floor`, `size`, `marks`, `picked`, `spot`, `feet`, `pinned` (there is a waypoint), `journal` (what the page of the journal gets, or null) | `pick(mark)`, `point(x, y)`, `turnTo(floor)`, `walk()`, `follow()`, `pin()` sets a waypoint or takes it away, `journal.follow(quest)`, `journal.show(quest)` |
   | `bestiary` | `groups` of creatures, `now`, `beside`, `other`, how they are sorted | `choose`, `version`, `pin`, `read`, and `turnGroup`, `turnOrder`, `turnShow` |
   | `companions` | `you`, `values` (which numbers there are), `people` (each with `regards`, `learned`, `memories`), `shared` | none: which one is looked at is the business of the page, `chosen` and `choose` keep it |
   | `grounds` | `grounds` the party has met, each with its `facts`, its `changes` and what it comes `from`; `now` | None. `choose` of the part reads another one |
   | `skills` | `chapters` of skills (each with its `tags`, and `because`: why not now), `tags` with how many each would leave, `about` (facts to show) and its `words`, `carrying`, `onBar`, `defensive` | `take(key)` in the hand, `drag`, `mark`, `tag(tag)`, `clearTags()`, `reset()`, `done()`, `castDefensively(on)` |
   | `spells` | `book`, `slots` and `levels` (highest first), `scrolls`, `about`, `problem`, `said`, `plans` | `press(id)`, `more`, `less`, `undo()`, and for the lists `openPlans`, `take`, `keep`, `name`, `rename`, `remove` |
   | `formation` | `shapes` (`own`: the player has made it), `reach`: so far somebody can be put, `room`: so many shapes the player can still make, `people` (each with `leads`, `alone`, and the place `back` and `side` of whoever leads) | `walkAs(shape)`, `put(who, back, side)`: moves somebody, and makes a shape of the player's own if it was one of the engine, `copy()`, `drop(shape)`, `show(who)`: their page, one step deeper |
   | `preparations` | `people`, `parts` (each with `rows`; a row has `supply`, what is left of it, and `cells`, one for each hero), `about`, `nights`, `suggested`, `canUndo`, `said` | `toggle(spell, who)`, `toggleAll`, `turnCaster`, `turnPart`, `setNights(on)`, `suggest()`, `undo()`, `prepare(part)` |
   | `hero` | `hero`, `main`, `scores`, `skills` (figures with `value` and `parts`), `about` (the one that is looked at), `progress`, `effects`, `abilities`, `leanings`, `regards`, `computer` | `leaveToComputer(on)`, `openLevels()`, `openReactions()`, `openPortrait()` |
   | `reactions` | `who` (null: everybody), `name`, `reactions` (each with `when`, `costs`, `mode`, `limit`, `own`, `usual`, `apart`), `now` | `about(who)`, `turnWho(by)`, `set(id, mode)`, `turnMode`, `turnLimit`, `reset(id)` |
   | `gear` | `places` (`side`, `thing`, `both`, `wanted`), `bag`, `near`, `numbers` (`now`, `then`), `about`, `acts`, `empty`, `together`, `asking`, `purse`, `sifting` | `press(id, how)`: puts it on, takes it off, or drinks it, as its `deed` says. `act('use')` does the same, `point`, `drag`, `mark`, `act(id)`, `actTogether`, `turn` and `settle` (how many), `sift`, `nextKind`, `nextOrder`, `turnAround` |
   | `feats` | `chapters` (each with its `feats`: `name`, `text`, `from`), `about` | none |
   | `potions` | `chapters` (each with its `things`), `now`, `about`, `costs` (what it takes in a fight, and who may strike first) | `use(id)`: the hero drinks it |
   | `goods` | `there`, `bag`, `money`, `trades`, `counter` (null without a merchant), `about`, `marked`, `asking`, `leaving`, `sifting`, `canLookBack` | `press(id)`, `mark`, `ask(id)`, `lay(id, n)`, `together()`, `undo()`, `leave()`, `stay()`, `lookBack()`, and those of `sifting` |
   | `replay` | `title`, `sub`, `tab`, `hero`, `party`, `records` (`name`, `value`, `note`, `who`, `watch`), `everybody`, `loot` (null if there is none) | `watch(id)`, `film()`, `whole()`, `look(id)`, `turn(tab)`, `take()`, `leave()` |
   | `ready` | `parts` (each with `words`, `whole`, `counted`, `takes`), `now`, `people` (armor class `from` and `to`), `casters`, `missing`, `canTakeBack` | `prepare(part)`, `plan()`, `takeBack()`, `close()` |
   | `talk` | `speaker` (with `regards`), `turns` (what was said), `answers` (each with `skill`, `chance`, `because`, `rollers`, `minded`), `reactions` (what the last answer has done to people), `question`, `moment`, `count`, `busy` | `say(id)`, `answer(id)` for `question`, `hand(id, roller)` lets somebody else roll |
   | `difficulty` | `running` (false before a new game), `levels` (each with `on`, `own`, `problem`), `text`, `summary`, `from` (the level an own one began with), `groups` of lines (`value`, `tag`, `was`, `least`, `most`, `settled`), `bigger`, `problem`, `current`, `example` | `look(id)`, `turn(line, by)`, `undo(line)`, `undoAll()`, `take()`, `leave()` |
   | `quality` | `qualities` (each with `on`, `own`, `note`), `text`, `from`, `current`, `groups` of lines (`value`, `tag`, `was`, `least`, `most`), `now` (`pace`, `pixels`, `effort`, `backend`) | `look(id)`, `turn(line, by)`, which counts at once, `undo(line)`, `undoAll()`, `take()`, `leave()` |

   `reactions` lies behind the page `hero` and has no pennant. Levels, which fill the whole window, and the portrait studio lie there too and belong to the program: a page of your own opens them with its orders. The bar below the page `skills` belongs to the program: it takes what is in the hand.

   `goods`, `talk`, `ready`, `difficulty`, `quality` and `replay` are no pages of the book: no pennant, no `page` in `definePart`. The frame, and what lies on its edge, belong to the program. Another place or size for a conversation: styles for `.g-talk`, with `!important`. The camera makes room for as much as it takes at the bottom.

   Each field is explained in `packages/game/src/pages.ts`, in `Pages`, and in `contract.ts`, in `PartProps`.
4. Build it from the parts of the interface. They wear the look of the game, and keyboard, mouse and controller know them:

   | From `@fukuro/game/ui` | What it is |
   |---|---|
   | `Page` | The page itself, with the line of buttons at the bottom. Its children are columns: `section`, `aside` |
   | `Scroll` | One column that scrolls |
   | `Speaker` | In a conversation: the face of whoever one talks with, `<Speaker id={speaker.id} />`. It looks at the player and speaks |
   | `Face` | A portrait: `<Face id={it.id} size={6} framed />`. Without `size` it is as wide as its place. `whole` shows all of the picture, for a large one |
   | `Creature` | The picture of a creature of the bestiary: `<Creature of={it.key} />` |
   | `Land` | The land on the page `map`, which mouse, fingers and controller move: `<Land marks={marks} sign={(it) => it.name} />`. What stands between its tags lies in the place of our picture, such as a drawn map |
   | `Who` | The faces of the party, to change the hero |
   | `Lines` | Where [lines](add-a-line-to-a-page.md) may stand: `<Lines at="camp.person" about={it.id} />` |
   | `Heading`, `Plank`, `Row`, `Choice`, `Bar`, `Glyph`, `Sign` (a skill with its strength), `Frame`, `Rule`, `Float` | Heading, button, row of a list, a value to change, bar, symbol, frame, line, the float of a quest that is followed |
   | `Facts` | Everything about a skill or a spell: `<Facts of={data.about} />` |
   | `ItemTile`, `ItemCard` | A thing as a tile, and everything about it: `<ItemTile of={it} />`, `<ItemCard of={data.about} />`. More: [show-items.md](show-items.md) |
   | `ItemPicture`, `ItemSigns` | Only the picture of a thing, and the small signs on it: marked, better, for sale, quest item, and whether it suits the hero (`fit`) |
   | `SetTag` | On a tile: whose weapon sets the thing is in. `<SetTag of={it.ready} />` |
   | `Sieve` | Which kinds of things show, and in which order: `<Sieve of={data.sifting} orders={orders} />`. With it the strict filters "Wearable" and "Usables" |
   | `Verdict` | Whether a thing suits the hero, and why: `ItemCard` has it already, and it is null if the game says `show-fit: false` |
   | `Reading`, `Answers`, `Die` | For `talk`. `Reading` scrolls to what is new and lets the player read on; each line in it needs `data-line={line.id}`. `Answers` holds everything one can answer, so that a controller stays there; each answer needs `data-option={it.id}`, and `key={data.moment}` on `Answers`. `<Die of={it.id} />` is the die before it falls |
   | `Scale` | A number of the story on its line, with the steps: one of `regards`. See [show-a-value.md](show-a-value.md) |
   | `Progress`, `Leaning` | For `hero`: experience up to the next level, and where somebody stands between two ends, such as good and evil |
   | `Figure` | The hero in the round, in what is worn or tried on. For `gear` |
   | `Question`, `Choose`, `Dial`, `NameIt` | A question above everything: anything you like, one of a few things, how many, a name (with letters to pick for a controller) |
   | `Cap`, `useHand()` | A button of whatever the player holds, and what that is: `mouse`, `keys` or `pad` |

   `useState`, `useEffect` and the others come from `@fukuro/game/react`.
5. Say what a press does, on every element that can be pressed: `data-deed="Send home"` stands at the bottom of the page, `data-ui-start` marks where the light begins, `data-ui-key="y"` gives a button the key Y. The arrow keys and the cross of a controller go to whatever lies in that direction, wherever you put it.
6. Lay it out with styles of your own: a text in the file of the page, which `code/index.ts` puts into `css`. With `import camp, { STYLE } from './parts/camp.tsx'` that is `defineCode(() => ({ parts: [camp], css: STYLE }))`.

   ```tsx
   export const STYLE = `
     .my-stars { position: relative; min-height: calc(34 * var(--u)); }
     .my-stars button { position: absolute; background: none; border: 0; color: inherit; }
     .my-stars button:is([data-pad-on], :hover) { filter: drop-shadow(0 0 calc(1 * var(--u)) var(--glow)); }
     [data-room~=tight] .my-stars { min-height: calc(44 * var(--u)); }
   `
   ```

   Measure in `var(--u)`: it grows with **Settings, Size**. A line of text is about 1.5 high, and the book is about 100 wide on a large screen. `[data-room~=narrow]`, `brief` (no room for the names of all pages), `slim`, `tight` (one column, a phone held upright) and `low` are for small screens. Colors: `--lamp`, `--glow`, `--text`, `--soft`, `--good`, `--bad`, `--line`.

   Lines between things, as in a constellation or a family tree: give each thing a place in percent, and draw behind them in the same measure. Nothing has to be measured then, at any size:

   ```tsx
   <div className="my-stars">
     <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">{pairs.map(([a, b], i) => <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} vectorEffect="non-scaling-stroke" />)}</svg>
     {stars.map((it) => <button key={it.id} type="button" style={{ left: `${it.x}%`, top: `${it.y}%`, translate: '-50% -50%' }}>…</button>)}
   </div>
   ```

   A portrait is higher than it is wide. Round: `.my-stars .g-face { aspect-ratio: 1; border-radius: 50%; }`.

   The pennant, the key and the place in the wheel stay. Another name and symbol: `page: { name: 'Stars', glyph: 'star' }` in `definePart`.

7. Keep up with ours. The second line of a copy says what it was made from. `pnpm check` tells you when ours has changed since. Your copy still works. Look at what is new with `git log -p -- apps/studio/src/parts/camp.tsx` in the engine, take over what you like, and write the number from the message into that second line.

## Check

- `pnpm check` in the game.
- `pnpm dev`: open the page, do everything on it with the mouse, then with arrow keys and Enter alone. Then **Settings, Size** at 200 %, and a window as small as a phone.
- For `camp` somebody has to wait at home, and swapping has to be allowed. In a scene to try it in: `swap: anywhere`, and `reserve: true` on a hero ([let-the-party-rest-and-swap.md](let-the-party-rest-and-swap.md)).
- `pnpm play` shows it as players will have it. Run `pnpm check` first: packing does not look for mistakes. A script that takes pictures finds the finished game in a frame of the page (`page.frames()` in Playwright); in `pnpm dev` there is none.

## Pitfalls

- The map shows the journal beside it where there is room. A page of yours in the place of `map` or `journal` is on its own: then both have a pennant. If your map shows the journal as well, say `beside: 'journal'` and draw `data.journal` whenever it is not null, with `<QuestList>` and `<QuestStory>` or in your own way. A copy of our map does.
- `quality` lies at the left, so that one sees the picture beside it, and is given new numbers every second.
- `difficulty` is also shown before a game begins. There is no `game` to ask then, and no party: `example` can be null. A row with `data-about={level.id}` is looked at as soon as the light is on it.
- A copy of `talk` keeps `Reading` and `Answers`, whatever it looks like. Without them Space and a controller do nothing there. The number keys always work.
- Begin the file with `/** @jsxImportSource @fukuro/game */`, and import only from `@fukuro/game…`. The classes of Tailwind do not work here.
- `noSwap`, `noRest` and `because` are sentences that say why something is not possible. Show them; an order that is not possible does nothing.
- If your page breaks, ours shows in its place, and the message says what went wrong.
- A page that only adds something still needs all that ours could do: swapping, sleeping, going to the camp and back.
- The copy is under the licence of the engine, MPL 2.0: whoever gets the game may have the source of this file.
