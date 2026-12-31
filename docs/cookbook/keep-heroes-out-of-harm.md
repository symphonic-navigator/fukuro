# Keep heroes out of harm

Use this when heroes should walk around something bad, when they do so and should not, or when your ground hurts in a way the engine does not see.

Whoever joins a party of heroes knows what they are doing. Outside of fights they go around ground that would hurt them. If there is no way around, they stop at its edge, and a label says what it would cost whom. The same goal once more, Enter, or the button A leads through. Enemies on patrol and people on errands wait instead.

In a fight a way leads around too, if the turn is long enough for it. Squares that can only be reached through harm, or that are bad themselves, have stripes. The words beside the pointer say what it costs, and only the second press goes there. So does a charge with fire on its line. A spell says before it is cast what it makes of the ground, and what that does to whom.

Enemies know the same. They go around a fire, unless somebody behind it is worth it. Whoever cannot burn walks through. Whoever throws fire likes to throw it at oil with you on it, and not at oil with their friends on it.

Nobody has to say what is bad. The engine lets the rules run on a copy: this creature walks in and stays for a round, once with each roll that makes a difference. Whoever cannot burn is not named, and a ground that heals the undead is bad for the living only.

## Files

| File | What you do there |
|---|---|
| `game.yaml` or `stories/<name>/settings.yaml` | `careful: false`: nobody keeps off anything by themselves |
| `content/grounds/<name>.yaml` | `avoid`, only if the engine cannot know |
| `scripts/<name>.ts` | `harmOf` and `perilsFor`, if your own code wants to know what is bad for whom |

## Steps

1. Put the ground down, as in [add-a-ground.md](add-a-ground.md). That is all, as long as it does damage or gives a condition that is a burden.
2. Is it bad in another way, such as a price that is paid in the story? Say `avoid: true`. Everybody goes around it.
3. Is it meant to be walked on, although it stings? Say `avoid: false`. Nobody asks.
4. Does your game want everybody to look out for themselves?

   ```yaml
   # game.yaml
   settings: { careful: false }
   ```

5. Does your own code show a deed before it is done, or does it choose one? Ask these in `packages/rules`. They change nothing:

   | Call | What it says |
   |---|---|
   | `perilsOn(w, who, path)` | What a way leads this one through |
   | `harmfulSquares(w, who)` | Every square that is bad for them |
   | `fateOf(state, content, zone, who)` | The good as well: `heals`, and `leans` for each axis |
   | `groundPreview(state, content, deed)` | What a deed makes of the ground, and what that does to everybody. `null`: nothing changes. `refused`: its script says no there, and why |
   | `groundWords(w, square, who)` | What lies there, for how long, and what its scripts say |

   In `options`, `moves` are the ways around harm. `harmful` marks those that have none. `shortcuts` are quicker ways through it.
6. Orders from your own code can lead through at once: `{ do: 'go', who, to, through: true }`. Without `through` you get an event `stopped` with the `perils`, and they walk up to the edge.

## Check

```sh
npx vitest run packages/rules-data/test/harm.test.ts packages/rules-data/test/through-harm.test.ts packages/crpg/test/underfoot.test.ts packages/mind/test/ground.test.ts apps/studio/test/hurdle.test.ts apps/studio/test/commander.test.ts
```

Then in the Studio: lay a strip of fire across a room and click behind it. Leave a gap, and they take the gap. Give the scene `begins: fight` and an enemy, and do it again.

## Pitfalls

- Ground that turns into something else in its last round counts as that already. So a blow that is announced has stripes: [announce-a-blow.md](announce-a-blow.md).
- What is bad for one of those who walk together is shut for all of them. Otherwise whoever cannot burn leads the others into the fire.
- Ground that is only slow is no harm.
- A script that hurts only from the third round on is no harm before that. The copy knows how long this one has been there.
- A second press counts only when the label has been there for 0.4 seconds. The second half of a double click has read nothing.
- `careful: false` is for the roads between fights. In a fight the stripes and the second press stay.
- A push asks nobody: whoever is pushed into a fire burns.
- `groundPreview` tries the deed on a copy of the game. Ask it for one deed under the pointer, not for each square in reach.
- Traps the party knows of count as harm as well, those it does not know of never do: the way gives nothing away. [add-a-trap.md](add-a-trap.md).
