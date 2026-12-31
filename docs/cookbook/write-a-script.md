# Write a script

Use this when a game has to decide something that no field in YAML can say: a weapon that remembers, a shop that watches the story, a line on a page. All scripts of a game lie in one folder, `scripts`, and all of them are made with `defineScript`.

## Files

| File | What you do there |
|---|---|
| `scripts/index.ts` in the folder of the game | Exports `scripts`, the list of all of them |
| `scripts/<name>.ts` | One file for each idea, with as many scripts as it needs |
| `package.json` | The link to `@fukuro/game`: [start-a-game.md](start-a-game.md) |
| `apps/studio/test/other-game/scripts` | A small example with every step: a glove that stores lightning |

## Steps

1. Choose when it runs. That is `at`:

   | `at` | When it runs | Who calls it | Recipe |
   |---|---|---|---|
   | A moment, such as `attack.hit`, or a list of moments | The rules reach that moment | `on:` of a feature | [add-a-rules-script.md](add-a-rules-script.md) |
   | A moment, and the script has an `offer` | Somebody could react to that moment | `handler:` of a reaction | [add-a-reaction.md](add-a-reaction.md) |
   | `action` | An action or a spell works | `handler:` of an action | [add-a-rules-script.md](add-a-rules-script.md) |
   | `fight` | An enemy thinks about its turn | `orders:` of a fight | [add-a-fight-script.md](add-a-fight-script.md) |
   | `options`, `reached`, `chosen`, `reaction`, `stock`, `preflight` | A dialogue, a reaction or a shop asks | `hooks:` in a story | [add-a-story-hook.md](add-a-story-hook.md) |
   | `music` | The scene looks for its music | `script:` in the music of a scene | [add-a-music-script.md](add-a-music-script.md) |
   | `combat` | A fight begins, goes on or ends, and the screen shows it | Nobody, it runs in every fight. `combat: { scripts: … }` gives it its params | [frame-a-fight.md](frame-a-fight.md) |
   | `night` | Somebody may come over the sleeping party | `comers:` of a territory or a scene | [say-how-dangerous-a-place-is.md](say-how-dangerous-a-place-is.md) |
   | `line` | A page shows a value | `script:` in `interface/lines.yaml` | [add-a-line-to-a-page.md](add-a-line-to-a-page.md) |

   Lightning, sounds and light decide nothing, so an ambient script is no kind of its own here. It is a show: [write-an-ambient-script.md](write-an-ambient-script.md).

2. Write it. This one lets a guard hear about a glove:

   <!-- from: apps/studio/test/other-game/scripts/gatekeeper.ts -->
   ```ts
   import { defineScript } from '@fukuro/game/scripts'

   export const showTheGlove = defineScript({
     name: 'show-the-glove', at: 'options', doc: 'Whoever has a glove can show it.', reads: ['item.storm-glove'],
     run({ game, offer }) {
       if (game.test({ held: 'item.storm-glove' })) offer({ key: 'glove', text: `Look at my ${game.name('item.storm-glove')}.`, leave: true })
     },
   })
   ```

3. List it.

   <!-- from: apps/studio/test/other-game/scripts/index.ts -->
   ```ts
   export const scripts = [chargeTheGlove, letTheStormGo, showTheGlove, dressForWork, hideInSteam, scald, pressure, blowOff, nightShift]
   ```

4. Ask for what may differ from use to use in `params`: `{ most: { kind: 'number', doc: 'So many bolts and no more.', default: 3 } }`. The Studio makes a control of each, with `from` and `to` a slider. All kinds: [give-a-script-parameters.md](give-a-script-parameters.md). Without a `default` it has to be given. Scripts for the rules and for stories also take a schema of zod.

5. Ask about the game with `ctx.game`. It only reads.

   | In scripts for the rules and for fights | What comes back |
   |---|---|
   | `test(condition)` | Any condition that stories have in YAML: `test({ state: 'state.gate-open' })`, `test({ fact: 'level', 'at-least': 4 })` |
   | `state(id, of?, toward?)`, `steps(id, of?, toward?)` | A state of the story, and the steps a number stands on |
   | `fact(name, who?)` | Level, class, money and so on. Without `who` it is about the main character |
   | `quest(id)`, `fate(who)` | How a quest or a person stands |
   | `happened(event, fields?)` | What the log of the story remembers: `happened('gained', { item: 'item.key' }).length` |
   | `count(item)`, `things(container?)` | How many of something the party has; what lies in the bag, in a chest or in the stash |
   | `time` | `{ seconds, day, hour }` since the game began |
   | `scene`, `party`, `name(id)` | Where they are, who is with them, what players read |
   | `look(label, w => …)` | Anything else in the rules, as a copy |

   In scripts for a story, `game` has `test`, `state`, `held` and `name`, because everything they ask has to be proven. Scripts for music and lines get what their recipes say.

## Check

```sh
pnpm check       # in a game: names, params, forbidden things, playthroughs
npx vitest run apps/studio/test/other-game.test.ts packages/game/test/scripts.test.ts    # in the engine
```

A name that content uses and that is not there is reported with the file: `action.let-go → handler: there is no handler "let-the-storm-go"`.

## Pitfalls

- The same game has to give the same answer, because commands run again when a question is answered. No `Math.random()`, no clock, no network, no storage, and nothing kept in variables outside. The check finds the first four; nobody finds the last one.
- Scripts run in the page, in the worker with the minds of the enemies, and in Node. React and three.js belong into `code`.
- The rules are as they are now. The story is as it was before this command: what the same step has just changed is not seen until the next one.
- There may be no story, as in a simulated fight. Then every condition is false and every state is `null`.
- A script changes the rules only by what its context offers, such as `ctx.damage`, and a story only by `ctx.effect`. Rules and story cannot be changed in one script yet.
- Not there yet: scripts that run by themselves every round, when a rest begins, or in a window of their own. `at: 'world'`, `'rest'` and `'window'` are refused.
- A script with the name of one from the engine replaces it, for everything that uses it. A mod gives new ones its own name: `brass-charge`.
- The files `hooks.ts` of a story, `music/scripts.ts`, and `fights` and `lines` in `code/index.ts` go on working. New things go into `scripts`.
