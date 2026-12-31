# Add a setting of the quality

Use this when something that is drawn should cost less on weak machines, when players should be able to set it on their own, or when a level of quality should spend something else.

The page **Quality** works like the page of the levels of difficulty: Automatic, High, Medium, Low and Frugal on the left, their settings beside them. Whoever turns a line has a quality of their own, Custom, which begins with that level. It counts at once, and the pictures per second stand beside it.

## Files

| File | What you do there |
|---|---|
| `packages/render/src/spend.ts` | `Spend`: what there is. `LEVELS`: what each level spends. `SPEND_LINES`: the lines of the page |
| `packages/render/src/stage.ts` | Reads `this.#spend` when it draws |
| `packages/render/test/spend.test.ts` | Every setting has a line, and dearer levels never say something cheaper |
| `apps/studio/src/game/quality.ts` | The names and words of the levels, and what the page does |
| `apps/studio/src/gui/quality.ts` | What the page is given. `ALWAYS`: settings that count at every level, such as FSR |
| `apps/studio/src/parts/quality.tsx` | The page itself |

## Steps

1. Is it only about one place, such as how many sparks fly in a tavern? Then it belongs into `SPEND` of that place: [design-a-place.md](design-a-place.md). The line "Rock, water and grounds" already changes it.
2. Add a field to `Spend`, with a comment that says what it costs, and a value for each of the four `LEVELS`.
3. Add a line to `SPEND_LINES`. The options go from the cheapest to the dearest, and the values of all levels are among them:

   <!-- from: packages/render/src/spend.ts -->
   ```ts
     line('bloom', 'Effects', 'Bloom', 'What shines glows into the picture.', [[false, 'No'], [true, 'Yes']]),
   ```

   If it makes no difference together with some other setting, give a function as the last value: `(spend, fsr) => fsr`. The line is hidden then.
4. Read it in `stage.ts`, as `this.#spend.bloom`. When it changes, the picture and the scene are built anew by themselves. Only the two resolutions get by without.
5. Something that counts at every level, and is a setting of its own in `apps/studio/src/settings.ts`, becomes a line of `ALWAYS` instead.
6. The page can be replaced by a game: `pnpm new part quality`, and [replace-a-page.md](replace-a-page.md).

In code: `studio.set({ quality: 'own', ownQuality: { from: 'high', own: { bloom: false } } })` draws with it, `studio.drawnWith` says it in words, `studio.chooseQuality()` opens the page.

## Check

- `npx vitest run packages/render/test/spend.test.ts apps/studio/test/quality.test.ts` passes.
- `pnpm --filter @fukuro/studio build`, then `pnpm measure cave-lake --quality=high --with=bloom:false --costs` says what it saves. More: [find-out-what-is-slow.md](find-out-what-is-slow.md).
- `pnpm hands quality` plays the page with a controller.
- Look at it in the Studio at both ends of the line, with and without FSR, and watch the console of the browser: WebGL complains there, and the picture may look right all the same.

## Pitfalls

- **Steady edges** (`packages/render/src/steady.ts`) replaces the smooth edges by samples. It has to know where everything was one picture ago. three.js knows that of figures and of things that are moved as a whole. What a shader moves goes through `swayed`: [design-a-place.md](design-a-place.md).
- Every shadow of a lamp is one more texture in every material. Many graphics chips allow sixteen. That is why there are two at most.
- An option that is dropped is forgotten in what players have kept, and the level counts there again. Names can change freely, `id` and values are what is kept.
- "Half as many behind windows" does not count while this page is open. Otherwise the numbers would be wrong.
- The pictures per second end at what the screen shows. Whoever wants to compare sets a scene and a quality that stay below it.
