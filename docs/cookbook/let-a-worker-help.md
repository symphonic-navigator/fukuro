# Let a worker help

Use this when something takes long enough to make the picture stutter, and doesn't have to touch the screen.

## Files

| File | What you do there |
|---|---|
| `apps/studio/src/game/minds.ts` | What the worker can do, by name, and the function that asks for it |
| `apps/studio/src/game/helper.ts` | The line between the threads. You only read this one |
| `apps/studio/test/helper.test.ts` | The proof that both places come to the same |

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
   return helper.ask('muse', { seen, around: around && { ...around, story: { ...around.story, log: log.slice(known) } }, known } satisfies Sent & { seen: Glance }, () => muse(seen, content))
   ```

4. After the `await` the world may have changed. Compare the state with the one you asked about, and throw an outdated answer away. `Session` and `Tale` both do.

5. Add a test that does the same with a worker and without, and compares everything.

## Check

- `npx vitest run apps/studio/test/helper.test.ts`
- `pnpm dev`, play a scene. The console says "Thinking happens on the main thread" only if the worker has let you down.

## Pitfalls

- Everything that goes over is copied. A class loses its methods, and a function cannot go at all. Send what it was made from, such as `ground.plan`.
- Send only what is needed. An enemy gets a glance: its own picture of the fight, about 30 kB, and never the true state.
- The worker can be missing, break, or be too slow. Then `here` runs, now and from then on. So `here` must not be a poorer version.
- Of what only grows, such as the log of the story, send what is new. The worker keeps the rest.
- The rules reach the worker with the first message, so they lie in the program only once. Scripts are code and cannot be sent: the worker imports them and the stories itself.
