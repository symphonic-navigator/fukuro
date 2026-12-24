# Fukuro

*Fukurō (梟): Japanese for "owl".*

A browser CRPG engine in TypeScript by Tidesson Communications: a headless, turn-based d20 rules engine, a three.js graphics engine, and Studio, an editor and sandbox in one app.

**Status:** round 1 is under construction ([design](docs/specs/2026-12-24-round-1-playable-fight-design.md)). Fights already run without graphics.

## Try it

You need Node 22.18 or newer and pnpm (`mise install` sets up both).

```sh
pnpm install
pnpm sim --heroes fighter:3,wizard:3 --monsters "orc*4,wolf" --seed 7             # one fight, told blow by blow
pnpm sim --heroes fighter:3,wizard:3 --monsters "orc*4,wolf" --seed 7 --runs 500  # who wins how often
pnpm sim --heroes two-handed-fighter:5,rogue:5,cleric:5,wizard:5 --monsters "troll,ghoul*3" --seed 3
```

Heroes come in levels 1 to 5: `fighter`, `two-handed-fighter`, `rogue`, `cleric`, `wizard`. Monsters: `dire-rat`, `dog`, `fire-beetle`, `ghoul`, `giant-spider`, `goblin`, `ogre`, `orc`, `shadow`, `skeleton`, `troll`, `wolf`, `zombie`.

## Packages

| Package | What it is | Imports |
|---|---|---|
| [`packages/rules`](packages/rules) | The rules engine. One pure function: state and command in, new state and events out. | nothing |
| [`packages/rules-data`](packages/rules-data) | The content: classes, spells, monsters, items as YAML, plus handlers. | `rules` |
| [`packages/crpg`](packages/crpg) | Party, scenes, simple enemy AI, combat log, simulator. | `rules` |

## Work on it

| Command | What it does |
|---|---|
| `pnpm check` | Everything the CI checks |
| `pnpm test` | All tests |
| `pnpm typecheck` | TypeScript |
| `pnpm validate` | Checks all content and says in sentences what is wrong |
| `pnpm new` | Writes a small definition to start from |
| `pnpm explain` | What a definition does, who uses it, where a number comes from |
| `pnpm reference` | Writes the list of all hooks after you changed some |
| `pnpm sim` | Simulates fights |

**Your own weapons, spells, classes, monsters and mythic paths:** [docs/authoring](docs/authoring/README.md).

Where the rules are ambiguous, [docs/rulings](docs/rulings/README.md) says what we chose.

What the engine can bend and how: [docs/stress-test.md](docs/stress-test.md).

## License

Engine and app code: [MPL 2.0](LICENSE). The rules content in `packages/rules-data/content`: [Open Game License 1.0a](packages/rules-data/OGL.txt).
