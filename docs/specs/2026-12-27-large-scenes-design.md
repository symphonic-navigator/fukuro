# Large scenes cost what is seen of them

*2026-12-27. The second stage of one large connected world. Marked **(call)**: a decision made while building; change it if you disagree.*

## What changed

- **The shadow of the sun** covers a round piece of ground around the picture, not the whole scene. The round stays put for small moves, and grows and shrinks in steps, so that shadows do not swim. A small scene keeps one shadow for all of it. The same picture of the shadows now lies on less ground, so they are sharper.
- **Lamps**: the number of lights is fixed by the quality, as before. They now go to the lamps nearest to where the camera looks. One goes out, changes places and comes up again, in two thirds of a second. A scene with fewer lamps than lights is lit as before.
- **Walls that make way** are looked for only between the camera and whoever is in the picture.
- **People**: who has an aura is found once for everybody, no longer once for each. The squares of a scene are cut once for each state of its doors.

## Numbers

A field of 160 × 80 squares: 29 houses, 420 trees, 33 people, 29 lamps. Quality Medium, 1280 × 720. Counted in a browser without a graphics chip, so counts are worth more than times.

| | before | now |
|---|---|---|
| draws for one picture | 759 | 162 |
| triangles | 197,000 | 44,000 |
| scripts for one picture | about 12 ms | about 7 ms |

One beat of the world (there are ten in a second), with goblins of whom half walk rounds:

| people | before | now |
|---|---|---|
| 20 | 0.4 ms | 0.3 ms |
| 60 | 1.5 ms | 0.7 ms |
| 150 | 6.5 ms | 2.5 ms |
| 300 | 24 ms | 8 ms |

## Not done

People who are far away do not think less often than others. **(call)** It was planned, but a beat has 100 ms, and 150 people need 2.5. Everybody follows the same rules, wherever the camera is.
