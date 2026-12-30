# Bring old saves up to date

Use this before you release a version of a game in which something has another name or is gone that a save knows: a state, a character, an item, a place, a scene.

## Files

| File | What you do there |
|---|---|
| `saves.ts` in the folder of the game | One step for each change, the oldest first |
| `game.yaml` | A higher `version` |

## Steps

1. Look whether a step is needed at all. New people, quests, items and scenes need none. A step is needed for:

   | What changed | Tool |
   |---|---|
   | An ID has another name | `rename('state.old', 'state.new')`. It goes through the whole save: the story, the bags, the scene |
   | The file of a scene has another name | `if (save.place === 'old') save.place = 'new'`, and the same for `to` in passages of other scenes. What was left behind there lies in `save.tale.story.world.left` under the old name |
   | A state of a character became one from them to somebody else (`owner: pair`) | Move the values, see below |
   | A scene in a save from before 2026-12-27 shall look as it does now | `save.scene = scene('first-scene')`, with the name of the file. Only those saves always carry their scene. Later ones carry `place`, and take the scene from its file by themselves, also where the player has made the hero. A fight that was saved goes on in the scene of its day, with the music and the weather of today, and the first save after it lets go of that |
   | Something else has to be different | Change the save itself |

2. Write the step at the **end** of the list:

   ```ts
   // saves.ts
   import type { SaveStep } from '@fukuro/game'

   export const saves: SaveStep[] = [
     // 0.2.0: the ferry became a bridge.
     (save, { rename }) => {
       rename('state.ferry-paid', 'state.toll-paid')
       return save
     },
     // 0.3.0: the gate has a second lamp.
     (save, { scene }) => {
       if (save.scene?.name === 'At the Gate') save.scene = scene('first-scene')
       return save
     },
   ]
   ```

   A state that went from a character to nobody in particular, and is now one towards the main hero:

   ```ts
   (save) => {
     const { values } = save.tale.story.story
     const main = save.tale.story.world.game.party[0].creature // the main hero
     for (const [owner, mine] of Object.entries<Record<string, unknown>>({ ...values })) {
       if (!('state.approval' in mine) || owner.includes('>')) continue
       values[`${owner}>${main}`] = { ...values[`${owner}>${main}`], 'state.approval': mine['state.approval'] }
       delete mine['state.approval']
     }
     return save
   },
   ```

   The steps a value stands on come by themselves.

   A save in the middle of a fight holds the story three times: `save.tale` is now, `save.tale.calm` is what "Back to before the fight" goes back to, and `save.tale.entry` is where "Fight again" begins. `rename` finds them all. A step that changes the story by hand goes through them, and leaves out those that are not there: `for (const holder of [save.tale, save.tale?.calm, save.tale?.entry])`.

3. Raise `version` in `game.yaml`.

A save remembers how many steps it has behind it. When it is loaded, it goes through the others, one after the other. Before a new version writes over a save for the first time, the player keeps a copy of the old one, and offers it beside the save.

## Check

```sh
pnpm check
pnpm play   # load a save of the old version: under "Load", "From a file"
```

It loads and says "The save was brought up to date for this version of the game." Without a save of the old version you have checked nothing: keep one of every release, `Save and load` writes it into a file.

## Pitfalls

- Never change, remove or reorder a step that was released. Only new ones at the end.
- From old to new only. A save of a newer version is refused, with a sentence that says so.
- A step gets the save as plain data and has to return it. If it throws, the save stays as it is, and the player reads what went wrong.
- `save.scene` is missing in most saves: write `save.scene?.name`.
- People, things and secrets that are new in the file of a scene are there after loading. They do not come by themselves when a step puts the new scene into the save: whoever stands there is part of the state of the rules. They are there in new games.
- Changes in the rules and in the engine bring their own steps. You need none for those.
