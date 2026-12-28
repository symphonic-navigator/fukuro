# The interface of a game is its own

2026-12-28. Approved. Steps 1 and 2 are built.

## Why

A new game looks and works as the engine does. Its makers can then change it as far as they like: another picture, one more line, a page of their own, nothing of ours at all. The engine helps at each of these levels, and none of them needs a line in the engine.

We build it early, because every page that is made after it is made on it.

## Five levels

| Level | What a game does | Where |
|---|---|---|
| Look | Frames, colors, fonts, symbols, pictures of items | `interface/<look>/`, `interface/symbols`, `interface/items` |
| Line | One more line on a page of ours, with a script that gives its value | `interface/lines.yaml`, `code/` |
| Part | Puts its own page in the place of ours, often a changed copy | `code/parts/<id>.tsx` |
| New page | A page we do not have, with a pennant and a place in the wheel | `code/parts/<id>.tsx` |
| Screen | Party bar, row of skills, turn order, quest line: replaced, moved or hidden | `code/parts/`, `interface/layout.yaml` |

## Looks

A folder is a look. `look.yaml` has a name, and may have `based-on`, `colors`, `fonts` and `slice`. Pictures of frames have the names of our parts; the most exact name wins, and what is missing comes from the look below. Mistakes are said in sentences by `pnpm check` and in the Studio. The recipe is [bring-your-own-look.md](../cookbook/bring-your-own-look.md).

- Fonts are read as bytes, because a finished game may not load fonts from an address.
- Pictures lie beside a finished game as files. They are fetched when their look shows, or a while after the start.
- A value of a color or font may not end its declaration, since it is written into styles.
- A picture that is broken is replaced by ours, never by nothing.

## Lines

```yaml
# interface/lines.yaml
- at: hero.facts
  name: Bond with Brana
  script: bond
  with: { target: brana }
```

- `at` is a named place on one of our pages. Each page says which it has.
- `script` is a function of the game's code. It gets `source`, which is whoever the page is about unless `with` names another, and `target`, which is only for what lies between two.
- It returns a number, a text or a bar. If it returns nothing, there is no line.
- It only reads. To open a page must never change a game.

## Parts

- Every page has an id. A part of the game with that id takes the place of ours. Pennant, key, place in the wheel and buttons stay.
- A part gets what it shows ready-made, from one function that our own page uses too, and orders it can give. It never reaches into the Studio. So a part survives changes of the engine.
- `pnpm new part <id>` copies ours into the game. The copy remembers what it was made from, and `pnpm check` says when ours has changed since. The licence of the copy is that of the engine, MPL 2.0.
- A part that breaks is replaced by ours, with a message, and the game goes on.

- The names of pages are those of the book: `map`, `journal`, `hero`, `gear`, `skills`, `spells`, `bestiary` and `camp`. The windows `goods` and `talk` are parts too. All of them can be copied and replaced. Levels and the portrait studio, behind the page of the hero, belong to the program.
- The name `window` is reserved for the windows that scripts open.

## Steps

1. Looks, fonts, symbols and pictures of items, with an example.
2. Lines and parts, the wheel, `pnpm new part`. The page of the companions is the first that is built on it.
3. The pages of the book move over one by one, then merchant, chests and conversation.
4. What is always on the screen: party bar, skills, turn order, quest line, hints.
5. A page in the Studio to choose looks and parts, and see them at once.

Each step brings its recipes. Step 2 is done when an agent that knows only the repository can answer "the companions shall appear as a constellation" without changing the engine.
