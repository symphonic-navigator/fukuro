# Let somebody rush at an enemy

Use this when a deed of your own should look as fast as a charge, when a charge should look or sound another way, or when you want to know why it slows down in the middle.

This happens by itself:

- Whoever charges gathers themselves for a quarter of a second, and then they are there. Twelve squares take half a second. Streaks of wind and pictures of themselves stay behind for a moment.
- The die for the blow falls while they run. The blow follows the last step without a pause, and the arm is up already.
- Somebody strikes at them on the way? Then time nearly stands still just before, the die falls, and everybody sees the blow. Once it has landed or missed, time picks up again and they rush on. The second blow in the same run is shown faster.
- A question to the player, such as "strike at them?", is asked in slow motion too.
- A blow on the way does not end a charge, as in the rulebook. Only who falls, or can't go on, stops.
- A bull rush at somebody who is too far to walk up to becomes the end of a charge, with +2: `{ type: 'charge', actor, target, push: true }`.

## Files

| File | What you do there |
|---|---|
| `apps/studio/src/game/cues.ts` | What happens on the table, as cues. **Your line goes here** |
| `apps/studio/src/game/rush.ts` | When time slows down, and when the die for the blow falls |
| `packages/render/src/rush.ts` | How fast they are, how slow slow motion is, the streaks and pictures |
| `packages/render/src/stage.ts` | `#dash`, `#bullet`: how they move |
| `sounds/sounds.yaml` | `rush`: the wind of it |

## Steps

1. A deed of your own that is a run at somebody: let the one who runs get `feature.charging`, and move them with the kind `charge`. The blow at the end has the tag `charge`. Then all of the above is there without another line.
2. A rush that is no charge, such as a leap of a ghost: give its event a cue with `rush` in `cuesFor`. It has the streaks, but no slow motion.

   ```ts
   add({ type: 'move', who: event.who, to: event.to, rush: true, sounds: [{ at: 0, names: ['rush'] }] })
   ```

3. Slow motion for a moment of it: `{ type: 'rush', who, slow: true }` before, `{ type: 'rush', who, slow: false }` after. The next `move` with `rush` ends it too.
4. Somebody who throws themselves against another: `{ type: 'shove', who, target }`.
5. Another sound: a recording with the name `rush`, or another line in `sounds/sounds.yaml`. How: [make-steps-and-blows-heard.md](make-steps-and-blows-heard.md).
6. Faster, slower, other streaks: the numbers at the top of `packages/render/src/rush.ts`. `BULLET` is what slow motion makes of time.

## Check

```sh
npx vitest run packages/render/test/rush.test.ts apps/studio/test/rush.test.ts   # all green
pnpm dev   # begin a fight, charge past an enemy who has acted already, and let them strike
```

## Pitfalls

- Nobody strikes at a runner before their own first turn: they are flat-footed. To see slow motion, charge in the second round.
- On the lowest graphics there are streaks, but no pictures: each picture is drawn like one more figure.
- The run takes as long as the die. `arrives` says so in seconds on the clock, and the game sets it. Leave it out in a cue of your own.
- When several deeds are seen at the same time, as in the score, nobody slows time down for one of them.
