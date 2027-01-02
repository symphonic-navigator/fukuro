# Show that a fight begins, goes on and ends

Use this to change what the player sees around a fight: the large word at its beginning, the red edge of the picture meanwhile, and the word at its end. Say it for the whole game, for one scene, by a script, or draw something of your own.

This happens by itself:

- Time stands still when a fight begins, and the player sees why: "Wolf has seen Mira", "Mira strikes first", "An ambush!", "No more talking". Below it how far away it was, and who is surprised. The camera shows both of them with a line between them, the squares spread over the ground from there, everybody steps onto theirs, and the initiative falls. Then the first one acts. Any press goes on at once, and players set for themselves how long it takes: with time to look, short, until they press, or not at all.
- Whoever attacks before the fight gives the order once: a shot, a blow, or a charge if only that reaches falls as their action in the surprise round. If enemies on their guard act first, or the way is dangerous or too far, the player decides anew. Spells and chosen skills, such as a trip, wait for the turn of their hero.
- A surprise is hard to miss. "Surprise!" stands in the picture, with who struck first below it. As long as the round lasts, a golden plate in the order of turns says that everybody has one action, a sign beside **End turn** says it too, the edge of the picture is gold instead of red, and those who have noticed nothing have a closed eye over their heads. If the party is the one surprised, it says "An ambush!", the plate is red, and so is the edge.
- The reason stays below the order of turns for the first round, and in the combat log.
- A fight that the story begins says "Combat", and whom it is against.
- The whole party is in the fight. Only a hero who is cut off from it, such as in another room, runs there without being told, and a message says so: no enemy near or in sight, no friend who fights in sight, and the nearest of them further away than one comes in a turn. Whoever has shot, struck or cast in this round or the last one counts as fighting, also if their target has fallen. A hero who has had one order in this fight never runs by themselves again. **Lead them myself** switches it off for everybody, and **Let them run** on again, also for those who have had orders.
- The edge of the picture is red as long as the fight lasts, but for a surprise of ours.
- "Victory" pops up at the end, or that the party got away. Nobody begins to talk before it is gone. After a defeat the game asks what to do. Other messages, such as experience and what the enemies have left behind, wait until these words are gone.
- When one of the party goes down, everything waits for a moment: large red words, a sound of its own, and the camera is there. Several who fall together share one moment. No line of yours is needed.
- An enemy who falls is named above the action bar, in gold, with whoever did it: "Mira has slain Dire Rat". That one of the party is dying or dead stands there too, pale and slow. Those who fall together share the words, and a boss has its own. `fallen: false` under `combat` leaves both out.
- A critical hit lands in slow motion, and the camera goes around it. `criticals: false` leaves it out: [stage-a-critical-hit.md](stage-a-critical-hit.md).
- A boss falls slowly, and its whole name stands in the picture: `boss: true` on the creature, see [build-a-boss.md](build-a-boss.md).
- The color of a word over a head says whether it is good for the party. Red numbers are ours, pale ones are theirs. A lost spell is called by its name.
- Words and dice never lie over each other. The words wait until the last roll has been read, 2.5 seconds at most after it lies, and go at once when a new die falls. This holds for the banner of a show, too.
- Won fights can be shown once more, with a page of records, if the game switches it on: [look-back-at-a-fight.md](look-back-at-a-fight.md).
- A click puts the large words away before their time, and so do Esc and B on the controller. Only those at the beginning that wait for the player go on with any press.
- The combat log keeps all of it.

## Files

| File | What you do there |
|---|---|
| `game.yaml` | `settings: { combat: … }` for all fights |
| `scenes/<name>.yaml` | `combat:` for the fights of one scene |
| `scripts/<name>.ts` | A script `at: 'combat'`, if it depends on the fight or on the story |
| `code/shows/<name>.ts` | `stage.edge()` and `stage.banner()` in a show, if it has to go with light, sound or music |
| `code/parts/banner.tsx` | The words drawn another way |

## Steps

