# Let players look back at a fight

Use this to show a won fight once more: a short film of its best moments, and then a page with who dealt and received the most damage, critical hits and more. Switch it on, choose when it comes by itself, draw the page another way, or add a record or a kind of moment.

A game that says nothing about it has none of this. Once it is on, this happens by itself:

- After "Victory" the best moments of the fight come again, four at most, about fifteen seconds. The figures, the place and the movements are those of the fight. Blows land in slow motion, with the camera close to them. One press skips it.
- Then the page: the records, a table of everybody with the enemies too, and what was left behind. One press takes all of it and goes on, so there is no second window. Every record plays its deed again. **Whole fight** plays everything.
- With `bosses` this comes by itself only when a boss has fallen. After every other fight a small sign stands at the edge of the road, "Look back at the fight". It goes by itself after twelve seconds of play. ×, Esc or B puts it away at once, a click, Shift+F or Y opens the page. The window with what was left behind has a quiet button, too.
- Time stands still meanwhile. Nothing of it is saved, and nothing in the game changes.
- Players choose in the options: as the game has it, after every fight, only when they ask for it, or never. Whoever wants reduced motion gets only the sign, no slow motion, and a camera that stays as it was.

## Files

| File | What you do there |
|---|---|
| `game.yaml`, `settings.yaml` of a story, or `combat:` of a scene | Switch it on, and say when it comes by itself |
| `code/parts/replay.tsx` | The page drawn another way |
| `apps/studio/src/game/moments.ts` (engine) | What is worth seeing again, and what it is called |
| `apps/studio/src/game/records.ts` (engine) | What is counted, and the records |
| `apps/studio/src/game/replay.ts` (engine) | The film: how long, how close, what is slowed down |

## Steps

1. Switch it on:

   ```yaml
   # game.yaml
   settings:
     combat: { replay: bosses }
   ```

   | `replay` | After a won fight |
   |---|---|
   | `off` | Nothing. This is the default |
   | `bosses` | Film and page by themselves if a boss has fallen, otherwise the small sign |
   | `asked` | Always only the small sign |
   | `always` | Film and page by themselves after every fight |

   A scene says it for its own fights: `combat: { replay: always }` for the last one of a chapter, `combat: { replay: off }` for a fight nobody should linger on. Who is a boss: `boss: true` on the creature, [build-a-boss.md](build-a-boss.md).
2. To draw the page another way, copy it: `pnpm new part replay`. What it is given stands in [replace-a-page.md](replace-a-page.md). The film is not part of it.
3. Another record, in the engine: count it in `deedsOf`, from the events of the rules, and give it a line in `recordsOf` with `add(kind, name, count, value, note, beat)`. `beat` is the deed that shows it. Nobody gets a record with 0. Its picture goes into `SYMBOLS` in `apps/studio/src/parts/replay.tsx`.
4. Another kind of moment, in the engine: give it weight and a title in `momentsOf`. The heaviest four make the film, in the order in which they happened. Whoever of the party has done something is in it, as long as there is room.

## Check

```sh
pnpm check   # in the folder of the game
pnpm dev     # win a fight against a boss, and then a small one
```

In the engine: `npx vitest run apps/studio/test/replay.test.ts`.

## Pitfalls

- Only what has happened since the game was loaded can be shown. After loading in the middle of a fight the page counts from there.
- It needs a story, and a fight that was won. A fight in the Studio without a story has none, nor has one that ended with an escape or with words.
- The film shows `steps` from `cuesFor`. A new event of the rules that has no cue in `apps/studio/src/game/cues.ts` is not seen in it.
- Every fight offers the sign. Do not choose `always` for a game with many small fights.
