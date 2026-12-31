# Give everybody one try at a lock or a trap

Use this when nobody shall roll again and again until a lock gives way. By the rulebook they may: a lock can be tried as often as one likes, a trap until it goes off.

## Files

| File | What you do there |
|---|---|
| `game.yaml`, under `settings` | `tries`, for the whole game |
| `scenes/<scene>.yaml` | `dc` of a lock, and another way in |

## Steps

1. Say how often.

   ```yaml
   # game.yaml
   settings:
     tries: once-a-level   # the default is rulebook
   ```

   | `tries` | What it means |
   |---|---|
   | `rulebook` | A lock again and again, a trap until it goes off |
   | `once-a-level` | One try for everybody at each lock and each trap, and another one after their next level |
   | `once` | One try for everybody, for good |

2. That is all. In the game:
   - A click on a lock sends whoever is best at it and may still try. The button says who that is and how likely it is: **Pick the lock (Pell, 35%)**.
   - Whoever has failed is named there, and the next best one is offered. The same goes for the question before a trap.
   - Once everybody has tried, only the other ways are left: the key, or smashing it.
   - Whoever has no training cannot try, and so uses up nothing.

3. Leave another way in. With `dc: 25` a bonus of 8 opens a lock in 4 of 20 cases. Give it a `key-item`, let it be [smashed](let-chests-be-smashed.md), or put nothing behind it that the story needs. A door cannot be smashed.

4. For something of your own, such as a riddle or a machine, keep to the same rule in code. `thing` is any name that means only this one.

   ```ts
   const problem = tryProblem(w, who, 'riddle:old-gate')   // why they may not try, or null
   if (problem === null && !w.skillCheck(who, 'linguistics', 20).success) noteFailure(w, who, 'riddle:old-gate')
   ```

   For locks there are `bestPicker(world, deps, key)` and `triedLock(world, deps, key)`, for traps `bestDisarmer` and `triedTrap`.

## Check

```sh
npx vitest run packages/crpg/test/locks.test.ts packages/rules-data/test/traps.test.ts apps/studio/test/goods.test.ts apps/studio/test/traps.test.ts   # all green
pnpm dev   # press Play, fail at a lock, click on it again
```

## Pitfalls

- Answers in conversations have a rule of their own: `once: ever` on the option.
- Hidden things have theirs: `noticing`, see [hide-something.md](hide-something.md).
- It counts at once in old saves too. Failures from before are not known, so everybody has a try left.
- Goes the setting back to `rulebook`, everybody may try again.
