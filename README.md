# Fukuro

*Fukurō (梟): Japanese for "owl".*

A browser CRPG engine in TypeScript by Tidesson Communications: a headless, turn-based d20 rules engine, a three.js graphics engine, and Studio, an editor and sandbox in one app.

**Status:** round 1 is under construction ([design](docs/specs/2026-12-24-round-1-playable-fight-design.md)). The sandbox fight is playable.

## Try it

You need Node 22.18 or newer and pnpm (`mise install` sets up both).

```sh
pnpm install
pnpm studio                    # build a scene and fight in it, in a window of its own (Electron)
pnpm dev                       # the same in the browser, at http://localhost:5173
```

In Studio, pick a creature or a wall on the left and click into the scene. The list has pictures, a search over everything, filters by tag, stars for what you need often, and a wide view (the arrow beside the search). **Find** (Ctrl + K) finds anything: things to put down, people and walls of the scene, other scenes, commands. Ctrl + C and Ctrl + V copy between scenes too. **Shift + drag** draws a frame around several things: drag one of them to move them all, Delete removes them, copying takes them along together. Shift + click adds one or takes it out, and **Select several** does the same without the Shift key. The frame takes what lies in it as a whole; on the **Map** also places, rounds and camps, floor by floor. **Hidden thing** puts down a secret door or a treasure: in a fight the heroes roll Perception as they come near, or search for it (More, Search). Everything about the selected thing is on the right: equipment, designed items, builds, numbers that unfold. **Play** lets you walk around in it, or starts the fight if the scene begins with one (**Begins with**, on the right). Drag with the left button to move the view, with the right button, the middle button, or Ctrl and the left button to turn it (Q and E do that too); the wheel zooms. Some browsers have mouse gestures on the right button that open, close or reload a page; no page can prevent that, so use one of the other ways there or switch the gestures off. **Problems** says what is wrong with the scene, a moment after every change, and leads there; it can look through all scenes as well. What you have not saved is still there when you come back, also when an agent changes a file meanwhile, and nobody's version is overwritten without asking. **Grid** (or G) hides the lines between the squares; in a fight they show only while you plan. While you play, the tilt goes along with the zoom, from 20° close to a figure to 50° from afar, and only a part of a large scene shows. The camera looks at whomever you select, and in a fight goes along with whoever has the turn, until you move it yourself; coming closer leads back to the selected one. A story can take the camera for a sequence; Space skips it, nothing of what it changes gets lost, and the camera comes back to where it was. **Camera** (or C) shows its position, rotation, tilt and zoom, and can lift its limits.

**Walking around:** click, and whoever goes first walks there, also up the stairs and over the bridge; the others follow. Doors open on the way. Click a door, a hatch or a lever to use it, an enemy to attack. **Wait here** leaves one behind, the button beside it changes how the others walk. **Walking speed** in the options goes from 100 to 300 %, and begins at 200 %. Only the feet of the party get faster, not the clock, guards or villagers. As soon as an enemy is in sight, and on tiptoe, everybody walks at the usual pace. With a controller the left stick walks; pressed, it changes over to a pointer and back. A uses what is in front of you; with the pointer, A sends the party there, or to whomever or whatever it points at. `scenes/old-watchtower.yaml` has a bridge with a path below it, a winding staircase, a hatch with a ladder, a crooked gate and a lever.

**Sneaking and surprise:** **Sneak** (V, or down on the cross of a controller) walks on tiptoe at half the pace. The squares somebody overlooks are tinted: guards have backs, lamps give you away, walls hide you. A guard who hears something comes and looks. Attack before anybody has noticed you, and the first blow falls in a surprise round. Others may lie in wait for you in the same way. **Round by round** (T, or the wheel of the menu) stops the clock between your steps, also without a fight; **End round** (Enter, or Y) lets the others walk. Fights begin where everybody stands. Whoever hears one comes to it, and arrives when the way is walked. The arrow in the skill bar leaves a fight once nobody is near; those who have left can be led on by hand. `scenes/night-at-the-well.yaml` has a patrol, an ambush, a hole in the fence, and an enemy whom your enemies hate more than you.

