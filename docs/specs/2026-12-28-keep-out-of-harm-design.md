# Heroes keep out of harm

One rule for harmful ground and known traps. Written 2026-12-28. The ground between the fights is built; the preview in a fight and everything about traps are not. How to use it: [the recipe](../cookbook/keep-heroes-out-of-harm.md).

The idea: whoever joins a party of heroes is a competent person. Games that walk people into traps and fire are annoying.

## The rule

1. A way never leads through known harm if another way exists, however long that is.
2. If none exists, the party goes as far as it can and stops at the edge.
3. The interface says what lies there and what it is likely to do. The same button again goes through.
4. What the party does not know, it does not avoid. **A way must never bend around a trap nobody has found**: that would give it away. Nor may the interface hint at it.

## What counts as harm

A list `perils` is worked out when it is needed, never stored:

```ts
interface Peril { squares: string[]; layer: number; name: string; harms(who: string): Harm | null }
interface Harm { damage: number; chance: number; also: string[] }   // for the label: "about 2 fire damage", "may fall"
```

| Source | Known to the party | Harmful for somebody |
|---|---|---|
| Ground (`ground.*`) | Always: everybody sees it | What the preview says: the rules of the ground run without dice for this creature. Damage, falling, being stuck, or a feature that only makes things worse |
| Trap | Once found: the `found` of its secret. Not when it is disarmed or used up | What its action would do, by the same dry run |
| Something of a game | As the game says | A rules script can add to the list |

- **For each creature.** Whoever is immune to fire walks through fire, whoever flies passes over oil, whoever is too light does not set off the plate.
- Difficult ground alone is no harm. It costs time, and ways count that already.
- Ground can say `avoid: true` or `avoid: false`, and then the dry run is not asked. This is for ground that hurts nobody but has a price of another kind, such as moving an axis. Nobody has to fill it in for ordinary ground.
- Good ground is not sought out by itself. **(call)**

## Walking outside fights

What is there: `findWay` and `steer` in `packages/world/src/ways.ts` take `now.effects`, areas with `danger`, and a walker has `careful`. Nobody fills them in; `nowOf` in `packages/crpg/src/run.ts` gives only doors and people. Two things about it do not fit:

- `danger` is a price, not a wall. With a long enough way around, people walk through the fire.
- The price is part of `cost`, so the way itself takes longer, and the choice of rooms (`corridor`) does not see it.

So:

- `CellEffect` gets `shut: true`: `Footing.cost` is 0 there. `nowOf` fills it from `perils`, for the one who walks.
- `findWay` runs with the harm shut. If that finds nothing, it runs again with the harm open and as a price that belongs to the search only (like `dislike`), so that the way through crosses as little of it as possible. The result says `through: Peril[]`. Two searches happen only when the first fails.
- The order `go` gets `through?: true`. Without it the way is cut at the last place before the harm, and the answer names what stopped it. With it the way is walked.
- **The whole party counts.** The leader's way avoids what harms anybody who follows. **(call)** Otherwise the one who is immune leads the others into the fire. Whoever walks alone counts only for themselves.
- Followers, catching up, formations: `#behind` and `placeNear` do not choose places in harm. Nobody is put on the other side of harm unseen.
- **The stick.** `steer` treats harm like a wall one can slide along. Whoever keeps pushing against it sees the label, and the button in it goes through: with the stick nobody walks into it by accident. **(call)**
- Whoever goes through on order goes at once, and does not stop at the next square of the same thing.

**Something changes on the way:**

| What | Then |
|---|---|
| Somebody finds a trap | Everybody stops, the trap is shown, the camera stays. The next order leads around it |
| Ground appears or spreads onto the way | A new way, without stopping. If there is none, they stop at the edge |
| Somebody stands in harm, such as after a fight | They step out by themselves to the nearest free place, before the first six seconds are over **(call)** |

**Others.** Villagers, patrols and enemies use the same rule. What a side knows is its own: whoever has laid a trap goes around it from the beginning, and players may notice that.

## Walking in a fight

What is there: `reachable` in `packages/rules/src/space.ts` finds all squares, by cost and then by the fewest threatened squares. A move is sent as a path, so the rules need nothing new: only the choice of the path changes.

- `reachable` takes the harm for this creature and runs with it shut. Then once more with it open: what only this finds is reachable **through harm**, and its path crosses the fewest harmful squares.
- Squares reachable without harm look as today. Those through harm have an edge of their own colour and a sign, not colour alone. Pointing at one shows the path and what it costs; moving there takes a second press.
- Going around costs movement. If the way around is longer than the movement left, the square belongs to the second kind. So the player always sees that there is a choice.
- Charging in a straight line cannot go around. If there is harm on the line, it says so and wants the second press.
- Being pushed asks nobody.
- Enemies weigh instead of refusing: they may go through a little fire for a good reason. `dangerMap` in `packages/mind/src/judge.ts` counts the expected damage of the same `perils`, for what their side knows.

## In the interface

- The label at the edge: the name, what it does to whom, and the button. "Burning oil. About 2 fire damage to Brana and Rowan. Walk through". Heroes whom it does nothing are not named.
- Controller: A walks, A again on the same goal goes through. Mouse: click, and click again. Keys: Enter twice. Another goal takes it back.
- The second press does not count in the first 0.4 seconds, as with reactions, so that a double click does not walk into the fire.
- Always the same words and the same place, for traps and for ground.
- A setting for the game designer: `careful: false` in `game.yaml` for a game that wants it the old way. **(call)**

## Tests

- A corridor with a trap and a way around ten times as long: found, they take the long way. Not found, they take the short one, and nothing in the answer differs from a corridor without a trap.
- The same way before and after the trap is disarmed.
- No way around: they stand at the edge, nobody is hurt, the answer names the trap. With `through` they go, and it goes off.
- Burning oil in a doorway: the leader is immune to fire, two others are not. Together they stop, alone the leader goes.
- Followers in every formation, a wide and a narrow room, a puddle in the middle: in a hundred walks nobody touches it. The same with the stick.
- Oil catches fire three squares ahead of a walking party.
- In a fight: a square behind a pool is reached around it while the movement lasts, and is marked as "through" when it does not.
- With no harm in the place, ways and times are the same as before, to the last digit.
- How long it takes: a large place with fifty patches of ground. `now` is part of the question for the worker, so the way found there is still accepted.

## Who builds what

- `shut`, the two searches, `through`, `perils` with its first source, the label: with whichever of the packages 12 and 7 comes first. The queue has the ground before the traps, so **stage 4 of the ground** (`2026-12-28-ground-design.md`), and the part for fights with its stage 5.
- Package 7 adds the source "trap", and the stop when one is found.
- Recipe `keep-heroes-out-of-harm.md`: how a game adds something to avoid.

## Not in here

- Avoiding attacks of opportunity by a longer way. The same list could carry that; today the path only prefers fewer threatened squares among equally long ones.
- Looking for traps, disarming them, what they do: package 7.
