# __NAME__

A game made with the [Fukuro](https://github.com/symphonic-navigator/fukuro) engine.

## Start

You need Node 22.18 or newer, pnpm and git. The engine lies in `__ENGINE__`; `setup` fetches it if it is not there.

```sh
node setup.ts   # the engine and all packages. Once, and after updates
pnpm play       # the game, as players will have it
pnpm dev        # the Studio: scenes, stories and fights to edit and try out
```

## What lies where

| Folder | What is in it |
|---|---|
| `game.yaml` | Name, version, and the scene the game begins with |
| `scenes/` | Places: walls, furniture, light, and who stands where. The Studio saves here |
| `stories/<name>/` | People, dialogues, quests, as YAML |
| `content/` | Weapons, monsters and so on that only this game has (comes with the first one) |
| `code/` | Its own title, shows, panels and looks (comes with the first one) |
| `title.jpg` | The picture that shows while the game loads. Without it its name shows |
| `icon.png` | A square picture for the home screen, best 512 × 512. Without it one is drawn |

## Commands

| Command | What it does |
|---|---|
| `pnpm check` | Everything: content, scenes, stories. The CI runs it too |
| `pnpm player` | Packs the finished game into `player`. Put that folder online as it is |
| `pnpm story talk character.gatekeeper` | A conversation in the terminal |
| `pnpm new weapon "Boat Hook"` | Begins a definition of its own |
| `pnpm build` | The Studio with this game as a static page, in `dist` |

Agents read [CLAUDE.md](CLAUDE.md).
