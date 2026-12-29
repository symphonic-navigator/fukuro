# Test the controls with two hands

Use this after changing a button, a wheel or a page, and before you say that something works with a controller. Two simulated hands play the real game. What fingers cannot do, they cannot do either.

| Finger | Has |
|---|---|
| Left thumb | the left stick **or** the cross |
| Right thumb | the right stick **or** the four buttons |
| Left index finger | L1 **or** L2 |
| Right index finger | R1 **or** R2 |

A thumb that leaves a stick lets go of it, and every way takes time. Create (View) is a long way for the left thumb, Options (Menu) for the right one, unless they lie on paddles.

What it says about each thing a player does:

| Level | Meaning | What to do |
|---|---|---|
| dark red | One deed needs two things at the same moment that belong to one finger | Fails. Must not be merged |
| red | One deed needs a finger to change over quickly: L1 and L2, stick and cross | Find another way |
| orange | Something frequent and important lies on Options or Create | Give it a second place, such as the wheel of the menu |
| yellow | Two deeds that follow each other need a thumb to change over: stick and cross, stick and buttons | Fine now and then. Not in what players do every minute |

From one button to another, or one way of the cross to another, is no change. A task that cannot be played to its end fails too.

## Files

| File | What it is |
|---|---|
| `scripts/hands/tasks.ts` | What players want, deed by deed. **Your line goes here** |
| `scripts/hands/player.ts` | `do`, `until`, `says`, `ask`: what a task can use |
| `packages/ui/src/hands.ts` | The hands: which finger has what, how long the ways are |
| `packages/ui/src/strain.ts` | The four levels |

## Steps

1. Build the Studio and play every task, or only those with a word in their name:

   ```sh
   pnpm --filter @fukuro/studio build
   pnpm hands
   pnpm hands map --steps
   ```

   `--shape=xbox` puts the left stick above the cross, `--calm=2` takes twice as long for every way, `--paddles=back,start` spares the long ways, `--list` names the tasks.
2. Add a task to `TASKS`. Say what the player wants, not which buttons there are:

   <!-- from: scripts/hands/tasks.ts -->
   ```ts
   await player.do('Open the map', (hands) => hands.tap('back'), { often: true })
   ```

   One `do` is one thing the player wants. That decides between red and yellow: a change inside of it is red, a change between two of them is yellow.
3. Say `often: true` if players do it all the time. Only then Options and Create are orange. `calm: true`: nobody is in a hurry to get there. `atOnce: true`: the next deed follows without a look at the screen.
4. The hands can `tap` (a second number makes it long), `hold`, `release`, `push` a stick, `let` it go, and `wait`. Whatever is held or pushed stays so until you say otherwise, also over the next deeds. Leave it like that: thumbs overlap, and that is where faults hide.
5. Before a press, ask whether the player can see what it does: `await player.says('y', /Take all/)`. Afterwards wait for what the game did: `await player.until('the map is open', 'studio.tale.map')`.
6. If there are two ways to the same thing, write both, and name the better one as `easier` in the other. Its strain is then told as a choice.
7. A game of its own keeps its tasks in a file that exports `TASKS`: `pnpm hands --tasks=../my-game/hands.ts --dist=../my-game/dist`, after `pnpm build` there.

## Check

- `npx vitest run packages/ui/test/hands.test.ts packages/ui/test/strain.test.ts` passes: the hands and the levels.
- `pnpm hands <your task>` ends without `DARK RED` and `BROKE`. The CI runs all of them.
- Break it once: hold L2 and tap L1 in one `do`. It has to say `DARK RED`.

## Pitfalls

- The lengths and times of the hands are estimates. Use them to compare two ways, not as a promise about real players. How a controller feels, only a person can say.
- The clock stands still while nobody moves, so slow machines play like fast ones. Nothing is drawn. For how it looks, see `pnpm dev`.
- It says nothing about a button no task presses. A new button without a task has not been tested.
- `often` and `easier` are judgements of whoever writes the task. Say in the pull request why.
- Whatever is read with the right stick is closed with the same thumb. In a window with nothing to choose, let the left stick and the cross scroll too, as `reads` in `apps/studio/src/pad/steer.ts` does for looking closely at an enemy.
- A window that has just opened takes no A for 0.3 s, so that nobody answers by accident. A task that is faster than that has to `look` first.
- A stick that is still pushed when something new begins must not count for the new thing. `#carry` in `apps/studio/src/pad/pilot.ts` does that for the road and the wheels.