**The row of skills** is always at the bottom, in a fight and on the road, with the skills of whoever goes first. Healing, blessings and potions work without a fight: press the number or click the symbol, then click whom it is for, on the ground or on their portrait. What only works in a fight is grey, and says so. Scrolls and wands are in the row too: every spell of the rules [has a scroll, and the lower ones a wand](docs/cookbook/add-scrolls-and-wands.md), used by whoever has the spell on a list or knows how to use magic devices. Clerics and wizards [prepare other spells](docs/cookbook/let-heroes-prepare-spells.md) on the page Spells of the book (U), copy scrolls into their spellbook there, and keep lists that lay out the spells of the whole party with one press.

**Enemies who think:** everybody whom you don't lead makes plans with what they have seen, heard or been told, and never with your real numbers. What fails once is not tried again, and whoever can talk calls it out to the others; you read it in the log. A gang strikes whom its leader names, until the leader falls. Bandits run when it goes badly, and beg when they can't; you decide. Wolves don't, and zombies walk on. Whoever got away is gone, but what the story needs stays behind. **Settings, Enemies** makes them think less or better, never hit harder. `scenes/four-camps.yaml` has four kinds of enemies who differ only in how they think. They think in a worker of their own, so the picture never waits for them. How to [make your own](docs/cookbook/say-how-enemies-think.md).

**Fights with a plot:** barrels burn, rocks fall, a crew serves its catapult and stays there, archers come over the wall in round 3, and a ritual makes a boss strong unless somebody stops it. What a fight is about stands on the left, with the rounds that are left. A scene can let the heroes read minds: then you see what an enemy is up to, and watch it cross that out and think again. `scenes/broken-fort.yaml` has all of it. **Map** (or M) in the Studio shows a scene from above, floor by floor, with light, sight, places and thoughts laid over it, and there you can draw floors, stairs, places and patrols. Drag somebody onto a chair, a stool or a bench, and they [sit down](docs/cookbook/let-somebody-sit.md). How to [direct a fight](docs/cookbook/direct-a-fight.md), or [build a whole room as text](docs/cookbook/build-a-room-with-enemies.md).

**Loot, bag and trade:** money and things belong to the whole party. **Gear** (I) shows them, sorted by category, name, price or price of the stack, with a filter for each category. Fallen enemies can be searched: a bag marks those who have something, *empty* and *looted* say that nothing is left. Chests open with a click, and everything close together opens as one list with **Take all**; Y takes all without opening anything. A locked chest opens with one click if you have its key, and [the key is gone after that](docs/cookbook/use-an-item-on-a-thing.md); try the tool box in `scenes/old-watchtower.yaml`. Without the key it can be picked, or smashed: click on it and choose, or press **Attack** (X) and click. Then each thing in it may be in pieces, with [a chance](docs/cookbook/let-chests-be-smashed.md) that the game, the chest or the thing itself says; without a word it is 35%. Several things at once: X marks (or a right click, Ctrl, Shift, a long touch), hold X and move to mark a row, hold A to say how many. A shop has a counter between both sides: lay on it what you want and what you give for it, see the price and what is left in the purse, and nothing changes hands before **Shake on it**. **Undo** (Z) takes the deal back until you leave. Things marked **For sale** on the road go on the counter with one press. A green arrow says that something is better for the chosen hero. The bag holds what the party can lift. Hedda in "The Dry Cellar" sells over the counter, and has more once the rats are gone. How to make [chests and loot](docs/cookbook/add-loot.md) and [merchants](docs/cookbook/add-a-merchant.md).

**The book:** map (M), journal (J), hero (H), gear (I), skills (K) and camp (N) are six pages of one book. Q and E turn them, on a controller LB and RB; LT and RT go from hero to hero. The **map** shows the place from above, with everything the party knows of and a mark where a quest goes on. Pick something and walk there. In the **journal**, pick the quest you follow: it gets a fishing float, on the map as well, and a small needle beside whoever goes first leads along the real way, around houses and through gates. How to [name places and say where a quest goes on](docs/cookbook/show-a-map-to-the-player.md).

**Resting and companions:** **Camp** (N) shows who comes along, who waits at home, and has the button to **Sleep**. The party sleeps where it stands, and one night heals everything. In a scene with a camp, companions change places there. All of it is the choice of whoever makes the scene: rest only at a camp with the way there and back, a limit for the party, a curse that spoils the night. `scenes/fire-at-the-ford.yaml` has a camp, two who wait, and a guest in the morning. Heroes who fall in a fight get up after it, with an injury until the next rest; they only die if the story says so, or [if the game wants it](docs/cookbook/let-heroes-fall-and-get-up.md). How to make [camps](docs/cookbook/let-the-party-rest-and-swap.md) and [other nights](docs/cookbook/change-what-a-night-does.md).

