# Show items in a window

Use this for every window with things in it: a chest, a shop, a reward. It has the tile, the card that compares, and dragging.

## Files

| File | What to do there |
|---|---|
| `packages/game/src/ui.tsx` | Nothing. `ItemTile`, `ItemCard`, `ItemPicture` and `Sieve` are here, and a page of a game may use them too |
| `apps/studio/src/gui/things.ts` | Nothing. It makes the data they show: `thingOf`, `sheetOfThing`, `changesFor` |
| `apps/studio/src/game/hold.ts` | Nothing. `takeItem` begins to drag |
| The data of your window, such as `apps/studio/src/gui/gear.ts` | What lies there, and what can be done with it |
| Your window, such as `apps/studio/src/parts/gear.tsx` | Shows it |
| `packages/crpg/src/fit.ts` | Does it suit the hero? `fitOf` says it from the rules, `passes` is what the filters "Wearable" and "Usables" let through |
| `packages/crpg/src/wear.ts` | A number that `measures` does not know yet |

## Steps

1. In the data, describe the item as an `ItemLike`: `base`, and if it has them `name`, `enhancement`, `masterwork`, `properties`. It does not have to be in the game yet. For an item of the state, `likeOf(item)` does it. `thingOf` makes a `Thing` of it, `deed` is what a press does, in words:

   ```ts
   const thing = thingOf(likeOf(item), content, { id: item.id, count: 3, deed: 'Take', problem: null })
   ```
2. In the window, show it as a tile. `place` is where it lies, `about` is what a controller chooses by pointing here:

   ```tsx
   <ItemTile of={thing} place="chest" about={thing.id} deed={thing.deed} chosen={thing.id === data.now} onPress={(how) => orders.press(thing.id, how)} onLook={(on) => orders.point(thing.id, on)} />
   ```

   In the order `press`, `desk.does(how, id)` says whether this press does something or only shows the thing. It is the same everywhere: a click shows, a double click does it, a finger shows with the first touch and does it with the second, a controller does it at once.
3. Show the card of the chosen one. In the data `sheetOfThing(like, content, compare, facts)` makes it. With `compare` it says what the item would change for a hero, and `result` of it is `changesFor(state, content, who, like)`. `facts` are for prices, such as `[['Price', '15 gold']]`. What stands between the tags comes below, for buttons:

   ```tsx
   <ItemCard of={data.about}><Plank data-ui-key="x">Buy</Plank></ItemCard>
   ```
   `ItemTile` shows by itself that something is a quest item (`quest`, which follows from `kind: 'quest'`) and that it is new in the bag (`isNew`). A tile you draw yourself takes `<ItemSigns quest={it.quest} />` and `data-new={it.isNew || undefined}` on a `.ui-frame` or `.ui-item-slot`. `world.fresh` holds the IDs of what is new. Whatever `desk.choose`, `mark` or `glance` gets, by its ID, is not new any more, so your window has nothing to do for it.
4. To let things be dragged, give the tile `onTake={(e) => orders.drag(thing.id, 'chest', e)}`. The order calls `takeItem(desk, event, { item, id, count, from })`.
5. To let things land, mark the place with `data-item-place="chest"`, or with something after a colon for one of many, such as `worn:armor`. An `ItemTile` does it with `place`. Then say what it takes, in the order `drag` before `takeItem`. The part before the colon is the name in `itemPlaces`:

   ```ts
   desk.itemPlaces.set('chest', { problem: (held, to) => (held.id ? null : 'belongs to the shop'), put: (held, to) => putInto(held.id!) })
   ```
6. `desk.welcomes('chest')` says whether the thing in the hand could land there. Give it to the window in the data, pass it as `wanting`, and the place glows.
7. What a hero puts on or takes off goes through `studio.dress(command)`. In a fight it becomes an order, between fights it is done at once. It gives back why something didn't work.

8. To show whether something suits the hero, three things are enough. `fitFor` works it out once for each state of the world:

   ```ts
   const fit = fitFor(state, content, who, likeOf(item), item.id)
   const tells = showsFit(studio) // false if the game keeps it to itself: `show-fit: false` in its settings
   const thing = thingOf(likeOf(item), content, { id: item.id, fit: tells ? signOfFit(fit) : null })
   const about = sheetOfThing(likeOf(item), content, compare, facts, false, tells ? verdictOf(state, content, who, desk.party, likeOf(item), item.id) : null)
   ```

   | `level` | Means | Sign |
   |---|---|---|
   | `good` | Better than what they have, or made for what they can do. `mixed`: worse at something else | Gold corners and a triangle, two-way if `mixed` |
   | `idle` | Does no harm and no good | None |
   | `unfit` | Not trained with it, their spells would fail, or they cannot read it. They may still take it | Gray, with a crossed circle |
   | `has` | Theirs already | None |

   `ItemTile` and `ItemCard` draw all of it. A tile of your own takes `<ItemSigns fit={it.fit} />`.
   What `featsOfParty(state, content, who, desk.party, base)` gives is the last thing `sheetOfThing` takes: whoever has feats for this kind of weapon.
9. For the two filters, `sifted(list, kind, passes, rank)` gives what passes, the best first, and how much is hidden. Give it to `siftingOf`. `<Sieve>` draws the buttons, and the line that says how much is hidden. "Wearable" is one flick of the right stick from "All" (F), "Usables" one flick the other way (U).

## Check

- `npx vitest run apps/studio/test/items.test.ts packages/crpg/test/wear.test.ts` passes.
- In the Studio: click, double click and drag with the mouse; with a finger touch once to look and once more to use; with a controller, or the arrow keys, walk over the tiles and read the line at the bottom.

## Pitfalls

- Never change items in the state yourself. A place only gives commands.
- Never act on a single click. The thing jumps away under the mouse, and nobody sees what has happened.
- Pointing at something shows what it would do. Never show a hero without what they wear just because somebody points at it.
- The signs follow from the rules. There is no list of items or classes, so a new item needs nothing. If a verdict is wrong, repair `fitOf` and write a test with the numbers of the rulebook.
- `fitFor` dresses a copy of the world. For one hero and one bag that is quick, for the whole party it is not: `apps/studio/src/gui/waiting.ts` does it a little at a time.
- A comparison dresses a copy with the real rules. A new ring needs no line anywhere to be compared.
