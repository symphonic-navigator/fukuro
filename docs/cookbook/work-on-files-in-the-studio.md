# Look at and change the files of a game in the Studio

Use this when somebody wants to read, search or change what an agent has written: conversations, monsters, scenes, code. And when you add a new kind of file that the Studio shall know.

**What people can do there:**

- **Files** (Ctrl + E) shows everything the game is made of. The search finds files by name, and any words in them. Ctrl + K finds files as well.
- A file with a conversation opens as a play: who says what, what one can answer, on what it depends, where it leads. Click on a text to change it. **Text** shows the file itself.
- A file that names scripts has **Scripts** beside **Text**: every script of the file, with a slider or another control for each thing it wants to know: [give-a-script-parameters.md](give-a-script-parameters.md).
- A quest opens as a page with all its steps and ends: [write-a-quest-in-the-studio.md](write-a-quest-in-the-studio.md).
- While you play, **Text** in the corner of a conversation opens the file at the very place. Save, and the game goes on with the new words.
- Ctrl + click or F12 on a name, such as `creature.wolf`: where it is defined. Shift + F12: where it is used.
- `engine/` holds the definitions of the engine, to look up and to copy into `content/`. Only in the repository of the engine itself can they be changed here.
- Mistakes show while you write. Red ones stop the save, because the game could not be loaded with them. Yellow ones do not.
- What is not saved stays, also when the page loads anew. If an agent has changed the file meanwhile, the Studio asks whose version counts.
- What you write as text gets its permanent IDs from `pnpm story stamp`, and quests are proven by `pnpm check`.

## Files

| File | What you do there |
|---|---|
| `apps/studio/files-folder.ts` | `FOLDERS`, `SINGLE`, `TEXT`: which files belong to a game |
| `apps/studio/src/project.ts` | `aboutFolder`: what a folder is for, in a few words |
| `apps/studio/src/file-check.ts` | What is said about a file before it is saved |
| `apps/studio/src/screenplay.ts` | Conditions and effects in words, for the play |

## Steps

1. For a new folder of a game, add it to `FOLDERS`, and say in `aboutFolder` what it is for.
2. For a new kind of definition, add a check to `checkFile`. It takes the text and gives back sentences, with the line if it knows it. `stops: true` only if the Studio or the game could not start with it.
3. For a new condition or effect of the story engine, add its words to `wordsOf` or `deedOf`.

   <!-- from: apps/studio/src/screenplay.ts -->
   ```ts
  if ('here' in it) return `${name(it['here'])} is here`
   ```

## Check

```sh
npx vitest run apps/studio/test/files.test.ts apps/studio/test/screenplay.test.ts
```

The tests go through every example in the reference, so a condition without words fails.

## Pitfalls

- The Studio writes only text files in the folders of the game: no links, no hidden files, nothing above the folder. Keep it that way: whoever can write there can run code.
- A built Studio, such as one that is put online, shows the files to read. Ideas and docs are not in it.
- In the program (`pnpm studio`) scenes and music show at once. Stories, content and code show there after the next `pnpm studio`; with `pnpm dev` everything shows at once.
