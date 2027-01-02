# Fukuro

A browser CRPG engine. Design: `docs/specs`. How to write content (weapons, spells, classes, monsters, mythic paths): **read `docs/authoring/README.md` first**, `docs/authoring/reference.md` lists every hook. **Step-by-step recipes for agents: `docs/cookbook/README.md`.**

- A new game: the skill `new-game`. Pack and play a finished one: `docs/cookbook/put-a-game-online.md`; the code is in `apps/player`.
- Quests and dialogues: `packages/story`, recipes in the cookbook, every field in `docs/authoring/story.md`. After writing any: `pnpm story stamp <folder>` and `pnpm story check <folder>`. `packages/story` imports nothing of ours and never names content.
- Movements of figures: `docs/cookbook/make-a-movement.md`. `pnpm movement <name> look.jpg` shows one. Look at it before you call it good.
- Controls: after changing a button, a wheel or a page, `pnpm hands` plays the game with two simulated hands. Dark red must not be merged: `docs/cookbook/test-the-controls-with-two-hands.md`.
- Find story content by meaning, in any language: `shiori search "…"`. Run `shiori sync` before you commit changed stories. How, and how to install it: `docs/cookbook/search-the-story.md`.
- **For every game, not for one.** Fukuro is an engine for games that feel like the old rulebook at a table. The engine can do it, the rulebook sets the default, the game decides. Before you build, ask in this order; how to go on from each answer is in `docs/cookbook/keep-it-for-every-game.md`:
  1. Does it name a person, a place, a thing or a turn of a story? It belongs into the game.
  2. Is it in the rulebook? It is default content that a game can leave out or say anew. Only the mechanism goes into `packages/rules`.
  3. Could another game in this style want it otherwise? It is a switch, and the default is what the rulebook says. Comforts and rules from elsewhere are off unless a game turns them on.
  4. Does it depend on the state of the world? It is a hook for a script.
  5. Can a second game use, change and drop it without touching the engine? `apps/studio/test/other-game.test.ts` shows it.
- **Agentic first.** Every place where the engine can be extended has a recipe in `docs/cookbook` that an agent can follow without reading the engine. A pull request that adds or changes such a place adds or updates its recipe. Without it the work is not finished.
- `pnpm check` is what the CI runs, and `shiori check`. While you work: `pnpm validate`, `npx vitest run packages/rules-data`, `pnpm typecheck`. After changing handlers, stats, rules, moments or the schemas of the story: `pnpm reference`.
- `packages/rules` imports nothing and never names content. Content never needs a line in `packages/rules` that mentions it; if a hook is missing, add a general one.
- State is plain JSON. No `Math.random()`, no clock, nothing kept outside the state: commands run again when a question is answered.
- TypeScript runs directly in Node: no enums, no parameter properties, imports with `.ts`.
- Engine, game and mods are layers: whoever lies above wins at the same name. `content/`, `scenes/` and `stories/` here are the demo game, not the engine: `docs/cookbook/change-what-the-engine-brings.md`, `make-a-mod.md`.
- Test first. Numbers in tests come from the rulebook, not from what the code says.
- This repository is public. Only open game content under the OGL, no trademarks of others in names, texts, commits or docs, nothing from commercial games.
- Everything in the repository is in English. Short sentences.
- pnpm, never npm. Keep the README current.
