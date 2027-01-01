# Bring your own look, symbols and item pictures into a game

Use this when the frames, colors, letters, symbols or pictures of items should be those of your game. Nothing in the engine changes: all of it lies in the folder `interface/` of the game. Whatever you leave out stays as it is in the engine, so begin with one line and go on as far as you like.

## Files

| File | What you do there |
|---|---|
| `interface/<look>/look.yaml` | A look: its name, colors, fonts |
| `interface/<look>/frames/` | Pictures of its frames |
| `interface/<look>/symbols/`, `interface/<look>/items/` | Symbols and pictures of items that only this look has |
| `interface/symbols/`, `interface/items/` | Symbols and pictures of items for every look |
| `game.yaml` | `interface: <look>`, if the game begins with it |

`interface/console/` in the engine is a finished example: gunmetal and an amber screen. Copy the folder into your game and change it.

## Steps

1. `pnpm new look "Brass and steam"` writes `interface/brass-and-steam/look.yaml`. The name of the folder is what `game.yaml` and stories write, so do not change it later.
2. Write it into `game.yaml`: `interface: brass-and-steam`. A story can change to it as well, with the flicker of the lamp: [change-the-look-of-the-interface.md](change-the-look-of-the-interface.md).
3. Choose colors and fonts.

   <!-- from: interface/console/look.yaml -->
   ```yaml
   colors:
     lamp: "#ffb347"
     night: "#0f1713"
     text: "#f6e7c8"
   ```

   | Color | Where it is |
   |---|---|
   | `lamp` | The light around whatever is chosen |
   | `night` | The ground under text. Everything else that is dark follows from it |
   | `text`, `soft` | Text, and quieter text |
   | `good`, `bad` | What helps, what hurts or is missing. Also the rings that say whom a skill works on |
   | `board` | Pennants of the pages, the hub of a wheel |
   | `flag` | The pennant of the open page. May be a gradient |
   | `paper` | The sheet of the score. Dark ink is written on it, so keep it light |

   `fonts: { title: my-font.woff2, text: "Georgia, serif" }`: a file beside `look.yaml` (`.woff2`, `.woff`, `.ttf`, `.otf`), or families as in styles. Families need the quotes because of the comma. Letters the font lacks come from the usual one.
4. Draw frames. Put pictures (`.svg`, `.webp`, `.png`, `.jpg`) into `frames/`, named after the part. One for each part is enough:

   | Name | Size | What it is |
   |---|---|---|
   | `big` | 960 × 960 | Frame of the book and of large windows. Cut into nine at 240 from each edge: corners stay, edges repeat, the middle is not drawn |
   | `small` | 384 × 384 | Frame of small windows and portraits. Cut at 96 |
   | `plank` | 480 × 120 | A button, all of it. The ends are cut at 60, the middle is stretched |
   | `slot` | 160 × 160 | A place in the row of skills, with its ground |
   | `wheel` | 880 × 880 | The wheels, with eight parts and the hub. The first part is at the top, and every part looks much the same: for more or fewer places the picture is put together from pieces of itself |
   | `rule` | 960 × 72 | The line under a heading |
   | `cloth` | 512 × 512 | Lies behind text and repeats |
   | `chosen` | 384 × 384 | The golden frame around the selected hero. Cut at 96, and its line runs 40 inside the edge. One for the whole look: no sides, no `-dim` or `-lit`. The light behind it stays golden |

   Other sizes work if the shape is the same. Then say where a frame is cut, in the pixels of your picture: `slice: { big: 120, small: 48, plank: 30, chosen: 48 }`.

   The lamp follows the pointer and makes a picture brighter where it shines. For more than that, draw two: `big-dim` and `big-lit`. A look with `based-on: wire-and-thorns` has two sides that share the screen, and `big-wire` and `big-thorns` are for one of them. The most exact name wins.
5. Replace symbols: the file has the name of ours, such as `map.svg`. They are in `packages/ui/src/glyphs.ts`, and a name that does not exist is answered with all of them. Of an SVG only the shape counts; it takes the color its place gives it. Other pictures are shown as they are. A symbol is 32 × 32 and is shown at 28 pixels on a phone.
6. Give items a picture: `interface/items/moon-key.png` belongs to `item.moon-key`. A square, 128 pixels or more, with an empty ground. It works for the items of your game and for those of the engine.

## Check

- `pnpm check` in the game says what is wrong with the folder: names nobody asks for, missing files, colors that are none.
- `pnpm dev`, press Play, open the book (H), hold R for the wheel, start a fight. Changed files show at once. Then **Settings, Size** at 200 %.
- `pnpm play` shows it as players will have it.
- Text on `night` needs a contrast of 4.5 to 1 at least, `soft` included.

## Pitfalls

- A look with the name of one of ours, such as `driftwood`, takes its place. Mods do the same with those of the game.
- A corner that reaches over the cut repeats along the whole edge. Draw nothing across it, and let whatever repeats fit evenly between the cuts.
- An SVG needs `width` and `height`, or the browser does not know where to cut it. Fonts inside of it do not work.
- A picture that cannot be shown is replaced by ours, and the console of the browser says which.
- Fonts and pictures are given on with your game. Write down where they are from, and that you may.
- A look changes how parts look, never where they are.