**From place to place:** a golden sign on the ground leads to another scene. The party walks there, the picture goes dark, and they arrive, with everything they have. Places remember: who is dead stays dead, an empty chest stays empty, and when you come back, time has passed there too. Try the way between `scenes/old-cellar.yaml` and `scenes/cave-lake.yaml`; [how to make one](docs/cookbook/lead-to-another-scene.md). Scenes can also lie side by side as one, and the party walks across without a break: `scenes/mill-and-wood.yaml` is a yard and a wood in two files. While you build one of them, the other shows beside it. How to [join your own](docs/cookbook/join-scenes-without-a-seam.md).

**Hills and cliffs:** open ground can rise. The party walks up gentle slopes, steep ones cost double in a fight, and cliffs have to be walked around. Whoever strikes down from above hits better, and nobody shoots through a hill. Try `scenes/raven-bluff.yaml`; [how to raise one](docs/cookbook/raise-hills-and-cliffs.md).

**In a fight** the party stands at the bottom, and beside it the skills of the hero who is selected. A symbol that is dim says why when you point at it. Heroes who follow each other in the order of turns are joined at the top and can act in any order: click another portrait in the middle of a turn, and the first one goes on later. The **action bar** has twelve places, 1 to 0, - and =. In a place lies a skill, or a group of up to twelve that you make yourself. A group shows what you used last, so the same key twice does it again; C, or X held on a controller, repeats the last skill without any way through the bar. Point at an enemy and go into the bar: beside every skill stands the painted die with its chance against exactly this one, before you decide, and also if they are still too far away. Who is offered as a target follows from what they are: healing goes to friends and to the undead it burns. The free pointer reaches everybody else too, and a warning says so. The scroll beside the bar, Y in the bar, or K opens the book above it: drag skills onto places, drop one on the green plus to put two together, or mark several and take them all as a group. Undo takes back every step. Bars are remembered and saved with the fight. How to [change the bar, or make a creature that fire heals](docs/cookbook/change-the-action-bar.md).

**Gear** (I): the hero stands in the middle in 3D, their things around them, the bag of the party beside them. Point at something in the bag and it is tried on: the figure wears it, and every number that would change turns green or red. A click keeps it in view, a double click puts it on, or drag it to its place, which glows. With a finger tap twice, with a controller press A. Magic shows on the picture, and the frame says how good a thing is. Between fights everything can be changed at once; in a fight only what is in the hands, for a move action. New items get their picture with [this recipe](docs/cookbook/draw-an-item.md).

**The painted die:** point at an enemy, and a d20 takes on color, bonus by bonus: every side that works is painted, gold ones may be critical. Click, and the same die falls. The rules have rolled before it moves, so it never lies and never changes a fight. **Settings, Dice** says whose rolls you see: your creatures', all, or none. Space or **Skip** lets it lie at once.

**The score:** press **Score** (or P), and the turn is written down before it is played. Orders become notes, one line for each hero, and the board shows how things would stand if all of it worked. A curve joins a deed to whoever has something from it: a trip before the sword of the rogue is worth four more sides of the die. Drag a note to another beat if somebody should wait. **Play** (Space) plays it beat by beat, and what falls on the same beat happens at the same time. The dice are real. If a deed fails that others were built on, the music stops, and you write the rest anew.

**Your own hero:** a game can begin with whoever plays making a hero: name, figure, class, alignment, face, body, hair, beard, colors, clothes, portrait and ability scores. Sliders shape face and body, clothes and hair follow, and one key makes somebody by chance. The hero already stands in the first scene and changes with every click, and everything is filled in sensibly from the start. Try it in "The festival green" with **Make the hero**. How to [use it in a game, or add hairstyles and classes](docs/cookbook/let-the-player-make-a-hero.md).

