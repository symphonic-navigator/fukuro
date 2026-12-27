# Show items in a window

Use this for every window with things in it: a chest, a shop, a reward. It has the tile, the card that compares, and dragging.

## Files

| File | What to do there |
|---|---|
| `apps/studio/src/ui/item.tsx` | Nothing. `ItemTile`, `ItemCard` and `takeItem` are here |
| Your window, such as `apps/studio/src/gui/GearPage.tsx` | Use them |
| `packages/crpg/src/wear.ts` | A number that `measures` does not know yet |

## Steps

1. Describe the item as an `ItemLike`: `base`, and if it has them `name`, `enhancement`, `masterwork`, `properties`. It does not have to be in the game yet. For an item of the state, `likeOf(item)` does it.
2. Show it as a tile. `place` is where it lies, `about` is what a controller chooses by pointing here, `deed` is what a press does, in words:

   ```tsx
   <ItemTile item={goods} count={3} place="chest" about={key} deed="Take" chosen={key === desk.chosen} onPress={(press) => { if (desk.does(press, key)) take(); else desk.mark(key) }} onLook={(on) => desk.glance(on ? key : null)} />
   ```

   `desk.does` says whether this press does something or only shows the thing. It is the same everywhere: a click shows, a double click does it, a finger shows with the first touch and does it with the second, a controller does it at once.
3. Show the card of the chosen one. With `compare` it says what the item would change for a hero. `facts` and children are for prices and buttons:

   ```tsx
   <ItemCard item={goods} compare={{ state, who: desk.selected! }} facts={[['Price', '15 gold']]}><Plank data-ui-key="x">Buy</Plank></ItemCard>
   ```
4. To let things be dragged, begin with `onTake={(e) => takeItem(desk, e, { item, id, count, from: 'chest' })}`.
5. To let things land, mark the place with `data-item-place="chest"`, or with something after a colon for one of many, such as `worn:armor`. Then say what it takes, for as long as the window is open. The part before the colon is the name in `itemPlaces`:

   ```tsx
   useEffect(() => {
     desk.itemPlaces.set('chest', { problem: (held, to) => (held.id ? null : 'belongs to the shop'), put: (held, to) => putInto(held.id!) })
     return () => void desk.itemPlaces.delete('chest')
   })
   ```
6. `desk.welcomes('chest')` says whether the thing in the hand could land there. Pass it as `wanting`, and the place glows.
7. What a hero puts on or takes off goes through `studio.dress(command)`. In a fight it becomes an order, between fights it is done at once. It gives back why something didn't work.

## Check

- `npx vitest run apps/studio/test/items.test.ts packages/crpg/test/wear.test.ts` passes.
- In the Studio: click, double click and drag with the mouse; with a finger touch once to look and once more to use; with a controller, or the arrow keys, walk over the tiles and read the line at the bottom.

## Pitfalls

- Never change items in the state yourself. A place only gives commands.
- Never act on a single click. The thing jumps away under the mouse, and nobody sees what has happened.
- Pointing at something shows what it would do. Never show a hero without what they wear just because somebody points at it.
- A comparison dresses a copy with the real rules. A new ring needs no line anywhere to be compared.
