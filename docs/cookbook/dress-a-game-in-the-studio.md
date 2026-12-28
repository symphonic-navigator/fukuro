# Choose the look and the pieces in the Studio

Use this when somebody wants to see what a game could look like before anything is written: another look, the party at the side, a page of its own. The window **Interface** of the Studio does it beside the running game. It writes the same files that you would write by hand, so both ways mix.

## Files

| File | What the window does there |
|---|---|
| `game.yaml` | **Look** writes `interface`. More: [change-the-look-of-the-interface.md](change-the-look-of-the-interface.md) |
| `interface/layout.yaml` | **Always on the screen** writes places, sizes and what is hidden. More: [arrange-the-screen.md](arrange-the-screen.md) |
| `code/parts/<id>.tsx` | **Pages and windows, Copy** puts a copy of our page there. More: [replace-a-page.md](replace-a-page.md) |
| `code/index.ts` | **Ours** and **Own** take a page out of `parts` and put it back |
| `apps/studio/src/dressing.ts` | In the engine: what the window can do |

## Steps

1. `pnpm dev`, press **Play**, then **Interface** at the top. In the editor the window opens as well, but the interface shows only while the game is played.
2. Press a look. The game wears it at once. A look of your own stands in the list as soon as its folder is there: `pnpm new look <name>`, then [bring-your-own-look.md](bring-your-own-look.md).
3. Open a piece and give it a place, a size, or take it off the screen. A dashed line shows which one it is. Look at both, walking and a fight.
4. **Save** writes look and pieces. **Take back** forgets what was only tried on. Until then nothing in the game has changed; a new start of the page keeps it.
5. **Pages and windows, Copy** makes a page the game's own. It looks as before until somebody changes the file. **File** opens it. **Ours** and **Own** go back and forth, and your file stays. These write at once, because pages are code.

## Check

```sh
pnpm check                                          # in the folder of the game
npx vitest run apps/studio/test/dressing.test.ts    # in the engine, if you changed the window
```

## Pitfalls

- While the window is open, the pieces at the right move in, so that nothing lies under it. Close it to see the real place.
- In a small window everything stands where the engine puts it. The window says so.
- A story can change the look with `set-interface`. What is tried on goes over it. After **Save**, a running game keeps the look of its story: press **Restart** to see the beginning.
- The window changes `parts: [camp, map]`, a list of plain names. If it is written another way, such as `parts: [{ ...camp, page }]`, it leaves the file alone and says what to write.
- In a Studio that was built and put online one can try on, but not save.
- A new piece or page of the engine is in the window by itself: pieces come from `PIECES`, pages from `apps/studio/src/parts`. Only the name of a piece is written in `NAMES` in `apps/studio/src/ui/Dressing.tsx`.