**Portrait studio:** everybody who has no painted portrait gets a photo of their own figure, with a hurt face when they are badly wounded, and with a halo or horns when a leaning of the game has changed them. While making a hero, and at any time later on the page **Hero** of the book, choose among nine expressions, turn the head, look from below or above, come closer, move the lamp around the face and behind it, and pick its color and the background, plain or fading. **Surprise me** mixes one. How to [add an expression, or change the studio](docs/cookbook/change-the-portrait-studio.md).

**Portraits:** every hero, and every monster, can also have a picture of your own. Choose **Use a picture** in the portrait studio, which is also on the right while you build a scene. Drop a picture, paste it, or have one painted by AI; drag the square over the face, and that is all. From one painted face you can order looks: wounded (shows by itself when somebody is badly hurt), years later, and those that the leanings of a game bring along. Portraits are inside scenes and downloaded fights, so there is no folder to copy. **Save as card** makes a PNG that shows the portrait and carries the whole character; open it under the name of the scene, or give it to a friend.

**Good and evil, law and chaos:** every hero stands somewhere between -100 and +100 on both, moved by what they decide and do, and the letters of the alignment follow. The bars are on the page **Hero** of the book, the sliders for the beginning under **Build**. In "The Dry Cellar" the way you treat Odo counts. A game adds as many axes of its own as it likes: they can make a portrait glow, grow a halo or horns, change to a painted look, give powers, and push each other. How to [move them, read them, or add your own](docs/cookbook/add-a-leaning.md).

