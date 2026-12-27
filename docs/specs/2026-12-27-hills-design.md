# Hills and cliffs

*2026-12-27. The fifth stage of one large connected world. Marked **(call)**: a decision made while building; change it if you disagree.*

## The idea

A scene has a list `hills`. One function, `hillsAt` in `packages/world`, says how high the open ground lies. Walking, the squares of a fight and the picture all ask it, so they cannot disagree. How to use it: `docs/cookbook/raise-hills-and-cliffs.md`.

## Decisions

- **Shapes instead of a painted height map. (call)** A few numbers can be read, changed and checked by people and agents. The highest of several counts, so they grow together.
- **Whatever has no height of its own stands on the hill** (`lifted` in `packages/crpg`). Files say it only where something is meant to be elsewhere. Walls follow the ground.
- **Fights stay on the square grid.** The map of a fight gets two more lists: `solid`, where the ground below is earth and stops the line of sight, and `steep`. Fights saved before have neither and stay as they were.
- **Rules**: +1 on melee attacks from higher ground, and double cost up a steep slope, as in the OGL rules for higher ground and hills. **(call)** Steep begins at 4 feet for each square, and higher means at least 1.5 feet. Not built: Acrobatics for running down, climbing a cliff with a check, sliding down.
- **Only plain floors. (call)** Landscapes keep their own ground. The rules still take them as flat.
- **Drawing**: only the part of the ground with a hill is made of many triangles, in pieces of 16 × 16 squares, so that those outside the picture are left out. Cliffs are drawn with the material of `floor.rock`.

## Numbers

`raven-bluff`, 36 × 26 squares, `pnpm measure` at Medium, without a graphics chip:

| | flat | with its three hills |
|---|---|---|
| draws for one picture | 35 | 50 |
| triangles | 13,000 | 21,000 |
| scripts for one picture | 2.0 ms | 2.2 ms |

Not measured on a real graphics chip.
