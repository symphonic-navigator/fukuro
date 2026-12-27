# Regions: several scene files, one world

*2026-12-27. The third stage of one large connected world. Marked **(call)**: a decision made while building; change it if you disagree.*

## The idea

A scene can name other scene files as its `regions`. Reading it gives one plain scene with everything of the regions moved to its place (`joined` in `packages/crpg/src/regions.ts`). Walking, fights, minds, stories and saves work on that scene and never hear of regions. Each region stays a file that can be built, checked and played by itself.

## Simpler than planned

The plan had regions that sleep when the party is far away, and ground that is loaded piece by piece. **(call)** All regions are awake. Since the second stage a picture costs what is seen of a scene, and a beat with 150 people takes 2.5 ms of its 100. Two regions with 160 × 80 squares do not need more. Should a world outgrow that, regions can sleep later: the files stay the same.

## Decisions

- **Keys are never changed.** Two people with the same key are a fault with a sentence, not `village/guard`. Stories and saves know these names. **(call)**
- **One party**: that of the joined scene, or of the first region that has one. **(call)**
- **The joined scene is the place** that saves, journeys and effects name. A way that leads into a region is a fault.
- **The ground** of regions with landscapes or different floors is one landscape for the stage. Its `land` is the word `joined` and a description as JSON (`packages/render/src/joined.ts`). So a save in the middle of a fight, which carries its scene, needs nothing else.
- **Landscapes away from [0, 0]** need `anywhere: true`. Shaders see the world, everything else is counted from the corner of the landscape. The cave and the tavern of the engine stay at [0, 0].
- **In the editor** the whole is shown, and only what the joined file says itself can be changed there. To change a region, open it. It is then shown with everything that lies up to 24 squares beyond its edge, behind a golden line, without the people there. On the map from above, too. A setting turns that off.

- **A region nobody can walk into** is a hint and not a fault: it may be an island, or a yard behind a gate.

## Numbers

Two fields of 80 × 80 squares with 220 trees, rocks and crates and 30 people each. Quality Medium, 1280 × 720, in a browser without a graphics chip.

| | one of them | both joined |
|---|---|---|
| draws for one picture | 201 | 244 |
| triangles | 58,000 | 67,000 |
| scripts for one picture | 5.4 ms | 7.6 ms |
| ground, once when it opens | 0.26 s | 0.40 s |
| squares for a fight, once | 0.27 s | 0.49 s |

Not measured on a real graphics chip.
