# __NAME__

A game made with the Fukuro engine, which lies in `__ENGINE__`. If it is not there, or packages are missing: `node setup.ts`.

## From an idea to a playable scene

1. Look for what is already there: `scenes`, `stories`, `content`, `code`.
2. Ask only what you cannot decide without changing the story of the authors, all of it at once. For the rest take the most likely reading and say so.
3. Read the recipe before you write files. They are in `__ENGINE__/docs/cookbook`, begin with its `README.md`. The recipes say `packages/…` as seen from the engine; here the folders are `scenes`, `stories`, `content`, `code`.
   - a scene with people: `play-a-story-in-the-studio.md`
   - a new story folder: `start-a-story.md`; `stories/beginning` with `scenes/first-scene.yaml` is the smallest one that works
   - `add-a-dialogue.md`, `add-a-quest.md`, `ask-for-a-skill-check.md`, `find-out-why.md`
   - its own title, intro or credits: `add-a-screen.md`
   - how the interface looks and what its pages show: `bring-your-own-look.md`, `replace-a-page.md`, `add-a-page-to-a-game.md`, `add-a-line-to-a-page.md`
   - every field, condition and effect: `__ENGINE__/docs/authoring/story.md`
4. Build the smallest playable piece first, then show it, then more.
5. `pnpm story stamp stories/<name>`, then `pnpm check`. Every quest has to be proven. Add a playthrough for each way the authors have told.
6. Look at it: `pnpm play`, or `pnpm dev` and press Play. Do not call something finished that you have not seen, or say that you have not.

## Release

1. Has something that a save knows got another name, or is it gone? Then write a step first: `__ENGINE__/docs/cookbook/bring-old-saves-up-to-date.md`.
2. Raise `version` in `game.yaml`.
3. `pnpm check`, `pnpm player`, and put the folder `player` online: `__ENGINE__/docs/cookbook/put-a-game-online.md`.

## Rules

- The voice of the game is that of its authors. What you made up yourself you say.
- Everything is its own: no names, places, texts or characters from other games or books.
- If the engine cannot do something, do not work around it here. It belongs into the engine as something general, with its recipe, and without the name of this game.
- Permanent IDs (`~abc123`) are never changed or used again. `pnpm story stamp` makes them.
- `id` in `game.yaml` never changes once somebody plays. It keeps the saves.
- Keep the README current. pnpm, never npm.
