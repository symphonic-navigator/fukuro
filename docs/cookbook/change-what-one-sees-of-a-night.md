# Change what one sees of a night

Use this when falling asleep shall take longer or shorter, have other colors, show something else than our pattern, or not be there at all.

When the party lies down, the picture goes dark. A pattern of tunnels and spirals goes across, as behind closed eyes on the way into sleep. Then the picture comes back with the morning. Space, a click, A or B skip it. Nothing of the night happens before it is dark.

## Files

| File | What you do there |
|---|---|
| `game.yaml`, under `settings`, or `stories/<name>/settings.yaml` | `dream`: how long, in which colors, or not at all |
| `code/parts/dream.tsx` in the folder of the game | A pattern of your own |

## Steps

1. Say only what you want otherwise. This is what counts without a word:

   ```yaml
   # game.yaml
   settings:
     dream: { seconds: 4, colors: ["#6a3fd4", "#1fa58c", "#e0884a"] }
   ```

   | Value | What one sees |
   |---|---|
   | `seconds` | So long the pattern goes by, 0 to 30. Closing and opening the eyes takes two seconds more. `0`: only the dark |
   | `colors` | Three of them, always. The pattern goes from one to the other |
   | `dream: none` | Nothing: the morning is there at once |

2. For another picture, copy ours: `pnpm new part dream`. It works like [every piece of the screen](replace-a-piece-of-the-screen.md). The part draws only what is in the dark. The program closes and opens the eyes around it and shows how to skip.

   <!-- from: apps/studio/src/parts/dream.tsx -->
   ```tsx
   show({ data: { dream }, every }) {
   ```

   `dream` has `phase` (`closing`, `dreaming`, `opening`), `seconds`, `colors` and `id`, another one for each night. For another pattern only `PATTERN` has to change: a shader that is given `size`, `time`, `share` (how much of the night is over, 0 to 1), `seed` and the three colors. Something simpler, such as a moon that goes by, needs no shader, only styles.

3. What happens before and after the sleep is the business of the story: [let-companions-speak-up-at-rest.md](let-companions-speak-up-at-rest.md).

## Check

- `npx vitest run apps/studio/test/dream.test.ts apps/studio/test/company.test.ts` passes.
- `pnpm dev`, open "The fire at the ford", press Play, N, Sleep. Watch it once to the end, and skip it once.
- `pnpm hands Rest` plays it with a controller.

## Pitfalls

- No flashes, and nothing that flickers. Whoever has asked the system for less motion gets a picture that stands still: ask for `prefers-reduced-motion` in a part of your own, as ours does.
- Players see it every night. Four seconds are short the first time and long the tenth time.
- Begin and end your pattern dark, or one sees it jump. Ours follows `share`.
- While it is dark, the world is not drawn. So the pattern has the graphics chip for itself, but nothing of the scene can shine through.
- A night that the story orders with `{ do: rest }` shows none of this.
