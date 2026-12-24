# Fukuro

A browser CRPG engine. Design: `docs/specs`. How to write content (weapons, spells, classes, monsters, mythic paths): **read `docs/authoring/README.md` first**, `docs/authoring/reference.md` lists every hook.

- `pnpm check` is what the CI runs. While you work: `pnpm validate`, `npx vitest run packages/rules-data`, `pnpm typecheck`. After changing handlers, stats, rules or moments: `pnpm reference`.
- `packages/rules` imports nothing and never names content. Content never needs a line in `packages/rules` that mentions it; if a hook is missing, add a general one.
- State is plain JSON. No `Math.random()`, no clock, nothing kept outside the state: commands run again when a question is answered.
- TypeScript runs directly in Node: no enums, no parameter properties, imports with `.ts`.
- Test first. Numbers in tests come from the rulebook, not from what the code says.
- This repository is public. Only open game content under the OGL, no trademarks of others in names, texts, commits or docs, nothing from commercial games.
- Everything in the repository is in English. Short sentences.
- pnpm, never npm. Keep the README current.
