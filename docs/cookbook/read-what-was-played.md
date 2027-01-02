# Read what was played

Use this when you want to see afterwards, or while somebody plays, what really happened: "after the fight there was one more roll, look at it". The page writes a play log, and you read it.

It is off. Only a page that was built with `--play-log` has it, and only where the page can keep it. A game you give to others is built without it: then the log is not even in the program. If you do give away a page that writes one, tell the players. Under **Error reports** the page says so itself.

## Files

| File | What is in it |
|---|---|
| `apps/studio/src/play-log.ts` | What is written down. It watches the play, and nothing depends on it |
| `packages/blackbox/src/play-log.ts` | Sheets, saved games, when it is written |
| `packages/blackbox/src/artifact.ts` | The keeper: the database of a claude.ai artifact |
| `scripts/read-log.ts` | Makes one readable text of the sheets |

## Steps

1. Build with it, in the folder of the game:

   ```sh
   pnpm player --play-log     # the finished game, in "player"
   pnpm build --play-log      # the Studio with the game, in "dist"
   FUKURO_PLAY_LOG=1 pnpm --filter @fukuro/studio build    # the Studio of the engine itself
   ```

2. Give the artifact a database that only its owner reads and writes. Declare it before you publish the page. Leave the page private.

   ```json
   { "db": { "rules": [{ "path": "playlogs", "read": "owner", "write": "owner" }, { "path": "playgames", "read": "owner", "write": "owner" }] } }
   ```

3. Play. The page writes every five seconds if there is anything new, and once more when it goes into the background.
4. Fetch the sheets with the database tools and save them to a file. The time is UTC. `until` is when the last line of a sheet was written:

   ```text
   db_query  collection: playlogs   where: [{"field": "until", "op": ">", "value": "2026-01-31T18:00:00"}]
   ```

   Follow `nextCursor` until it is empty.
5. Read them:

   ```sh
   node scripts/read-log.ts sheets.txt --since 2026-01-31T18:20
   node scripts/read-log.ts sheets.txt --only die,log,fight,error
   ```

6. To play a fight again, fetch its saved game from the collection `playgames` (`where: {"game": "<the name in the log>"}`) and write it out. The Studio loads the file, and with the orders from the log (kind `order`) the same happens again, because the dice are in the save. `apps/studio/test/play-log.test.ts` shows how to run them:

   ```sh
   node scripts/read-log.ts games.txt --games /tmp/games
   ```

What a line can be:

| Kind | What it says |
|---|---|
| `now` | What the player is doing: walking, talking, fighting, goods, map. `page: level`, `wheel: orders` and the like: what is open. With these, `round by round` and `paused` time stands still |
| `order` | An order to the rules, of the player or the AI, as JSON |
| `note` | Another scene, a click on the road, a picture that stood still, somebody who wanted to walk round by round and had no way left |
| `console` | A warning or an error that the page told the console, such as a shader that the graphics chip refused, or how long the first picture of a face took. The same words at most three times |
| `die` | A die **when it is shown**. The line `log` with the same roll says when its result was told |
| `log` | A line of the combat log, with its sums |
| `fight`, `turn` | Begin and end, whose turn it is, and the life and square of everybody |
| `said`, `answer`, `bark` | Conversations and remarks |
| `question`, `refused`, `notice`, `banner` | What the screen asks and says |
| `error` | An error with its stack. A saved game follows it |
| `game` | A saved game was put aside, under this name |
| `pace` | Every 15 seconds: pictures a second, quality, size. `sound … behind`: how far the sound lies behind |
| `sound` | The browser was too late with its own sound. Holes that arise behind it, in the sound system, are not counted, so a missing line proves nothing. Every sound lies in an output with a buffer, `apps/studio/src/sound.ts`: a larger one closes holes and makes sounds later |

**To write down more:** whatever the rules do is there already. For something else, leave a line where it happens: `recorder.crumb('Lamp: on')`. For something that can be seen from outside, add it to `follow` in `apps/studio/src/play-log.ts`: compare it with what it was, and call `log.note(kind, text)` once when it has changed.

**For another place** than an artifact, write a `Keeper`: it takes a table, a name and a sheet, and answers `true`. `false` means that nobody keeps anything here, and then nothing more is gathered.

## Check

```sh
npx vitest run packages/blackbox apps/studio/test/play-log.test.ts apps/player/test/shell.test.ts
```

Then open the page, press New game, and look into **Options, About, Error reports**: it says that the log is being kept.

## Pitfalls

- `follow` runs after every change, also when the pointer moves. Compare first, and never go through everything again.
- Never write a key, an address or the name of a real person into a line.
- Sheets older than 30 days are deleted by the page itself.
- If a page hangs, the last five seconds are missing. The error report of the next start says where it hung.
