# Add a fight script

Use this when an enemy should follow an idea that no dial expresses: a duel, a trap in three steps, a dance. The script says what it wants; the rules decide what is possible.

## Files

| File | What you do there |
|---|---|
| `code/fights/<name>.ts` of your game | The script |
| `code/index.ts` | Its name in `fights` |
| or `scripts/` of your game | `defineScript` with `at: fight`: `run` in the place of `orders`, `ctx.params` in the place of `with`, and `ctx.game` for the story. [write-a-script.md](write-a-script.md) |
| `scenes/<scene>.yaml` | An entry in `orders` of a plan |
| `apps/studio/test/fort.test.ts` | An example of a test |

## Steps

1. Look whether `use` (an ability from a round on) or `prefer` (likes something more or less) is enough. They are always there.

2. Write a function that looks at the fight and answers with points, a command, or null.

   <!-- from: code/fights/duel.ts -->
   ```ts
   export const DUEL = defineFightScript({
     name: 'duel',
     doc: 'Looks for the opponent with the highest level, and prefers them to everybody else.',
     params: { points: { kind: 'number', doc: 'How much it wants this fight. 1 is as much as a good round.', from: 0, to: 10, step: 0.5, default: 2 } },
   ```

   | Answer | What happens |
   |---|---|
   | `{ points: { [id]: 2 } }` | It goes on thinking, and likes this creature, spell, action, object or place more. Between -10 and 10 |
   | `{ command: { type: 'use', … } }` | It does this, if the rules allow it |
   | `null` | It thinks by itself |

3. Bring it along in `code/index.ts`:

   <!-- from: code/index.ts -->
   ```ts
     fights: [DUEL],
   ```

4. Give it to somebody, in a plan of the scene. `with` fills in the [parameters](give-a-script-parameters.md), `when` says from when on. In the Studio: the plan of the fight, **Scripts**.

   <!-- from: scenes/broken-fort.yaml -->
   ```yaml
         - { who: champion, script: duel }
   ```

## Check

```sh
pnpm game . check                              # an unknown script, a wrong parameter
pnpm sim --scene broken-fort --seed 1 --why    # "script" among the reasons
npx vitest run apps/studio/test/fort.test.ts
```

## Pitfalls

- The same fight has to give the same answer: no `Math.random()`, no clock, nothing remembered between two calls.
- A command the rules refuse does no harm. The creature thinks for itself, and the log of the Studio says what was refused. It may give six commands in a round.
- A script sees the true fight. If an enemy should not know something, do not ask for it.
- Prefer points to commands: then it still steps out of the fire.
