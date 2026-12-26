# Start a game in a folder of its own

Use this when a game shall live outside of this repository, with its own scenes, stories and rules content, while the engine lies beside it.

## Files

| File | What you do there |
|---|---|
| `game.yaml` | The name of the game and its first scene. It makes a folder a game |
| `package.json` | Links to the packages of the engine, and short names for its tools |
| `scenes/*.yaml` | The scenes: [play-a-story-in-the-studio.md](play-a-story-in-the-studio.md) |
| `stories/<name>/` | The stories: [start-a-story.md](start-a-story.md) |
| `music/` | Recordings, lists of tracks and scripts that choose: [add-music-to-a-scene.md](add-music-to-a-scene.md). Not needed at the beginning |
| `code/` | Shaders, shows, looks, panels and screens of its own: [add-game-code.md](add-game-code.md). Not needed at the beginning |
| `content/**/*.yaml` | Weapons, monsters, feats and so on that only this game has, on top of those of the engine. Not needed at the beginning |

## Steps

1. Put the folder beside the engine, so that `../fukuro` leads to it from there, and install the engine once: `pnpm install` in `fukuro`.

2. Write `game.yaml`. The `id` keeps the saves of several games apart, so never change it once somebody plays.

   ```yaml
   # game.yaml
   id: my-game
   name: My Game
   start: first-scene
   ```

   Optional: `experience:` sets how fast heroes go up, and what gives experience: [set-the-pace-of-levels.md](set-the-pace-of-levels.md).

3. Write `package.json`, then run `pnpm install`. The links are for the code of stories (`host.ts`, `hooks.ts`, `words.ts`, `sequences.ts`) and for `code/`.

   ```json
   {
     "name": "my-game",
     "private": true,
     "type": "module",
     "scripts": {
       "dev": "node ../fukuro/scripts/game.ts . dev",
       "studio": "node ../fukuro/scripts/game.ts . studio",
       "build": "node ../fukuro/scripts/game.ts . build",
       "check": "node ../fukuro/scripts/game.ts . check",
       "story": "node ../fukuro/scripts/game.ts . story",
       "new": "node ../fukuro/scripts/game.ts . new"
     },
     "dependencies": {
       "@fukuro/crpg": "link:../fukuro/packages/crpg",
       "@fukuro/game": "link:../fukuro/packages/game",
       "@fukuro/rules": "link:../fukuro/packages/rules",
       "@fukuro/stories": "link:../fukuro/stories",
       "@fukuro/story": "link:../fukuro/packages/story"
     }
   }
   ```

4. Write `scenes/first-scene.yaml`. With `story: <name>` it tells the story in `stories/<name>`. The recipes for scenes and stories hold here too; only the folder is another one. The `host.ts` of a story gets the function from the package:

   ```ts
   import { sceneHost } from '@fukuro/stories'

   export const { host, casts, definitions } = sceneHost(import.meta.url, 'first-scene')
   ```

5. Own rules content: `pnpm new weapon "Boat Hook"` writes a file into `content`. [The authoring guide](../authoring/README.md) says what goes into it.

## Check

```sh
pnpm check   # content, scenes and stories, with sentences about what is wrong
pnpm dev     # the Studio with this game. Files that change on the disk show at once
pnpm studio  # the same in a window of its own. Stories and content are read when it starts
pnpm build   # a static page in dist
```

`pnpm check` says `Scenes: first-scene. All fine.`, and one line for each story that ends with `no errors, 0 warnings.`

## Pitfalls

- A game brings its own scenes and stories; those of the engine do not show. The rules content of the engine is always there.
- An ID in `content` must not be one that the engine has. The check says so.
- Handlers in code for rules content cannot live in a game yet. A new one goes into the engine, as something general: [reference](../authoring/reference.md).
- When a scene file changes on the disk, the page loads anew and forgets what was not saved in the Studio. Save there before somebody else writes scenes.
- Never put the name of something from a game into the engine.
