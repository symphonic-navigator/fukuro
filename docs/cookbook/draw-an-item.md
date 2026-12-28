# Draw an item

Use this when a new item should have its own picture in the bag, or a new magic property should show on every picture.

A game can bring finished pictures of its items instead: `interface/items/<name>.png`, see [bring-your-own-look.md](bring-your-own-look.md).

## Files

| File | What to do there |
|---|---|
| `packages/ui/src/item-art.ts` | Draw the item in `ITEM_ART`, or the magic in `AURAS` |

## Steps

1. The name of the picture is the id of the item without `item.`: `item.short-sword` has the picture `short-sword`. Nothing else has to be told about it. An item with another name takes a picture that is there with `look: { picture: gloves }`.
2. Add a line to `ITEM_ART`. The field is 64 by 64. A picture is a list of pieces, from back to front, and a piece says what it is made of and where:

   | Written | Drawn |
   |---|---|
   | `steel M10 10L20 20H10Z` | A surface of steel with an outline |
   | `steel+ M…`, `steel- M…` | The side in the light, the side in the shade |
   | `~2.5 wood M10 10L20 20` | A line, 2.5 wide, with an outline |
   | `'1 steel- M10 10L20 20` | A scratch: a thin line without an outline |
   | `{ inside: 'M…Z', pieces: […] }` | Pieces that are cut off at an outline, such as the rings of mail |

   The materials are in `MATERIALS`. They bring light, shade and outline with them, so all items look as if one hand had made them.
3. Long things are drawn upright, tip up, between y = -9 and 73, with `across: true`. They are laid across the field at the end. For blades, hilts, hafts and axe heads there are helpers at the top of the file.
4. Scrolls and wands share one picture for each kind, and carry the sign of their spell. `sign` says where it goes: x, y, size and color. Give it to the picture of any other thing that holds a spell.
5. For a magic property, add its name without `feature.` to `AURAS`: a color for the glow, and pieces that lie on top of every item. This one is only a glow:

   <!-- from: packages/ui/src/item-art.ts -->
   ```ts
   magic: { color: '#7aa8ff', pieces: [] },
   ```

## Check

- `npx vitest run packages/ui apps/studio/test/items.test.ts` passes. It checks that every piece can be drawn, and that every item of the rules has a picture of its own.
- `pnpm dev`, give the item to a hero, press Play, then I. Look at the tile and at the large picture on the card.

## Pitfalls

- An item without a picture gets the one of the closest thing: by the shape of the weapon, the kind of armor, the place where it is worn, or what a drink does. Items of a game need not be drawn to work.
- Two or three materials are enough. Fine detail vanishes in the bag, where a picture is 50 pixels wide.
- How good an item is belongs to the frame, not to the picture. `qualityOf` in `apps/studio/src/game/item-looks.ts` finds it out.
