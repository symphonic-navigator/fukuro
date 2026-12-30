# Add a line of your own to a page

Use this when a page of the interface should say one thing more, such as how close a hero is to somebody, how hungry they are, or what their god thinks of them. The page stays ours. For more than lines, [replace the page](replace-a-page.md).

## Files

| File | What you do there |
|---|---|
| `code/lines/<name>.ts` in the folder of the game | The script that finds out the value |
| `code/index.ts` | Lists it in `lines`: [add-game-code.md](add-game-code.md) |
| or `scripts/` of the game | The same with `defineScript` and `at: line`: `run` in the place of `value`. [write-a-script.md](write-a-script.md) |
| `interface/lines.yaml` | Says on which pages it stands, under which name, and for whom |

## Steps

1. Write the script. It gets `source` (whom the line is about), `target` (the other one, or null), `params` and `game`, the same view of the game that panels get.

   <!-- from: code/lines/friendship.ts -->
   ```ts
   export const FRIENDSHIP = defineLine({
     name: 'friendship',
     doc: 'How close two people are. For Rowan and Brana it looks at the state "state.rowan-and-brana".',
     params: { most: { kind: 'number', doc: 'The closest they can be', from: 1, default: 100 } },
     value({ source, target, params, game }) {
       if (!target) return null
   ```

   What it gives back is what shows:

   | Value | What shows |
   |---|---|
   | `12` or `"Close friends"` | The number or the words |
   | `{ bar: 0.4, text: '40 of 100' }` | A bar, 0 to 1, and words if you like |
   | `null` | No line at all |

2. List it in `code/index.ts`: `lines: [FRIENDSHIP]`.
3. Put it on a page, in `interface/lines.yaml`:

   ```yaml
   - at: hero.facts
     name: Friendship with Brana
     text: Grows when the two agree in a conversation
     script: friendship
     with: { target: brana }
   ```

   | Field | What it says |
   |---|---|
   | `at` | The place. `hero.facts`: the page of a hero, below the numbers. `gear.facts`: the page Gear, below the figure. `camp.person`: the page Camp, below each face. `companions.person`: the page Companions, below the name of whoever is looked at. Pages of the game have places of their own: [add-a-page-to-a-game.md](add-a-page-to-a-game.md) |
   | `name` | What stands before the value |
   | `text` | An explanation, for a mouse that rests on it. May be left out |
   | `script` | The name of the script |
   | `with` | `target`: the other person. `source`: somebody else than the one the page is about. Everything else are the `params` of the script |

   People are named by their key in the scene, by their name in the story (`brana` or `character.brana`), or by the name they carry. They are found wherever they are, also at home.

## Check

- `pnpm check` in the game names places, scripts and values that do not exist.
- `pnpm dev`, press Play, open the page. Changed files show at once.

## Pitfalls

- Nobody has a line with themselves: on the page of Brana the line above is not there. It is not there either while Brana is not in the game yet.
- The script only looks. It runs again whenever something may have changed, so it must be quick, and it cannot change the game.
- A script that breaks costs its own line, and the message says which.
- Each place holds two or three lines. On small screens the page scrolls for more.
