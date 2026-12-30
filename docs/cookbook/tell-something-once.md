# Tell the player something the first time it comes up

Use this when a game wants to explain something of its own, say one of our hints in another way, or leave one out. A hint is a small card at the side. It comes once, holds nothing up, and can be read again under "Controls" in the options. The player can switch all of them off.

With a controller B puts it away as soon as B has nothing else to do, and the left stick held down wants no more of them. The card shows both by itself. A new hint needs nothing for that.

## Files

| File | What you do there |
|---|---|
| `code/index.ts` in the folder of the game | Lists it in `hints`: [add-game-code.md](add-game-code.md) |
| `packages/game/src/hints.ts` | Ours, and the moments they can come at |
| `apps/studio/src/game/first-hints.ts` | What each moment looks like. Only for a new moment |

## Steps

1. Write the hint. `at` is one of `HINT_MOMENTS`. The same `id` as one of ours takes its place, and `text: null` leaves it out.

   ```ts
   hints: [
     { id: 'lamp', at: 'around', title: 'The lamp', text: 'Oil lies around in every cellar.' },
     { id: 'flanking', at: 'partner', title: '', text: null },
   ],
   ```

2. If the text names a key, write it once for each way to play: `text: { keys: 'Hold Alt …', pad: 'Hold the right stick …', touch: 'Tap the eye …' }`.
3. For a moment that is not there yet: add its name and what it means to `HINT_MOMENTS`, and find it in `momentsNow`. The compiler does not remind you of the second one.

## Check

```sh
npx vitest run packages/game/test/hints.test.ts
pnpm hands hint    # puts one away with a controller, on the road and in a fight
pnpm dev    # Settings of the browser forget what was read: options, Game, "Show the hints again"
```

## Pitfalls

- Two sentences are enough. Who has to read more, reads nothing.
- Say what the player can do, not what the program has.
- A hint never holds a secret of the story: whoever has switched them off does not get to know it.
