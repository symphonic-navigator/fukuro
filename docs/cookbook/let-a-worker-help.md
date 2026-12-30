# Let a worker help

Use this when something takes long enough to make the picture stutter, and doesn't have to touch the screen.

## Files

| File | What you do there |
|---|---|
| `apps/studio/src/game/minds.ts` | What the worker can do, by name, and the function that asks for it |
| `apps/studio/src/game/helper.ts` | The line between the threads. You only read this one |
| `apps/studio/test/helper.test.ts`, `score-worker.test.ts` | The proof that both places come to the same |

## Steps

1. Put the work into a package, as a pure function of plain data: `muse(glance, content)`, `findWay(ground, …)`. It draws from seeds that are in the data, never from a clock.

2. Add it to `tasks()`. The worker keeps the rules of the game and the last ground, so you send neither of them again:

   <!-- from: apps/studio/src/game/minds.ts -->
   ```ts
       way: ({ from, to, now, walker }: WayQuery) => findWay(ground, from, to, now, walker),
   ```

3. Ask for it, and say with the last argument how the same is done here:

   <!-- from: apps/studio/src/game/minds.ts -->
   ```ts
   muse: (seen) => helper.ask('muse', { seen, ...sentWith(helper, seen.state) } satisfies Sent & { seen: Glance }, () => muse(seen, content)),
   ```

4. After the `await` the world may have changed. Compare the state with the one you asked about, and throw an outdated answer away. `Session` and `Tale` both do.

5. If the player can go on while it works, take the orders in a line, one after the other, and throw away what belongs to a page that is closed by now. `#try` in `apps/studio/src/game/score.ts` does it: it asks what is to be done only when it is its turn, and asks again if the fight has changed meanwhile.

6. Add a test that does the same with a worker and without, and compares everything.

## Check

- `npx vitest run apps/studio/test/helper.test.ts`
- `pnpm dev`, play a scene. The console says "Thinking happens on the main thread" only if the worker has let you down.

## Pitfalls

- Everything that goes over is copied. A class loses its methods, and a function cannot go at all. Send what it was made from, such as `ground.plan`.
- Send only what is needed. An enemy gets a glance: its own picture of the fight, about 30 kB, and never the true state.
- A state that comes back is a copy. Give it the map of the fight you have, and what lies around it, as `composerOf` does: what has been worked out about a map hangs on that very map.
- After four seconds without an answer the worker counts as lost. Work that may take longer on a slow tablet says so with the last argument of `ask`.
- The worker can be missing, break, or be too slow. Then `here` runs, now and from then on. So `here` must not be a poorer version.
- Of what only grows, such as the log of the story, send what is new. The worker keeps the rest.
- The rules reach the worker with the first message, so they lie in the program only once. Scripts are code and cannot be sent: the worker imports them and the stories itself.
