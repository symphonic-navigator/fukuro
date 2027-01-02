# Put a game online

Use this when somebody shall play a game without the Studio: in the browser, on a phone, on the home screen.

## Files

| File | What you do there |
|---|---|
| `game.yaml` | `version`: raise it with every release |
| `icon.png` | A square picture, best 512 × 512, at least 192. Not needed: without it one is drawn |
| `title.jpg` | What shows at once, while the game loads: a picture of its title without words, 1920 × 1080, at most 0.6 MB. Also `title.webp` or `title.png`. Not needed: without it the name of the game shows |
| `licenses/*.txt` | What others may do with it: [say-what-may-be-done-with-a-game.md](say-what-may-be-done-with-a-game.md) |
| `code/screens/` | Its own title, intro, pause, game over and credits: [add-a-screen.md](add-a-screen.md). Not needed |
| `player/` | What comes out. It is written anew each time, so never put anything of your own there, and keep it out of git |

## Steps

1. Is there something that old saves know and that has another name now? Then first [bring-old-saves-up-to-date.md](bring-old-saves-up-to-date.md).

2. Does the game have a title with a scene behind it? Then take its picture, and take it anew whenever that scene has changed:

   ```sh
   node ../fukuro/scripts/game.ts . title-picture
   ```

   It opens the title in a browser of its own, without the words and buttons, and writes `title.jpg`. That takes a minute or two and needs Playwright. A screenshot of your own does as well. Players see this picture from the first moment on, and the living scene fades in over it.

3. Try it on this computer. Everything is as it will be online, also offline and on the home screen:

   ```sh
   pnpm play          # packs it, and serves it at http://localhost:4180
   pnpm play 5000     # at another port
   ```

4. Pack it and put the folder `player` online as it is. Any place for static files with `https` does: a page of a repository, a place for browser games, your own server. It may lie in a subfolder. Some places take only a few hundred files: spoken lines travel in bundles (`files/lines-*.mp3`), and so do short sounds whose names begin with the same word (`files/sounds-step-*.mp3`), so a game with many of them stays below. If a place takes even fewer files, pack with `FUKURO_BUNDLE_KB=800` in front: larger bundles, half as many files. 400 is the default, and a whole bundle is fetched before its first line is heard, so do not go higher than you have to. Some places give visitors only kinds of files that every browser knows, although the owner sees everything: so models travel as packed text (`files/*.base64.json`). To let another kind of file through as it is, add its ending to `KNOWN` in `apps/player/build.ts`. Before you share an address, open it once as a stranger would, in a private window.

   ```sh
   pnpm player
   ```


   Models get lighter by themselves on the way into the folder, also in a built Studio, to about six tenths: put them into the game as good as they are. Nothing in the game is changed by it. What may differ from the file is far too small to be seen: a house of ten meters is right to a third of a millimeter. Pictures, clips and bones stay as they are, bit for bit. So if the whole is still too large for a place, look at the pictures inside of the models and at the music next: they are most of what is left. The numbers are in `BITS` in `apps/studio/lighter.ts`.

5. A new version is the same again, to the same address. Whoever has played before sees "Start the new version" on the title.

What a finished game has without your doing anything:

| Part | What it does |
|---|---|
| Loading | The picture or the name, a bar for what is being fetched, and then a light that keeps moving until the first scene is drawn. The same bar on a dark screen before the hero, the first scene, a save and every other scene, until the figures there are complete. It goes away by itself: [show-what-is-loading.md](show-what-is-loading.md). If the game cannot begin, a window says why, with a report to copy |
| First press | Where the browser plays no sound before a click or a key, the title waits for one, so that its music is not missing. Nobody waits where sound is allowed, or turned off |
| Title, pause, options | New game, continue, load, quality of the picture with single settings, FSR, voices, dice and music each with a volume, speed, also of the turns the player does not play, controls, with every letter where the player wants it, words of the rules. "Hide the interface" (F8) shows only the picture |
| Saves | By itself after fights and conversations, every two minutes, and when the page goes into the background: the last two are kept, and the one from before the last fight. Quick save and quick load in the pause. By name, which closes the window and leads back into the game, and into files |
| Scenes for trying things out | Left out, with every way there: `tryout: true`, in [lead-to-another-scene.md](lead-to-another-scene.md) |
| Touch, mouse, keyboard, controller | One tap acts, two fingers turn and zoom, a long press looks closely at an enemy. On a phone the first tap takes the whole screen where that is allowed, and road and fights have [a layout of their own](play-on-a-phone.md) |
| Offline | After the first visit it needs no network |
| Install | A button where the browser can do it. On an iPhone or iPad a guide with pictures |
| Licenses | Options, About, "Rules and licenses": the texts of the game, then the engine, the rules and all libraries. Also a file beside the page, `licenses-….txt` |
| Sandbox | The game cannot reach the network, the keys for painters, or other pages. The page around it asks before money is spent |

## Check

```sh
pnpm check
pnpm play
```

Open it, begin a game, go back to the title, load the page anew: "Continue" is there. Then end the server and load the page again: it still opens. In the tools of the browser a phone held sideways (740 × 360) shows whether your own panels and screens fit.

## Pitfalls

- The first scene is built in one go, and until then nobody can press anything. If that takes more than a few seconds, make the scene behind the title lighter: assets that work something out while loading are the usual reason. The profiler of the browser names them.
- The middle of `title.jpg` is what a phone held upright shows. The sides are cut off there.
- Without `https` there is no playing offline and no installing. `localhost` is the exception.
- Saves belong to the address and to the browser. If the game moves, they stay behind: tell your players to take them along as files.
- On an iPhone the game on the home screen has saves of its own. The guide offers to take the latest one along.
- Several games at one address, in different folders, keep their saves apart by the `id` in `game.yaml`. Two with the same `id` would share them.
- Inside of somebody else's page the keys for painters are only remembered until the page is closed.
- Code of the game cannot fetch anything. Files belong beside the code and are imported: [add-game-code.md](add-game-code.md).
- `?gl` at the end of the address draws with WebGL where WebGPU makes trouble.
