# Let somebody sit

Use this when people shall sit in a tavern, on a throne or around a table. A thing to sit on has seats, each with a place and a direction. Whoever sits names only the thing and the seat. The pose follows by itself.

## Files

| File | What you do there |
|---|---|
| `scenes/<name>.yaml` | `key` on the prop, `sits` on the creature |
| `assets/base/src/props.ts` | `seats` of a new thing to sit on |
| `code/assets/<place>` of a game | `seats` of a landscape, for benches that are part of it |

## Steps

1. **In the Studio:** drag somebody onto a chair, a stool or a bench. They snap to the free seat closest to the pointer, and get up when you drag them away. Move or turn the chair, and they come along. The panel on the right has **Stand up**.

2. **In the file** it looks like this:

   ```yaml
   props:
     - { key: bench, asset: prop.bench, at: [6.5, 4.5] }
   creatures:
     - { key: miller, monster: creature.dire-rat, at: [5, 4], sits: { on: bench, seat: 1 } }
     - { key: smith, monster: creature.dire-rat, at: [7, 4], sits: { on: bench, seat: 3 } }
   ```

   `at` is the square of the seat. Seats count from 1. They sit until somebody needs them: whoever joins the party, walks or fights is on their feet. Whoever only watches a fight stays seated. The world keeps nothing about it, so old saves need no step.

3. **A new thing to sit on** gets `seats` beside its `footprint`:

   ```ts
   seats: [{ at: [-0.6, 0], height: 2.2, facing: 0 }, { at: [0.6, 0], height: 2.2, facing: 0 }],
   ```

   `at` counts squares from the middle of the thing. `height` is where the seat is, in feet. `facing` is where one looks: 0 toward +z, 90 toward +x.

4. **A landscape** names its seats, and counts from its own corner. The same people can then sit on `long-bench`:

   ```ts
   seats: { 'long-bench': [{ at: [19.6, 14.3], height: 1.85, facing: 83 }] },
   ```

5. **A figure with a model of its own** can sit if its `ModelInfo` names `legs` and `arms` in `bones`. No clip is needed: hips go down to the seat, thighs forward, soles on the ground. What it holds is out of sight meanwhile. Beasts stay on their feet.

6. **On the ground**, without a seat, like a dog by the fire: `rests: true` on the creature instead of `sits`. The same rules get them up. Figures with a pose `sit` really sit down, others are only drawn lower:

   ```yaml
   - { key: old-dog, monster: creature.companion-dog, at: [6, 3], rests: true, side: bystanders }
   ```

7. **For one moment of the story**, sitting down before everybody's eyes, beside a friend, hand in hand: a movement that stays, with the effects `stay-in` and `get-up`. See "Stay in a movement" in [show-a-sequence.md](show-a-sequence.md).

## Check

```sh
npx vitest run packages/crpg/test/seats.test.ts apps/studio/test/editor.test.ts
pnpm check            # names seats that do not exist, or that two people want
```

Look at them from the side: the back of a chair belongs behind them, and a table is a little higher than their elbows.

## Pitfalls

- The ground beside a seat has to be free, or whoever gets up is put down farther away.
- A prop without `key` can not be named. The Studio gives it one when the first one sits down.
- Two scenes that are joined may both have a `bench`. The closer one counts.
