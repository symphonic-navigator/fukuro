# Arrange the screen

Use this when the party should stand at the side, the quest in another corner, or something should not be there at all: everything that is always on the screen while people walk and fight. One file does it, without code. With the mouse, in the Studio: [Interface](dress-a-game-in-the-studio.md). To show them another way, [replace a piece](replace-a-piece-of-the-screen.md). For pages of the book, [replace the page](replace-a-page.md). To put something new on the screen, [add a panel](add-a-panel.md).

## Files

| File | What you do there |
|---|---|
| `interface/layout.yaml` in the folder of the game | Says where the pieces stand |
| `packages/game/src/layout.ts` | All pieces, with their places. Read it only if a message is not enough |

## Steps

1. Say only what you want otherwise. Everything else stays where it is.

   ```yaml
   # interface/layout.yaml
   party: { at: left, size: 1.15 }
   acting: { hide: true }
   turns: { at: top-right, size: 0.85 }
   quest: { at: top-right }
   news: { hide: true }
   ```

2. The pieces:

   | Piece | What it is | Can be |
   |---|---|---|
   | `party` | The faces of the party. In a fight: everybody but the one selected | moved, lined up, hidden |
   | `bar` | The action bar. In a fight with name, health and actions of the one selected | moved along the bottom, hidden |
   | `acting` | The large picture of the one selected, in a fight | moved, hidden |
   | `orders` | What the whole party can do. The button that ends the turn belongs to it and always stays | moved, hidden |
   | `ready` | The small sign beside the orders that says whether the party is ready, if the game has [preparations](let-the-party-prepare.md) | hidden |
   | `turns` | The order of turns in a fight | moved, lined up, hidden |
   | `score` | The sheet on which a turn is written down before it is played. While it is open, the order of turns makes room | moved to the top or the bottom |
   | `quest` | The quest the player follows | moved, hidden |
   | `minimap` | The small map with its compass, on the road. Players choose for themselves whether it turns with the view, has north up, or is not there | moved, hidden |
   | `pointer` | The needle on the ground and the float where the quest goes on | hidden |
   | `banner` | The large words when a fight begins and ends | moved, hidden |
   | `edge` | The color around the edge of the picture during a fight | hidden |
   | `news` | What has just happened: received, learned, a new quest | moved, hidden |
   | `moment` | What happens at this moment, without a panel: large when somebody notices something, small above the action bar why something does not work. Only what is noticed can be moved | moved to the top or the bottom, hidden |
   | `aim` | The card about whom one aims at, with the chance | moved, hidden |
   | `hint` | The words beside the pointer | hidden |
   | `keys` | The line at the bottom that says what the keys do. The way to the menu stays, and on a touch screen all of it | hidden |
   | `messages` | Questions, and why something does not work | moved |

3. What you can say about each:

   | Field | What it says |
   |---|---|
   | `at` | `top-left`, `top`, `top-right`, `left`, `right`, `bottom-left`, `bottom`, `bottom-right` |
   | `by` | How far from there, in letters: `[to the right, down]`. A screen is about 85 letters wide and 47 high |
   | `flow` | `row` or `column`. Without it: a column at `left` and `right`, else a row |
   | `size` | From `0.5` to `2`. `1` is ours |
   | `hide` | `true` takes it away |

4. Look at it in the Studio: it follows the file at once. Look at both, walking and a fight.

## Check

```sh
pnpm check                                       # in the folder of the game: says which line is wrong
npx vitest run packages/game/test/layout.test.ts # in the engine, if you added a piece
```

## Pitfalls

- On a narrow or low window, such as a phone, everything stands where the engine puts it. What is hidden is hidden there too.
- Two pieces at the same place lie on top of each other. Move one on with `by`.
- `acting` stands at the bottom left in a fight. A tall column at `left` reaches it: move one of them with `by`, or hide `acting`. Name and health stand above the skills as well.
- A long order of turns in a column runs out of the screen with more than about nine creatures. Give it a smaller `size`, or leave it in a row.
- Whoever hides something takes it from players who need it. Hide `aim` and nobody sees the chance before a blow.
- A mod with a `layout.yaml` of its own changes single fields and leaves the others: `party: { at: right }` keeps the size of the game.
- A new piece of the engine needs a line in `PIECES` in `packages/game/src/layout.ts`, with the class it has in the styles, and one in the table above.
