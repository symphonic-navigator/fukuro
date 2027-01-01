# Add a look of the interface to the engine

**For a look of one game you need none of this:** [bring-your-own-look.md](bring-your-own-look.md).

Use this when every game should be able to choose frames, buttons and wheels made of something else: ice, brass, bones. There are two looks: `driftwood`, and `wire-and-thorns` with two sides that share the screen. To choose one for a game or change it in a story, see [change-the-look-of-the-interface.md](change-the-look-of-the-interface.md).

## Files

| File | What to do there |
|---|---|
| `packages/ui/src/skin/skins.ts` | The look: name, sides, colors |
| `packages/ui/src/skin/art/*.webp` | 13 pictures for each side |
| `packages/ui/tools/draw-frames.py` | Draws the pictures of the looks that are there. A new material is a few lines |

## Steps

1. Add the look to `SKINS`. Its key is what games and stories write, so it never changes.

   <!-- from: packages/ui/src/skin/skins.ts -->
   ```ts
   driftwood: { name: 'Driftwood', doc: 'Bleached boards, hemp rope and sailor\'s knots around tarred sailcloth. Belongs to nobody.', sides: ['driftwood'] },
   ```

   One side fills the screen. With two, a seam runs through every frame: the left side belongs to those who lean to the high end of the [leaning](add-a-leaning.md) with `seam: true`, the right one to the others, and the seam moves with the hero who is selected.
2. Give it colors, if the usual ones do not fit. `lamp` is the light around what is chosen, `night` the ground, `soft` the quieter text, `board` the hub of a wheel, `flag` the pennant of the open page, `paper` the light sheet of the score, with dark ink on it.

   <!-- from: packages/ui/src/skin/skins.ts -->
   ```ts
   colors: { lamp: '#fff1cf', night: '#120d12', soft: '#c5bcc0', board: '#3a3036', flag: 'linear-gradient(90deg, #a98a45, #8c2a16)', paper: '#d8ccc0' },
   ```
3. Make the pictures: `<part>-<side>-dim.webp` as it lies there in the dark, and `<part>-<side>-lit.webp` where the lamp falls on it. The parts are `big`, `small`, `plank`, `slot`, `wheel` and `rule`. Add `cloth-<side>.webp`, 512 by 512, which repeats and lies behind the text.

   Take the size of the pictures that are there: a frame is cut into nine, corners stay and edges repeat, and where it is cut stands in `packages/ui/src/skin/skin.css`, at `--slice`. Both pictures of a part have the same shape, only the light differs.

   `chosen.webp`, the golden rope around the selected hero, belongs to no look: it is the same in all of ours, so that players always find it. Leave it as it is.

   The script draws such pictures as little landscapes with two lights. In it, a material is an entry in `LIGHT`, `ROPE`, `BEAD` and `HEART`, and one in each part:

   ```sh
   cd packages/ui/tools && uv run --with numpy --with scipy --with pillow python draw-frames.py            # all of them
   uv run --with numpy --with scipy --with pillow python draw-frames.py frame_big:driftwood cloth          # one part of one side, and the cloths
   ```

   Pictures of another origin work as well. They have to be your own, or free to be given on.

## Check

- `npx vitest run packages/ui/test/skins.test.ts` says which pictures are missing.
- Write `interface: <your look>` into `game.yaml` and look at every page of the book, a conversation, the wheel (hold R), and a fight. Then with **Settings, Size** at 200 %.
- Text on `night` needs a contrast of 4.5 to 1 at least, `soft` included.

## Pitfalls

- A corner that is higher than the place it is cut at repeats along the whole edge. Draw nothing across the cut.
- Put nothing bright where text can stand. The cloth lies behind all of it.
- A look only changes how parts look, never where they are. Hands know the way.
