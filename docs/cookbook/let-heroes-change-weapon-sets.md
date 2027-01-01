# Let heroes change weapon sets

Use this to say how many weapon sets a hero has, to let a script or a story deal with them, and to show them on a page of your own. A set is what the hands hold: sword and shield in the first, a bow in the second. It is changed as a whole. Nothing has to be done for it to work: every hero of the party has four.

## Files

| File | What you do there |
|---|---|
| `game.yaml`, under `settings`, or `stories/<name>/settings.yaml` | `weapon-sets`: how many, from 1 to 8 |
| `packages/rules/src/sets.ts` | Nothing. The rules of it: `setsOf`, `keeperOf`, `arrange` |
| `packages/rules-data/content/…` | An effect with the rule `draws-freely` makes changing free, as Quick Draw does |
| A page of your own, instead of `gear`, `bar` or `goods` | `data.sets`, `orders.takeSet`, `<SetTag>` |

## Steps

1. How many sets a hero may have can be a question of balance. Say it once for the game:

   ```yaml
   # game.yaml
   settings:
     weapon-sets: 2   # 1: no sets at all, the page of gear shows both hands as places of the figure
   ```

   An old save that has more keeps its first ones. What was only in the others lies free in the bag.
2. What a set can hold: everything in a slot that has `quick: true`, in the engine the main hand and the off hand. [A slot of your own](add-to-the-lists.md) with `quick: true`, such as a third hand, is part of the sets at once.
3. The rules, which need nothing from you:
   - One thing can be in several sets of the same hero. It belongs to one hero only; whoever wants it for somebody else is asked first.
   - What is in a set stays in the bag of the party: it cannot be sold, put down, given away or marked. The reason is `whyKept(state, keeper)`.
   - In a fight, changing what is in hand takes one move action for the whole set, provokes nothing, and more changes in the same turn are free until something else is done. With the hands as they were at the start, the action is there again. Sets that are not in use can be changed for nothing.
   - What falls out of a hand keeps its place in the set, and is back in hand when it is picked up or the fight is over.
4. In code there is one command for everything: the sets as they should be, and which one is in hand.

   ```ts
   execute(state, { type: 'arrange', actor: 'brana', sets: [{ 'main-hand': 'longsword-1', 'off-hand': 'heavy-shield-2' }, { 'main-hand': 'longbow-3' }], active: 1 }, content)
   ```

   `setsOf(w, id)` reads them, `withPiece` and `withoutPiece` make another set, `swapPiece` puts one thing in the place of another. None of these changes anything by itself.
5. Enemies have no sets: they draw what they carry. Heroes who are played by the computer change to a set that has the weapon they want.
6. Something made for work, such as an oar, says `weapon: { …, tool: true }`. A hero who begins the game with it in their hands has their weapons laid out in the next sets, and takes up the first of them for nothing when a fight begins. Whoever has nothing better goes on with the tool.
7. On a page of your own, `gear` gives you `data.sets`: every set with its places, its numbers, what it costs, `turn` (whether the action is spent), `reset` and `setsAsk`. The bar has `data.sets` too, as soon as a second set has something in it. A small tag on a tile says whose a thing is:

   ```tsx
   <ItemTile of={it}><SetTag of={it.ready} /></ItemTile>
   ```

## Check

```sh
npx vitest run packages/rules/test/sets.test.ts packages/crpg/test/goods.test.ts apps/studio/test/hero-pages.test.ts   # all green
pnpm dev   # press Play, open Gear (I): 1 to 4 take a set, a double click puts a thing in or takes it out, N in all sets, Z resets
```

In a fight hold Z, or B on a controller, for the wheel of sets; this works from the action bar too. With a controller the tiles beside the bar come after the last skill to the right, and A takes one. A `bar` part of your own gets that by itself if its tiles are buttons inside an element with the class `g-bar-sets`, without `data-ui-skip`. On the road, left on the cross takes the next set that has something in it.

## Pitfalls

- Do not give a hero a weapon with `equip` in a script when they have it in a set already: use `arrange`, or the set in use is changed with it.
- A thing in a set has only one place in the game, worn or in the bag. Never copy it into each set: two sets with the same id are what makes it one sword.
- `weapon-sets` is a setting and counts at once, also in old saves. A level of difficulty can say another number: `settings: { weapon-sets: 2 }`.