1. Say what is different, and leave out the rest. An empty text shows nothing.

   ```yaml
   # game.yaml
   settings:
     combat: { begin: To arms, won: The day is ours, edge: "#1e5f8c", strength: 0.4 }
   ```

   `begin`, `surprise`, `won`, `fled` and `parted` are the words. `surprise` stands there instead of `begin` when enemies have noticed nothing. Words of your own under `begin` stand above the reason. `reason: false` leaves the reason out: only the words pop up, and nobody waits. `edge` is a color or `none`, `strength` goes from 0 to 1. A story can say it in its `settings.yaml`, too.
2. A scene has the same under `combat`, such as the last fight of a chapter: `combat: { begin: The Bell Ringer, edge: "#5a1e8c" }`.
3. If it depends on something, write a script. It runs in every fight of the game, nobody has to name it. It gives back only what it wants otherwise: `title`, `sub`, `edge`, `strength`.

   <!-- from: apps/studio/test/other-game/scripts/pressure.ts -->
   ```ts
   export const pressure = defineScript({
     name: 'pressure', at: 'combat', doc: 'The edge of the picture glows as soon as one of the crew is hurt badly.',
     params: {
       below: { kind: 'share', doc: 'Hurt badly means that less life than this is left', default: 0.5 },
       glow: { kind: 'color', doc: 'The color of hot iron', default: '#ff7a1a' },
     },
     run({ phase, game, params }) {
       if (phase === 'won' && game.state('state.gate-open') === true) return { sub: 'And the gate is open' }
       if (phase !== 'fight') return null
       return game.people.some((p) => p.mine && p.health < params.below) ? { edge: params.glow, strength: 0.9 } : null
     },
   })
   ```

   | Of the script | What it is |
   |---|---|
   | `phase` | `begin`, `fight` (all the time in between, only for the edge), `won`, `fled`, `parted` |
   | `game` | `people` with their `health`, `round`, `hour`, `scene`, and `state(id)` of the story |
   | `rounds` | How many the fight has taken |
   | `usual` | What it would be without this script |
   | `why` | Why there is a fight, or null: `how` (`noticed`, `strike`, `ambush`, `talk`, `story`), `by` and `whom` (ids in `people`), and the words `title`, `sub`, `line` |
   | `params` | What the game, the story or the scene gives it, with the defaults filled in |

   List it in `scripts/index.ts`: [write-a-script.md](write-a-script.md). What it is given stands under `scripts` in the same `combat`, by its name, for the whole game or for one scene. The scene changes only what it names:

   ```yaml
   combat: { begin: To the boiler, scripts: { pressure: { below: 0.3, glow: "#ff2010" } } }
   ```
4. For more than words and an edge, make [a show](add-a-show.md): `stage.on('fight', () => { stage.flash('#ff3010'); stage.sound('drums.mp3'); stage.banner('He wakes', { sub: 'Run' }) })`. Its banner takes the place of ours. If ours should not appear at all, set `begin: ""` in the scene. `stage.edge('#1e8c3a', 0.8)` comes above everything else, and `stage.edge(null)` gives it back.
5. To draw the words another way, copy the piece: `pnpm new part banner`. It gets `banner` with `kind` (`begin`, `won`, `fled`, `parted`, `show`, `fell` for one of the party, `boss`), `title`, `sub`, `line` (who is surprised) and `seconds`, or null, and the order `dismiss(id)`. With `stays` it is there until the first one acts. The order of turns with the initiative and the plate of the surprise round is the piece `turns`. To move or hide words and edge: `banner` and `edge` in [arrange-the-screen.md](arrange-the-screen.md).

## Check

```sh
pnpm check   # in the folder of the game
pnpm dev     # begin a fight, win it; then one that leads into a conversation
```

In the engine: `npx vitest run apps/studio/test/combat.test.ts apps/studio/test/meeting.test.ts apps/studio/test/other-game.test.ts`.

## Pitfalls

- The order is: show, scripts, scene, story, game, default.
- `fight` runs whenever something may have changed. Only look at `game`, and don't count anything there.
- Text over a colored edge has to stay readable. Try a `strength` over 0.7 on a bright scene.
- While the fight begins nobody can act and no order is taken. A show that begins with the fight runs meanwhile.
- Loading a game in the middle of a fight shows the edge, but no banner.
