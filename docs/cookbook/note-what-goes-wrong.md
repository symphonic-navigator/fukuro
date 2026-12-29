# Note what goes wrong

Use this when new code runs in every picture, does work that may hang, or draws with the graphics chip. Then error reports can name it, and it survives a lost chip.

## Files

| File | What to do there |
|---|---|
| The code that calls yours | Go through `recorder.run` or `recorder.during` |
| `apps/studio/src/studio.ts` | More lines for reports in `#about()`, one line per event with `recorder.crumb` |
| `packages/render/src/stage.ts`, `booth.ts` | How something that draws tells that its chip is lost |

## Steps

1. Work that comes again in every picture goes through `run`. An error in it is noted once and counted from then on, and whatever comes next still happens:

   <!-- from: apps/studio/src/ui/Table.tsx -->
   ```tsx
   studio.recorder.run('time', () => studio.tick(dt))
   ```

2. Work whose errors somebody else handles, or whose result you need, goes through `during`. It only says where the program is, so that the next start can name an endless loop.
3. The code of a game needs none of this. Its mistakes go through `Calls` in `packages/game`, and each gets a report with the name of the show, panel or screen.
4. Something that explains what comes later leaves a line: `recorder.crumb('Open: The Dry Cellar')`. A report carries the last 30, and the [play log](read-what-was-played.md) all of them. Is it long? `recorder.crumb(short, whole)`: the log takes the whole.
5. A program of your own makes a recorder and tells it where to keep its notes. `store` may throw, as in a sandboxed frame; then the notes stay in memory. `about` is asked for each report:

   ```ts
   const recorder = new Recorder({ store: pageStore, id: PAGE, now: () => performance.now(), date: () => new Date(), about: () => ({ version: '1.2' }) })
   await watchPage(recorder, PAGE)
   ```

   Whoever uses the Studio's class gives the same two things to it: `new Studio({ notes: myStore, about: () => ({ version: '1.2' }) })`.
6. Whatever has a renderer of its own calls `studio.lost(why)` when its chip is lost. The Studio then counts `studio.picture` up. Make your renderer anew when that number changes, and throw the old one away with `dispose()`.
7. Keep nothing in the picture that is nowhere else. The new one is built from the state of the game, and only the camera is handed over (`after` in `StageOptions`).

## Check

- `npx vitest run packages/blackbox apps/studio/test/lost-picture.test.ts` passes.
- `pnpm dev`, press Play, then Settings, Error reports, Try it out: **Lose the graphics**. After a few seconds everybody stands where they stood, and the camera looks where it looked.
- **Make an error**, then **Show report**: the text names your part and what happened before.

## Pitfalls

- Never put a key, a password or an address of a person into `about` or a crumb. People paste reports into chats.
- Don't wrap code that is called thousands of times per picture. Each part writes its name into the browser's store twice.
- three.js does not bring a lost picture back by itself. A renderer that nobody makes anew stays dark.