Painting uses [NanoGPT](https://nano-gpt.com), where you pay a few cents for a picture from your own credit. **Connect with NanoGPT** in the portrait window asks for your consent there, and you can set a limit for the money. Or paste a key, or start with `NANOGPT_API_KEY` set. The key stays on your computer and never gets into the page, a scene, a save or a build. Painting works with `pnpm studio` and `pnpm dev`, not on a page that is only put online.

**With a controller:** press any button and the Studio changes over, touch the mouse and it changes back. Everything can be reached with it, the hero editor included. The left stick walks, and points in a fight; the right stick turns the view (left and right) and zooms (forward and back), and scrolls in windows. A does what is in front of you, B takes back, Y skips what is playing, and takes all before a chest; held in a fight, it ends the turn. X goes into the action bar, on the road and in a fight; held, it does the last skill again. In the bar A uses a skill or opens a group, up opens it too, B goes back and Y changes the bar. In the bag, a chest or a shop: A is this one, X this one as well, Y all of it together, B one step back. On the cross, down sneaks, left changes between walking and pointing, as a press on the left stick does, and up and right lead into the bar. LB and RB go to the next thing to talk to or to use, in a fight to the next target from left to right, in the book to the next page. LT and RT change the hero. LT held opens the wheel of orders for the whole party: attack, sneak, round by round, wait here, and four shapes to walk in (in a fight, the wheel of heroes). RT held opens the wheel of the menu with eight places that never move, and Back the map. In a fight the cross goes to the target in that direction, the left stick to anybody, and the right stick pressed makes a 5-foot step. The line at the bottom always says what the buttons do. **The keyboard alone** does all of it as well: arrows, Enter, Esc, and the letters that stand in the same line.

**The look of the interface:** driftwood, rope and lantern light. A second look, gold wire on the left and thorns with embers on the right, is for stories that pull heroes to two sides: a story can change to it while the lamp flickers, and the seam between the sides moves with the leaning that the game has chosen for it. How to [choose and change it](docs/cookbook/change-the-look-of-the-interface.md), or [make another one](docs/cookbook/add-a-look-of-the-interface.md). All connected devices are read, because the dongles of some keyboards and mice also call themselves controllers.

**Settings, Size** enlarges letters, buttons and windows up to twice their size, or makes them smaller; the picture stays as sharp as it is. Settings has the picture quality; Low is made for weak graphics chips and Frugal for tablets, **Pace** limits the pictures per second so that a laptop stays quiet, and FSR 1 (on by default) draws fewer pixels at any quality and enlarges them; **Show pictures per second** tells whether it helps. Under **Place** a scene can sit in a whole landscape instead of on a flat floor: `scenes/cave-lake.yaml` is a cave with a lake, where the shore, the rocks and the jetty decide which squares are open, and `scenes/dry-cellar-tavern.yaml` is a tavern with an open fire, moonlight in the windows, and a cellar door that looks the way the story left it. Settings also has the volume of voices and of music; music steps back while people talk. **Music:** draw areas into a scene, and each has music of its own: a track, a list that plays in turn or shuffled, or a script that chooses, such as another one by night. Recordings lie in `music/`, which git ignores. `scenes/festival-green.yaml` shows it: [the recipe](docs/cookbook/add-music-to-a-scene.md). **Triggers:** mark an area with a rectangle, square by square or as an outline, and it calls something every time the party comes in, or only the first time: a remark that stands over somebody's head and can be heard, a reaction of the story, or a script. `scenes/fire-at-the-ford.yaml` shows both: [areas](docs/cookbook/react-to-where-the-party-walks.md), [remarks](docs/cookbook/let-somebody-make-a-remark.md).

**When something goes wrong:** an error is noted, and the game goes on if it can. **Settings, Error reports** shows what happened, with **Copy report** and, on phones, **Share**; the saved game can go along. If the page hung or vanished, the next start says where. Reports stay in your browser, nothing is sent. Browsers sometimes take the graphics chip away from a page, on phones above all: then the game stands still, the picture is built anew, and everything is where it was. Under **Try it out** you can make both happen.

Fights also run without graphics:

```sh
pnpm sim --heroes fighter:3,wizard:3 --monsters "orc*4,wolf" --seed 7             # one fight, told blow by blow
pnpm sim --heroes fighter:3,wizard:3 --monsters "orc*4,wolf" --seed 7 --runs 500  # who wins how often
pnpm sim --heroes two-handed-fighter:5,rogue:5,cleric:5,wizard:5 --monsters "troll,ghoul*3" --seed 3
```

Heroes come in levels 1 to 5: `fighter`, `two-handed-fighter`, `rogue`, `cleric`, `wizard`. Monsters:

- `dire-rat`, `dog`, `fire-beetle`, `ghoul`, `giant-spider`, `goblin`, `ogre`, `orc`, `shadow`, `skeleton`, `troll`, `wolf`, `zombie`
- From hell: `lemure`, `imp`, `cinder-imp`, `dretch`, `hell-hound`, `bearded-devil`, `fiendish-wolf`
- From heaven: `lantern-archon`, `choir-voice`, `hound-archon`, `celestial-wolf`
- Elementals: `small-` and `medium-` with `air-elemental`, `earth-elemental`, `fire-elemental`, `water-elemental`
- A boss: `bailiff`, for four heroes of level 4. He waits in `scenes/counting-house.yaml`, writes down every blow, and collects.

Heroes recognise what they meet: each one rolls the fitting Knowledge skill, and what they find out stays known. [How it works](docs/cookbook/let-heroes-know-their-enemies.md).

How many of each a party can take at levels 1 to 4 is [measured](docs/authoring/balance.md), not looked up. `pnpm balance imp` measures one of them. Your own: [monsters](docs/cookbook/add-a-monster.md), [bosses](docs/cookbook/build-a-boss.md).

## Packages

| Package | What it is | Imports |
|---|---|---|
| [`packages/rules`](packages/rules) | The rules engine. One pure function: state and command in, new state and events out. | nothing |
| [`packages/rules-data`](packages/rules-data) | The content: classes, spells, monsters, items as YAML, plus handlers. | `rules` |
| [`packages/portraits`](packages/portraits) | Portraits: frame, looks, cards, and the painters. Knows neither rules nor browser. | nothing of ours |
| [`packages/world`](packages/world) | The ground: floors above each other, ways, sight, and the squares of a fight. Knows no rules. [design](docs/specs/2026-12-26-world-and-mind-design.md). | nothing |
| [`packages/mind`](packages/mind) | How enemies and friends think: what they notice, learn, want and plan. It never names content. [design](docs/specs/2026-12-26-world-and-mind-design.md). | `rules` |
| [`packages/crpg`](packages/crpg) | Party, scenes, walking around, combat log, simulator, and the list of what a hero can do. Connects stories to real heroes, and scenes to minds. | `rules`, `mind`, `portraits`, `story`, `world` |
| [`packages/story`](packages/story) | The story engine: states, conditions, effects, quests, dialogues. Headless, knows no rules and no game. [design](docs/specs/2026-12-26-story-engine-round-1-design.md). | nothing of ours |
| [`packages/body`](packages/body) | People from one body: sliders, shapes, clothes that follow, bones. Only numbers, no window. [How it works](docs/cookbook/shape-people-from-one-body.md). | nothing |
| [`packages/movement`](packages/movement) | Movements as readable numbers that fit every body: keys, copies that follow, corrections of recordings. Only numbers, no window. [How it works](docs/cookbook/make-a-movement.md). | `body` |
| [`packages/render`](packages/render) | The stage: light, figures, effects, overlays, camera. WebGPU, or WebGL 2 where that is missing. | `body`, `movement` |
| [`packages/blackbox`](packages/blackbox) | Error reports, and what to do when the graphics chip is lost. | nothing |
| [`packages/ui`](packages/ui) | The interface library: symbols, portraits, slots, windows, wheels, and controller input. Knows no rules. | nothing of ours |
| [`assets/base`](assets/base) | Placeholder walls, props, figures, a cave and a tavern, all made by code. | `render` |
| [`assets/heroes`](assets/heroes) | People and creatures from model files, with animations, voices and music. The files are not in the repository; without them a figure made by code stands in. | `render`, `body`, `movement`, `assets/base` |
| [`packages/game`](packages/game) | Code of a game: the interface for shows, panels, looks and screens, and everything that runs them. | `crpg`, `render`, `story` |
| [`code`](code) | Example code of a game: fire to music, an old film, the bar of a boss, title and credits. | `game` |
| [`music`](music) | Lists of tracks, and scripts that choose the music. The recordings are not in the repository. | `crpg` |
| [`movements`](movements) | Movements for every game: walks, a leap, a spell, a curtsy. | |
| [`apps/studio`](apps/studio) | Editor and sandbox. `pnpm build` in there makes a static page. | everything |
| [`apps/player`](apps/player) | Plays a finished game: a shell that keeps saves and keys, and the game in a sandbox. Packs it into static files. | the play part of `studio` |
| [`apps/desktop`](apps/desktop) | The Studio as a desktop program. | the built `studio` |

## Work on it

| Command | What it does |
|---|---|
| `pnpm studio` | Builds the Studio and opens it as a program. Saved scenes land in `scenes/`. The first start downloads Electron |
| `pnpm dev` | The Studio in the browser, reloading while you change code |
| `pnpm check` | Everything the CI checks |
| `pnpm test` | All tests |
| `pnpm typecheck` | TypeScript |
| `pnpm validate` | Checks all content and says in sentences what is wrong |
| `pnpm new` | Writes a small definition to start from |
| `pnpm explain` | What a definition does, who uses it, where a number comes from |
| `pnpm reference` | Writes the list of all hooks after you changed some |
| `pnpm sim` | Simulates fights, with `--scene broken-fort` in a scene with everything that is planned there |
| `pnpm map <scene>` | A scene from above, as text or as a picture, with what somebody sees or would do |
| `pnpm movement [name] [picture.jpg]` | All movements, one of them with its notes, or a strip of pictures of it |
| `pnpm play` | The finished game without the Studio, at http://localhost:4180. `pnpm player` only packs it, into `player` |
| `pnpm balance` | Measures how many of each creature a party can take. `--write` updates the table, which takes a while |
| `pnpm measure` | Counts what each scene asks of the graphics chip. `--leaks` finds what is never thrown away |
| `pnpm game <folder> <command>` | All of this for a game in a folder of its own: `dev`, `studio`, `build`, `check`, `story`, `new` … |

**The interface:** [design](docs/specs/2026-12-26-gui-design.md); recipes for symbols, parts, pages, portraits and controller buttons are in [docs/cookbook](docs/cookbook).

**Your own weapons, spells, classes, monsters and mythic paths:** [docs/authoring](docs/authoring/README.md).

**Quests and dialogues:** a story is a folder of YAML files. `pnpm story talk character.innkeeper packages/story/examples/tavern` plays a conversation in the terminal, `pnpm story check` plays every quest through in every order and shows the way into each trap. With real heroes, their own skills and their own bags: `packages/crpg/examples`. **In the Studio:** open "The Dry Cellar", press Play, and click the innkeeper. With recordings in `assets/heroes/files` she speaks her lines. A natural 20 or a natural 1 in a conversation can have [an outcome of its own](docs/cookbook/let-a-roll-go-critical.md). Everything about it: [the recipe](docs/cookbook/play-a-story-in-the-studio.md). Find something by what it is about: `shiori search "petting an animal"`, see [the recipe](docs/cookbook/search-the-story.md). [Begin here](docs/cookbook/start-a-story.md), [every condition and effect](docs/authoring/story.md).

**Code of your own:** the folder `code` of a game brings shaders, shows, panels, looks for the whole picture, and screens such as the title and the credits. The Studio and finished games run the same folder. Open `scenes/burning-hall.yaml`, press Fight, and wear the boss down to half its life: fire on every beat. **Look** in the settings turns any scene into a hand-drawn comic. **Screens of the game** in the panel of a scene plays title and credits. [Begin here](docs/cookbook/add-game-code.md), [the design](docs/specs/2026-12-26-game-code-design.md).

**Finished games:** `pnpm play` packs a game into a folder of static files and serves it: title, saves, options, touch and controller, playing offline, a place on the home screen, and the game itself in a sandbox. [Put a game online](docs/cookbook/put-a-game-online.md), [the design](docs/specs/2026-12-26-runtime-design.md).

**The files in the Studio:** **Files** (Ctrl + E) shows everything a game is made of, searches in all of it, and says what is wrong while you write. Conversations read like a play, and a click on a line changes it, also in the middle of a game. [How](docs/cookbook/work-on-files-in-the-studio.md). **Quests** shows each quest on one page, with a picture of its steps and ends, and everything on it can be changed with a click. [How](docs/cookbook/write-a-quest-in-the-studio.md).

**Movements in the Studio:** **Movements** shows how figures walk, fight and dance. Pull at a hand, move a key in the timeline, write a note at the moment where something is wrong, and give the result to one person or to everybody. A copy follows its original, so somebody with a tail or wings needs only what is different. Each movement is a short text file that Claude reads and writes too. [How](docs/cookbook/make-a-movement.md). A line of a dialogue (`gesture: curtsy`) and a sequence can ask for one, too.

**The story while you play:** **Story** (F2) shows everything a running story remembers, says what a quest waits for, and lets you jump ahead: set a state, tick off an objective, hand out an item. [How](docs/cookbook/play-from-the-middle.md). **Restart** beside it plays once more from where you pressed Play. **Dice** (F4) says what the next die of your party shows, 1 to 20, and leads back to before the last roll of a conversation, so that you can walk down every path. [How](docs/cookbook/choose-a-roll.md).

**Projects in the Studio:** the button **Projects** fetches a game from its repository, opens another one, gets the newest version of a game or of the engine, and sends your changes, all without a terminal. If two have changed the same place, it asks whose version counts, and nothing is lost. Fetched games lie in `games/`, which Git ignores. It works with `pnpm dev` and `pnpm studio`. [How](docs/cookbook/manage-projects-in-the-studio.md).

**Your own game:** `node scripts/new-game.ts ../my-game "My Game"` begins one; agents have the skill `new-game` for it. It lives in a folder or repository of its own, beside the engine or in its folder `games`, with `game.yaml`, `scenes`, `stories`, `code` and `content`. The Studio opens it, and `check` looks through all of it: [recipe](docs/cookbook/start-a-game.md).

**Working with an AI agent:** Fukuro is agentic first. [docs/cookbook](docs/cookbook/README.md) has a recipe for each thing that can be added, written so that an agent can follow it.

**Skills:** all 35 of the rulebook are there. A game can drop some, merge several into one, and add its own, with code if need be: [recipe](docs/cookbook/add-a-skill.md). Dialogues and quests can [ask for a check](docs/cookbook/ask-for-a-skill-check.md).

**Experience and levels:** fights, quests, checks and discoveries give experience, and a page in the heroes' window takes the choices. The curve has one dial, or takes your own numbers: [recipe](docs/cookbook/set-the-pace-of-levels.md), [design](docs/specs/2026-12-26-experience-and-levels-design.md).

Where the rules are ambiguous, [docs/rulings](docs/rulings/README.md) says what we chose.

What the engine can bend and how: [docs/stress-test.md](docs/stress-test.md).

## License

Engine and app code: [MPL 2.0](LICENSE). The rules content in `packages/rules-data/content`: [Open Game License 1.0a](packages/rules-data/OGL.txt).

A packed game carries all licenses with it, those of its libraries too: [recipe](docs/cookbook/say-what-may-be-done-with-a-game.md).
