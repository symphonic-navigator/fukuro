# Look at a scene from above, and find out what is wrong with it

Use this to see a scene without a picture: walls, floors, light, places, what somebody sees, and what they would do. Then let the inspection and the simulator look for mistakes.

## Files

| File | What you do there |
|---|---|
| `scenes/<scene>.yaml` | What you look at. Nothing is written |

## Steps

1. Print the map. Every creature and thing has a letter, with its key below.

   ```sh
   pnpm map broken-fort
   pnpm map broken-fort --floor "The battlements"
   ```

2. Lay something over it:

   | Overlay | Shows |
   |---|---|
   | `ground` | Rough and steep ground |
   | `net` | Which parts hang together: another letter means that nobody can walk there |
   | `places` | Places, posts and patrols |
   | `light` | How bright it is. `--light night` for another time |
   | `sight --of guard` | What this creature overlooks. `--at 30`: after 30 seconds of the patrol |
   | `mind --of champion` | Where it would like to stand, and what it considers |

   `--settings --of champion` lists every dial of its mind and who has set it.

3. The same picture for people: `--picture map.svg`, or **Map** (M) in the Studio, where you can also draw floors, places and patrols. Shift + drag there draws a frame around several things, to move, copy or remove them together. A new kind of part of a scene needs a place in `apps/studio/src/several.ts`: in `FRAMED`, and in `ON_SQUARES` if it stands on whole squares.

4. Ask what is wrong. Faults stop `pnpm check`, hints are only worth a look.

   ```sh
   pnpm game . check
   pnpm game . check --json     # [{ severity, code, scene, where, text, line }]
   ```

5. Let it be fought:

   ```sh
   pnpm sim --scene broken-fort --seed 1 --why                       # once, with reasons
   pnpm sim --scene broken-fort --runs 50 --compare easy,normal,hard # who wins, who dies, how long it takes
   ```

   It says "Never ends" with the seed of such a fight, and "Too slow" if the enemies think longer than `--budget` milliseconds in a round.

In the Studio the button **Problems** shows the same findings for the open scene, a moment after every change, and a click leads there. **Check all scenes** looks through the others. The rules for both are in one file, `apps/studio/src/scene-check.ts`: a new check goes in there, or into `inspectScene` in `packages/crpg` if it needs only the scene.

## Check

- `pnpm game . check --json` prints `[]`, or only hints you agree with.
- The simulator prints no "Never ends".

## Pitfalls

- A wall thinner than half a square does not fill a square, so the text does not show it. The picture does.
- The simulator plays both sides. Its heroes know no tricks of your scene, so people do better.
- What a creature "would do" in the overlay is its first idea at the beginning of the fight.
