---
name: new-game
description: Start a new game with the Fukuro engine, or turn a folder or repository into one, up to a first scene that can be played. Use when somebody says "make a new game", "new Fukuro project", "set up a game repository", or wants to know how to begin.
---

# Start a new game with Fukuro

At the end there is a folder or repository of its own, beside the engine, with a first scene that can be played and packed.

1. **Find out two things.** Ask for both at once, if they were not said:
   - The name of the game.
   - Where it shall live: an empty repository that they have already made, or a new folder beside `fukuro` or in `fukuro/games`. Do not make a repository without being asked. Recommend a private one while the story shall stay a secret.

   What the game is about you need not know yet.

2. **Make it.** From the folder of the engine. If the engine is not here: `git clone https://github.com/symphonic-navigator/fukuro.git`, beside the game.

   ```sh
   pnpm install
   node scripts/new-game.ts ../<folder> "<name>"
   cd ../<folder> && node setup.ts
   ```

   Files that are there already stay as they are, and it says which. Look into those whether something is missing, `.gitignore` above all: it needs `node_modules/`, `dist/` and `player/`.

3. **Check it.** Both have to pass before you go on:

   ```sh
   pnpm check     # ends with "no errors, 0 warnings"
   pnpm player    # packs it
   ```

4. **Look at it.** `pnpm play`, then "New game", and click the gatekeeper. If you have no browser, say that you have not seen it.

5. **Commit** everything, `pnpm-lock.yaml` too.

6. **Say in a few sentences** what is there, how to play it (`pnpm play`) and how to edit it (`pnpm dev`), and ask one question: how does the story begin? With the answer go on after `CLAUDE.md` in the new folder. It says how an idea becomes a scene, and which recipe to read.

What comes later, each with its recipe in `docs/cookbook`:

| When | Recipe |
|---|---|
| The first own scene and story | `play-a-story-in-the-studio.md`, `start-a-story.md` |
| Its own title | `add-a-screen.md` |
| Somebody shall play it | `put-a-game-online.md` |
| The second release | `bring-old-saves-up-to-date.md` |

The details of each file: `docs/cookbook/start-a-game.md`. If something is missing or wrong here, mend this skill in a pull request.
