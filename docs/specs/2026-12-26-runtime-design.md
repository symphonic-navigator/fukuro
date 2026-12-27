# The runtime: a game without the Studio

Status: built. Decided by Chris on 2026-12-26 in a talk, reviewed for gaps before building. Where the text and the last section differ, the last section counts.

## Why

A game made with Fukuro can only be played inside of the Studio, an editor. Players need the game alone: a start screen, saves that last, a phone in the hand. The Studio, the runtime and a finished game must not drift apart.

- **Runtime:** plays a game folder.
- **Studio:** an editor on top. Its Play is the same play.
- **Player:** runtime plus game, packed. A folder of static files.

## Decided by Chris

| Question | Decision |
|---|---|
| Packaging | The web, nothing else for now. "Add to home screen" instead of app stores. No downloads |
| Trust | The game runs in a sandbox. Network and GPU have to be thought of: players should be able to paint portraits with NanoGPT |
| Saves | Migrations, one step for each version, only from old to new |
| Touch | Wanted, for phones and tablets |
| Devtools | A small set in the finished game: lifecycle, behaviour under real conditions. Clean error reports with a copy button on mobile |
| Order | Plan, a review of the plan, then build. A guide or skill for new game projects |

## Not now

Tauri, Electron and app stores for games. Accounts, cloud saves, a server of our own. Several games in one player. Mods. Changing from place to place inside a game (comes with the pilot's second place). A character editor.

## What was measured (Chromium 159, the Studio of 2026-12-26)

| In a frame with `sandbox="allow-scripts"` | |
|---|---|
| WebGL 2, WebGPU device, audio, gamepad, full screen, wake lock | there |
| The Studio's picture with WebGL | the same as without the sandbox |
| `localStorage`, IndexedDB, service worker | throw |
| `fetch` to the outside, with a policy of our own | blocked |
| The page around it | cannot be read |
| A script handed over as text and imported from a blob | runs, also offline, also without CORS headers of the host |
| An endless loop in the frame | freezes the page around it too. Only a worker keeps running |

A phone or Safari has not been tried. NanoGPT answers requests from any page (`access-control-allow-origin: *`), so no server is needed.

How fast things are, 3DMark Steel Nomad Light: Radeon 780M about 2550 to 2970, Snapdragon 8 Elite about 2680, Pixel Tablet 723. So a top phone is like the laptop, and an ordinary tablet has a quarter of it.

## Approaches

1. **Frame inside a small shell (chosen).** Engine and game code run together in a frame of opaque origin. A shell around it owns saves, keys, network and updates. Works on every static host. Costs: everything that lasts goes through messages.
2. **Game code alone in a sandbox, the engine outside.** Shows and shaders need the objects of three.js, sixty times a second. Not possible without copying the whole scene.
3. **A second address for the frame.** Has storage of its own, but needs two hosts, and Safari separates or forgets such storage. No gain.
4. **No sandbox.** Simplest, but Chris wants one, and a key in reach of any game code would be careless.

## Parts

```
apps/player/
  shell/      index.html, the shell. Plain TypeScript, no engine, no game code
  frame/      the game's page inside the sandbox: engine, game code, screens
  wire.ts     the messages between both, as zod schemas
  sw.js       the service worker
  serve.ts    serves a player on this computer
  icon.ts     draws an icon for games that have none
  build.ts    packs a game folder into a folder of static files
```

The frame uses the play part of the Studio as it is (`apps/studio/src/studio.ts` and its panels) and puts screens of its own around it. So there is one play. Moving that part into `packages/runtime` is a later, mechanical step: several pull requests change these files right now, and moving them tonight would break each of them.

What the Studio reaches directly today, gets a seam with today's behaviour as the default:

| Today | Seam |
|---|---|
| `localStorage` in `storage.ts` | a shelf: `get`, `set` by key. The frame gets all small values at the start and sends changes |
| IndexedDB in `album.ts` | the existing `Store` interface, answered by the shell |
| `fetch('/__painter')` in `painter.ts` | a desk: one function `(method, painter, what, body)` |
| recordings and models as text in scripts | files by name. The player asks the shell for them |
| `download()` | the shell does it |
| `location.reload()` | the shell does it |

### Shell

1. Reads what the page says about the game: ID, name, version, names of the files.
2. Opens the store, asks the browser to keep it (`navigator.storage.persist`).
3. Makes the frame (`srcdoc`, `sandbox="allow-scripts allow-forms allow-pointer-lock"`, a strict policy inside) and hands it code and style as text, and the small values.
4. Answers messages. It checks each one against the schemas, and takes only those whose source is its frame.
5. Runs a watchdog in a worker. The frame has a line of its own to it and says which part of the program is running. Three seconds of silence are written down; if the visit then ends without a goodbye, the next start has a report with the name of that part.

It can do nothing that a message does not name. There is no message "fetch this address".

### Messages

`apps/player/wire.ts` lists them all as schemas, with the largest size of each. The frame asks: small values, saves, pictures, files of the game by name, the painter, giving the player a file, installing, updating, starting anew. Each has a number and is answered, or refused with a sentence. The shell tells: how things are (installed, offline, a new version), where the notch is, "back" was pressed, another window takes over.

### Network and the painter

- Only the shell talks to the network, and its code only to the painters in `@fukuro/portraits`. Their pictures may lie at any address, so its policy allows `https:`.
- The key is entered in a window of the shell, above the frame. The frame hears whether there is a connection, never the key.
- The shell asks before a game paints for the first time after a start, with the price, and again when the agreed sum is spent. Game code can't spend money in silence.
- The player pastes a key. Signing in at NanoGPT from the page may come later.

## Saves

A save is one text with four versions inside: rules, story, envelope (the scene, bars, portraits) and game.

| Layer | Who lifts it | State |
|---|---|---|
| rules | `packages/rules/src/save.ts` | there |
| story | `packages/story/src/save.ts` | there |
| envelope | `apps/studio/src/game/save-steps.ts` | new, `version` is added. A save without one is version 0 |
| game | `saves.ts` in the game folder: a list of steps. Its length is the version | new |

- Order: envelope, game, then rules and story. A game's step sees a save as its own version of the game wrote it, except for the envelope.
- From old to new only. A newer save is refused with a sentence that says so.
- A step never destroys: the shell keeps the text that a save had before the first write by a newer version. "Older copy" brings it back.
- Every version of the format gets a stored example in the tests. A change without a step fails there.
- Saves lie in IndexedDB, by game ID. Slots with a name, and one for the automatic save.
- **Automatic save:** when the page is hidden, after each fight, and every two minutes if something changed. "Continue" takes the newest of all.
- Export and import as a file: the way to another device, and the safety net where a browser forgets. Safari deletes the storage of pages that were not used for seven days; whether the home screen protects from that is documented only in part. So the shell also shows when the browser has not promised to keep the data.

## Start, pause, end

| Screen | Holds |
|---|---|
| Title | name, Continue, New game, Load, Settings |
| Pause | Continue, Save, Load, Settings, Title. Escape, Start on a controller, a button on touch |
| Loading | what is being loaded |
| Lost | what the Studio has now |
| Reports | errors to copy, under Options, About |

A game can bring its own ones through `@fukuro/game`: `title`, `intro`, `loading`, `pause`, `game-over`, `credits`. The runtime shows its own where a game has none. `loading` is not used: until the first scene is drawn the shell shows `title.jpg` or the name, with a bar.

In the background the game pauses and is silent.

### Well-behaved by default

Chris, 2026-12-26: the runtime brings the basics that players know from every game, and an options menu that always has things like quality and FSR. A game gets all of this without doing anything, and may replace the looks of a screen, not the promises:

- Escape, B on a controller and the back gesture go one step back: they close what is open, then open the pause menu, then leave it again. Never out of the game, never two steps at once.
- The first entry of a menu is the likely one and has the focus: Continue where there is a save, otherwise New game. Arrow keys, Tab, Enter, controller, mouse and finger all work.
- Nothing is lost by mistake. Overwriting, deleting, a new game over an unsaved one and leaving ask first, and only if something would be lost.
- F5 saves quickly, F9 loads that save. Leaving to the title saves automatically.
- Options are the same from the title and from the pause, work at once, are kept, and can be put back to the defaults:

| Page | Holds |
|---|---|
| Picture | quality (automatic, high, medium, low, frugal), pictures per second at most, FSR on and off, full screen, pictures per second |
| Sound | voices and effects, music, silent in the background |
| Game | speed, dice shown, karmic dice, camera follows, grid |
| Controls | keys, mouse, touch and controller, as a list |
| About | name and version of the game, licenses, storage, testing tools |

## Updates and offline

- The service worker of a version stores the shell and the code when it is installed, and the other files after the first start, one by one.
- A new version is fetched in the background and begins with the next start, never in the middle of a game. The title offers "Start the new version".
- Files have their hash in the name, so two versions never mix.
- Caches and stores carry the game's ID: several games may share an address.
- `manifest.webmanifest`: full screen, landscape preferred, the icon of the game (`icon.png`, otherwise a drawn letter).
- **Installing** (decided by Chris on 2026-12-26): the title has an "Install" button where the browser offers it (`beforeinstallprompt`, Android and Chromium browsers such as Vivaldi). On an iPhone or iPad the button opens a guide in pictures and words: Share, "Add to Home Screen", Add. It is gone once the game runs from the home screen. The shell owns this button and the guide, because the frame may not install anything.
- On itch.io the game runs in a frame of the page there. It works, but there is no home screen, and Safari may forget saves. An address of one's own is the better home.

## Touch

There already: one finger moves the view, two fingers turn and zoom, the first tap shows what would happen and the second does it.

New:
- A long press opens the numbers of whom you touch, like pointing with a mouse.
- A button for the pause menu, and "Cancel" wherever Escape would be the only way out.
- Everything can be reached on 740 × 360 pixels, a phone held sideways, and no button there is smaller than 40 pixels. In portrait it works too, with a hint to turn the device.
- No text selection, no page zoom, no pull to refresh; room for notches (`safe-area-inset`).
- On touch devices the automatic quality begins at Medium instead of High, and still steps down. It first makes the picture a little smaller, then takes the level that should be fast enough at once.

## Work beside the picture

Chris wants work taken off the main thread (2026-12-26).

- **In workers:** the mind of the enemies, simulation runs, later the search for long paths. Workers must be bundled inline: in the sandbox one from a blob starts and one from an address is refused.
- **No shared memory needed.** It takes two headers of the server (COOP, COEP), which not every host sends. Workers get plain messages. The report says whether the page has it.
- **Drawing stays on the main thread for now.** three.js can draw in a worker, but picking, marks that follow figures, and the panels would each need a message per frame. To be looked at again if measuring shows that drawing blocks the panels.
- The thread "Build free walking and enemy AI" owns the mind and its worker.

## Devtools in the player

Under Options, in "About" and "Picture". Nothing is sent by itself.

| Tool | |
|---|---|
| Pictures per second | with quality, pixels, backend and time for scripts |
| Error reports | version, device, settings, what happened before, on request the game itself. Copy or share |
| Lifecycle | save and start anew, five seconds in the background, lose the graphics, make an error |

A fixed measuring run is not built.

## Building a player

`pnpm player` in a game folder, `node ../fukuro/scripts/game.ts . player` underneath: writes `<folder>/player`, a folder for any static host. `pnpm play` builds it and serves it on this computer.

One script for the engine and the game, because a sandbox cannot fetch parts of it. Models, recordings and fonts are files beside it. Fonts come along; nothing is loaded from other hosts.

New fields in `game.yaml`: `version` (default `0.1.0`), shown and written into reports.

## New games: a tool and a skill

- `node scripts/new-game.ts ../my-game "My Game"` writes a folder that can be played at once: `game.yaml`, a first scene, `package.json`, `CLAUDE.md`, README.
- The skill `new-game` leads an agent from an idea to a player. It lives in this repository, so it fits the engine it describes, and is short: the recipes stay in the cookbook.

## Tests

- `wire.ts`: every message accepted and refused. Frames that lie: wrong source, unknown file, too large, a foreign host.
- Save steps with stored examples; a newer save; a step that throws leaves the old save.
- The build: no address outside, one script, every file known to the service worker.
- In a real browser, by hand with Playwright: title, new game, walk, talk, save, reload, continue, offline, a new version, a phone held sideways.

## Left to the builder

Names, wording, the look of title and pause (the same as the Studio's panels), how files travel inside the build.

## What the review changed

A second agent looked for gaps before the building began. What came of it:

| Gap | Now |
|---|---|
| The frame could go to another address and take data along | `frame-src 'none'` in the shell; the frame loses WebRTC before the game begins. What this promises: the keys are safe, and nothing is sent the easy ways |
| Steps of a game saw the story as text | It is opened for them. They get `rename` (an ID, everywhere) and `scene` (a scene as it is now) |
| A save that cannot be read ended the running game | It is checked before |
| A save from the moment after a victory hung | Goes on |
| An iPhone keeps the saves of the home screen apart from those of the page | The guide offers to take the latest one along as a file |
| Several games at one address, and games inside of other pages | Keys are only remembered until the page is closed when the game runs in a strange page |
| "Older copy" relied on the version, which people forget to raise | It goes by the build |
| Two windows with the same game | One at a time. The other saves first, then gives way |
| Pause let the clocks of conversations and victories run on | They stand still |
| When to save | also before a fight and after a conversation, and only if something changed |
| Forms, pointer lock, full screen, gamepad, wake lock | allowed to the frame by name, nothing else |

## Not tried

A real phone, Safari, WebGPU in the sandbox with a whole game, a real NanoGPT key in the player, a real controller. All tests ran in Chromium with a simulated phone and controller.
