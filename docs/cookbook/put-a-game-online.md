# Put a game online

Use this when somebody shall play a game without the Studio: in the browser, on a phone, on the home screen.

## Files

| File | What you do there |
|---|---|
| `game.yaml` | `version`: raise it with every release |
| `icon.png` | A square picture, best 512 × 512, at least 192. Not needed: without it one is drawn |
| `code/screens/` | Its own title, intro, pause, game over and credits: [add-a-screen.md](add-a-screen.md). Not needed |
| `player/` | What comes out. It is written anew each time, so never put anything of your own there, and keep it out of git |

## Steps

1. Is there something that old saves know and that has another name now? Then first [bring-old-saves-up-to-date.md](bring-old-saves-up-to-date.md).

2. Try it on this computer. Everything is as it will be online, also offline and on the home screen:

   ```sh
   pnpm play          # packs it, and serves it at http://localhost:4180
   pnpm play 5000     # at another port
   ```

3. Pack it and put the folder `player` online as it is. Any place for static files with `https` does: a page of a repository, a place for browser games, your own server. It may lie in a subfolder.

   ```sh
   pnpm player
   ```

4. A new version is the same again, to the same address. Whoever has played before sees "Start the new version" on the title.

What a finished game has without your doing anything:

| Part | What it does |
|---|---|
| Title, pause, options | New game, continue, load, quality of the picture, FSR, sound, speed, controls |
| Saves | By itself before and after fights, after conversations, every two minutes, and when the page goes into the background. By name, and into files |
| Touch, mouse, keyboard, controller | One tap acts, two fingers turn and zoom, a long press shows numbers |
| Offline | After the first visit it needs no network |
| Install | A button where the browser can do it. On an iPhone or iPad a guide with pictures |
| Sandbox | The game cannot reach the network, the keys for painters, or other pages. The page around it asks before money is spent |

## Check

```sh
pnpm check
pnpm play
```

Open it, begin a game, go back to the title, load the page anew: "Continue" is there. Then end the server and load the page again: it still opens. In the tools of the browser a phone held sideways (740 × 360) shows whether your own panels and screens fit.

## Pitfalls

- Without `https` there is no playing offline and no installing. `localhost` is the exception.
- Saves belong to the address and to the browser. If the game moves, they stay behind: tell your players to take them along as files.
- On an iPhone the game on the home screen has saves of its own. The guide offers to take the latest one along.
- Several games at one address, in different folders, keep their saves apart by the `id` in `game.yaml`. Two with the same `id` would share them.
- Inside of somebody else's page the keys for painters are only remembered until the page is closed.
- Code of the game cannot fetch anything. Files belong beside the code and are imported: [add-game-code.md](add-game-code.md).
- `?gl` at the end of the address draws with WebGL where WebGPU makes trouble.
