# The library of things

Asked for by Chris, 2027-01-01: whatever has been made for one place can be put down in every other place, in the Studio, by hand.

## What was there

The list at the left of the Studio finds things by name and tag, takes their pictures and puts them down. Only things built by code were in it. Models from files stood in landscapes, put there by code.

## What is added

| Part | Where |
|---|---|
| A thing from a model file: `propFrom(engine, { id, file, wide, deep, high, tags })` | `assets/base/src/prop-from-file.ts`, for games in `@fukuro/game/things` |
| A thing may take its time to come (`loading`), say which file it is made of (`from`), and that the file is not there (`missing`) | `PropAsset` in `packages/render` |
| The stage shows it when it is there, and the loading screen waits for it | `packages/render/src/stage.ts` |
| A thing in a scene can have a color over it: `tint` | `props` of a scene |
| `pnpm prop <file.glb>` measures a file and writes the entry | `scripts/prop.ts` |
| Dragging out of the list, a thing in the hand that one sees, turns and sizes before it stands, without the grid, strewing with chance, several kinds at once | `apps/studio/src/hand.ts`, `editor.ts` |
| Several tags at once, groups for buildings and plants | `things.ts`, `Palette.tsx` |

## Choices

- **A biome is a tag.** No folders. `castle` and `village` are tags like `wood`. Two tags together narrow the list.
- **Entries are code of the game**, like every other asset. Width and depth stand in the entry and not only in the file, because the rules need them before the file is there, and where it is missing. `pnpm prop` writes them, so nobody measures by hand.
- **Without its file** a thing is a plain block of the same size. Rules, tests and saves are the same with and without the files.
- **Chance belongs to the Studio.** What is strewn is written into the scene as single things with a place, a turn and a size. The game never rolls for it, and each one can be moved.

## Not in it

- Houses from files are closed: one cannot go in. A house with rooms stays a landscape.
- Taking a model file into a game by dropping it on the Studio.
