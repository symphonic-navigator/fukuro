# Ask before a step, and call it off

Use this when the player shall think twice before the party leaves a place, sleeps, or parts with somebody. The game asks, and "no" leaves everything as it was.

Two things can ask, and both share one question:

- **By itself**, if a quest in the journal would fail. The engine tries the step on a copy of the game and looks what the quests say. Nobody keeps a list.
- **The story**, with a `preflight` that has `ask`, or a script that decides.

## Files

| File | What you do there |
|---|---|
| `stories/<name>/*.yaml` | `warning` at a lock-out, or a contribution with `preflight: { ask }` |
| `scripts/` of the game | Only if code shall decide |

## Steps

1. For a quest that must not go wrong unnoticed there is nothing to do but its lock-out: [close-a-quest.md](close-a-quest.md). If the step would close it, the player reads: “Find a Friend” will fail. Your own words go into `warning`, and `warning: false` keeps it a surprise. An outcome with `status: failed` knows it, too.

   ```yaml
   lock-outs:
     - id: went-alone
       when: { all: [{ happened: travelled, with: { to: deep-wood } }, { none: [{ in-party: character.friend }] }] }
       because: You failed to find a friend. Now you are on your own.
       warning: Nobody is with you. In there you will find nobody, either.
   ```

2. For anything else, a contribution asks. `yes` goes on, `no` calls it off. Without them the answers are "Go on" and "Turn back".

   <!-- from: stories/ford/ford.yaml -->
   ```yaml
   when: { in-party: character.pell }
   preflight: { on: swap, with: character.pell, ask: { text: "Pell looks at the trees, and then at you. \"Alone? At night?\"", yes: Stay at the fire, no: Come along } }
   ```

   | `on` | `with` |
   |---|---|
   | `travel` | The key of a passage, or the name of the scene it leads to. Also for a journey the story sends them on |
   | `rest` | The key of the camp, or `nowhere` |
   | `swap` | The character who goes home or comes along |

3. If a condition cannot say it, let a script decide: `preflight: { on: travel, with: deep-wood, hook: { hook: too-few } }`. It returns `null` when nothing speaks against it. [write-a-script.md](write-a-script.md) says where it goes.

   ```ts
   defineScript({
     name: 'too-few', at: 'preflight', doc: 'Asks whoever would go with fewer than two.', reads: ['party-size'],
     run: ({ game }) => (game.test({ fact: 'party-size', of: 'main', 'at-least': 2 }) ? null : { ask: { text: 'There are not many of you.', yes: 'Go on alone' } }),
   })
   ```

   `party-size` counts heroes who come along. Animals do not count.

4. A story that carries the party off, such as into a dream, asks nobody: `{ do: travel, with: { to: dream, anyway: true } }`.

5. A game that wants no warnings about quests at all has a setting. What a story asks itself is still asked.

   ```yaml
   warn-of-failing: false
   ```

## Check

```sh
pnpm story check stories/<name>      # "cannot-ask": this kind of step cannot wait for an answer
npx vitest run packages/story/test/warnings.test.ts apps/studio/test/travel.test.ts
```

## Pitfalls

- It sees what fails **at once**, not what can no longer be done later. If nobody can come back from over there, say so at the quest: a lock-out on `travelled`.
- Do not ask with a contribution what a quest warns of already. It is one question, but it says it twice.
- Only quests in the journal are named. The game gives no secret away.
- Walking across a seam between two scenes that lie side by side is no step: nobody can be asked there. Use a passage.
- For other interactions, such as a chest or a talk, use `redirect` with a dialogue that asks.
