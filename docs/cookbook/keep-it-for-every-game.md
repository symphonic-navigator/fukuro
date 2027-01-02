# Keep it for every game

Use this before you add anything to the engine: a rule, a page, a number, a creature. Fukuro is for many games that feel like the old rulebook at a table. What only one of them wants must not get in the way of the others.

## Files

| File | What for |
|---|---|
| `apps/studio/test/other-game/` | A second game, quite unlike the first. It takes nothing of the engine's content and brings its own people, class, weapons, skill and monster |
| `apps/studio/test/other-game.test.ts` | Checks it, plays its story and fights its fight |
| `packages/rules-data/content/` | Default content. A game can leave it out, change it or say it anew: [change-what-the-engine-brings.md](change-what-the-engine-brings.md) |
| `content/`, `scenes/`, `stories/` | The demo game of the engine. No other game gets them |

## Steps

1. Find out where it belongs. Ask in this order, the first yes decides:

   | Question | Then it is | Example |
   |---|---|---|
   | Does it name a person, a place, a thing or a turn of a story? | Part of the game, in its own folder | An axis between two powers of its world |
   | Is it in the rulebook? | Default content. Only the mechanism below it goes into `packages/rules` | The longsword; "damage of a weapon" is the mechanism |
   | Could another game in this style want it otherwise? | A switch with a default | Whether a night heals everything |
   | Does it depend on the state of the world? | A hook that calls a [script](write-a-script.md) of the game | Whether something was a crime |
   | None of these | Part of the engine, and a game can still replace it | Drawing a map |

2. Choose the default. It is what the rulebook says. Comforts, and rules from elsewhere, are off until a game turns them on.
3. Ask people two questions, not one: what must the engine be able to do, and what does this game choose?
4. Let the second game use or change what you have added, and test it in `other-game.test.ts`.
5. Have you found something that a game cannot do, and that you will not build now? Add a test under `describe('not yet')`, with the message a game gets today. Whoever makes it possible turns the test round.

## Check

```sh
npx vitest run apps/studio/test/other-game.test.ts
```

## Pitfalls

- Anything that reads files of a game asks for its layers: `placesIn(game, 'scenes')`, not `game.scenes`. Otherwise mods are left out.
- A table in code with names of our content (`class.fighter`, `/sword/`) works for us and fails for everybody else. Put the property on the definition. For looks and signs: [say-what-things-look-like.md](say-what-things-look-like.md).
- Never name something from the second game in the engine either.
- The second game stays small. It is there to show what is possible, not to be good.
