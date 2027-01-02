# Start a game in a folder of its own

Use this when a game shall live outside of this repository, with its own scenes, stories and rules content, while the engine lies beside it.

## Files

`node scripts/new-game.ts ../my-game "My Game"` in the engine writes all of this at once, with a first scene, a conversation, a check for the CI and a guide for agents. Files that are there already stay as they are, so it also works in a repository that was just made.

| File | What you do there |
|---|---|
| `game.yaml` | The name of the game, its version and its first scene. It makes a folder a game |
| `package.json` | Links to the packages of the engine, and short names for its tools |
| `pnpm-workspace.yaml` | `packages: []`. It keeps the packages of the game apart from those of the engine, in case it lies in `games/` |
| `scenes/*.yaml` | The scenes: [play-a-story-in-the-studio.md](play-a-story-in-the-studio.md) |
| `stories/<name>/` | The stories: [start-a-story.md](start-a-story.md) |
| `music/` | Recordings, lists of tracks and scripts that choose: [add-music-to-a-scene.md](add-music-to-a-scene.md). Not needed at the beginning |
| `sounds/` | Its own sounds, or others in place of those of the engine: [add-a-sound.md](add-a-sound.md). Not needed at the beginning |
| `movements/` | How its figures walk, fight and dance, on top of those of the engine: [make-a-movement.md](make-a-movement.md). Not needed at the beginning |
| `maps/` | Pictures that lie under the player's map: [show-a-map-to-the-player.md](show-a-map-to-the-player.md). Not needed: without them the map is drawn |
| `interface/` | Its own look: frames, colors, fonts, symbols, pictures of items: [bring-your-own-look.md](bring-your-own-look.md). In `lines.yaml` lines of its own on our pages: [add-a-line-to-a-page.md](add-a-line-to-a-page.md). In `layout.yaml` where the party, the skills and the quest stand: [arrange-the-screen.md](arrange-the-screen.md). Not needed: without it everything looks as in the engine |
| `scripts/` | Everything that decides something in code: a rule for a weapon, a hook in a dialogue: [write-a-script.md](write-a-script.md). Not needed at the beginning |
| `code/` | Shaders, shows, looks, panels, screens and pages of its own: [add-game-code.md](add-game-code.md). Not needed at the beginning |
| `saves.ts` | Steps for old saves: [bring-old-saves-up-to-date.md](bring-old-saves-up-to-date.md). Not before the second release |
| `title.jpg` | The picture while the game loads: [put-a-game-online.md](put-a-game-online.md). Not needed |
| `licenses/*.txt` | What others may do with the game: [say-what-may-be-done-with-a-game.md](say-what-may-be-done-with-a-game.md). Not needed until you give it away |
| `icon.png` | The picture on the home screen: [put-a-game-online.md](put-a-game-online.md). Not needed |
| `content/**/*.yaml` | Weapons, monsters, heroes, feats and so on, and [what they look like](say-what-things-look-like.md), that only this game has, on top of those of the engine. Not needed at the beginning |

## Steps

1. Install the engine once: `pnpm install` in `fukuro`. Then, in there:

   ```sh
   node scripts/new-game.ts ../my-game "My Game"
   cd ../my-game && node setup.ts
   ```

   The folder may lie elsewhere too; the way to the engine is written into its files. In `games/<name>` inside the engine it works as it does beside the engine, and the Studio has it in its list of [projects](manage-projects-in-the-studio.md). The rest of the steps says what is in them, and helps with a game that has only a part of it.

2. Write `game.yaml`. The `id` keeps the saves of several games apart, so never change it once somebody plays.

   ```yaml
   # game.yaml
   id: my-game
   name: My Game
   version: 0.1.0
   start: first-scene
   ```

   Optional: `settings:` are the rules of the house, such as `falling: injured`: [set-the-rules-of-the-house.md](set-the-rules-of-the-house.md). `experience:` sets how fast heroes go up, and what gives experience: [set-the-pace-of-levels.md](set-the-pace-of-levels.md). `without:` leaves out definitions of the engine, such as `[leaning.law-and-chaos]`, and `base: nothing` leaves out all of them: [change-what-the-engine-brings.md](change-what-the-engine-brings.md). `interface:` is the look of frames and buttons: [change-the-look-of-the-interface.md](change-the-look-of-the-interface.md).

   `difficulty:` says which level the game begins with and what players may change: [make-a-level-of-difficulty.md](make-a-level-of-difficulty.md).

3. Write `package.json`, then run `pnpm install`. The links are for the code of stories (`host.ts`, `hooks.ts`, `words.ts`, `sequences.ts`) for `scripts/` and for `code/`.

   ```json
   {
     "name": "my-game",
     "private": true,
     "type": "module",
     "scripts": {
       "dev": "node ../fukuro/scripts/game.ts . dev",
       "studio": "node ../fukuro/scripts/game.ts . studio",
       "build": "node ../fukuro/scripts/game.ts . build",
       "play": "node ../fukuro/scripts/game.ts . play",
       "player": "node ../fukuro/scripts/game.ts . player",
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
pnpm play    # the finished game, without the Studio
pnpm build   # the Studio with this game as a static page, in dist
```

The recordings of `dist` lie as text inside of scripts, so that the page also opens without a server. Text is a third larger. If a place has a limit for the whole page, build with `FUKURO_SOUNDS_BESIDE=1` in front: then they lie in `dist/files` as they are, and the page has to come from a server.

`pnpm check` says `Scenes: first-scene. All fine.`, and one line for each story that ends with `no errors, 0 warnings.`

## Pitfalls

- A game brings its own scenes and stories; those of the engine do not show. The rules content of the engine is always there.
- An ID in `content` must not be one that the engine has. The check says so.
- When a scene file changes on the disk, the page loads anew and forgets what was not saved in the Studio. Save there before somebody else writes scenes.
- Never put the name of something from a game into the engine.
