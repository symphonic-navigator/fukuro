# Add an effect, fact, event or action of your game

Use this when a story needs a word that only your game understands: burn down a house, ask for the level, hear that a chest was opened, start a trade.

## Files

| File | What you do there |
|---|---|
| `settings.yaml` | With the reference host: the new word under `vocabulary` |
| your host | With a host of your own: the word in its `vocabulary`, and what it does |
| nothing in `packages/story/src` | |

## Steps

1. Choose the kind.

   | Kind | In content | The game has to |
   |---|---|---|
   | effect | `{ do: burn-down, with: { place: place.mill } }` | do it in `apply(world, effect, who)` and return the new world |
   | fact | `{ fact: level, of: main, at-least: 3 }` | answer in `fact(world, name, character)` |
   | event | `{ happened: chest-opened, with: { chest: old } }` | pass it to `story.report(game, { world, events: [{ type: 'chest-opened', chest: 'old' }] })` |
   | action | `{ start: trade, with: { character: character.miller } }` | carry it out when `story.next(game)` returns it, then report `{ type: 'action', action: 'trade', outcome: 'done' }` |
   | skill | `check: { skill: bluff, … }` | answer in `outlook` and `check` |
   | interaction | `preflight: { on: pet, … }` | ask `story.preflight(game, { on: 'pet', with })` before it happens |

2. Declare it. This is all it takes with the reference host. It remembers effects that it does not know in `world.done`, and playthroughs report events.

   <!-- from: packages/story/examples/greenhouse/settings.yaml -->
   ```yaml
   vocabulary:
     skills: [engineering]
     events:
       repaired: { params: { what: text }, doc: Somebody mended a part of the station. }
     effects:
       set-lights: { params: { level: number }, doc: Changes the light in the domes. }
   ```

   Kinds of params: `text`, `number`, `flag`, `character`, `item`, `place`, `dialogue`, `any`. A `?` after the name means that it can be left out.

3. In a host of your own the same words are in `vocabulary`, and the methods of `Host` do the work. The interface with its comments is `packages/story/src/host.ts`, a complete small one is `packages/story/src/testing.ts`. `settings.yaml` names the module: `host: ./host.ts`. It exports `host`, and `casts`, the worlds to play with.

## Check

```sh
pnpm story list words <folder>     # your word is there, with its params
pnpm story check <folder>
```

## Pitfalls

- `apply` must not change the world it gets. It returns a new one: conversations run on copies, and the old one is still in use.
- Only facts about characters go through `fact`. What the story itself changes is a state.
- An effect that the simulation cannot see (a fire on the screen) is fine. If a quest depends on it, set a state as well, or the validator cannot follow.
- Report everything that happened together in one `report`. It is one transaction.
