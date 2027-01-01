# Set the rules of the house

Use this to say once, for a whole game, how strict or mild it is: whether fights kill heroes, what a night gives back, how many come along, what merchants pay, how far one sees and hears. And when you add another such switch to the engine.

## Files

| File | What you do there |
|---|---|
| `game.yaml` | `settings:`, for all stories of the game and for scenes without one |
| `stories/<name>/settings.yaml` | Only what is different in this story |
| `scenes/<name>.yaml` | `rest`, `swap`, `mind-reading`, `show-places` and `interface-at-home`, for one place |
| `packages/story/src/schema.ts` | `SettingsSchema`: every switch, with its default |
| `packages/crpg/src/story.ts` | `runSettingsOf`: hands them to those who walk and fight |

## Steps

1. Write what differs from the default into `game.yaml`. [The reference](../authoring/story.md) lists every switch.

   ```yaml
   # game.yaml
   settings:
     falling: injured            # only the story lets heroes die
     enemies-falling: dies       # a beaten enemy is dead at once
     ended-turns: can-go-on      # back to a turn that was ended, until somebody else acts
     noticing: once-a-level      # one try at each level for everybody to see a hidden thing
     noticing-through-doors: false   # from inside of a house nobody notices what is hidden outside
     tries: once-a-level         # one try at each level for everybody at a lock or a trap
     first-aid: none             # only magic keeps the dying alive
     held: end                   # sleep and webs are over when the fight is
     rations: item.trail-ration  # everybody eats one in a night
     nights: { risk: 0.25 }      # one night in four, somebody comes, away from camps
     party-size: any             # everybody comes along
     who-talks: main             # the player's own hero speaks, whoever goes first
     who-rolls: best             # and whoever is best at it rolls
     steps-in: [{ id: steps-in~k3v8qa, text: "Your companion steps in to help." }] # what the narrator says then
     weapon-sets: 2              # every hero has two of them, 1 is none
     careful: false              # nobody goes around fire by themselves
     time-to-notice: 2.2         # enemies far away look for a moment before they are sure
     stop-for-enemies: true      # time stops once when a group of them comes in sight
     told-interface: at-home     # a look the story puts on shows only where it belongs, until somebody is mythic
     acts: { prologue: Prologue, war: The Long War } # the library sorts what was found to read by them
     coming-back: quiet          # nobody says the same twice in one conversation
     loot: { opens-after-a-fight: true } # what the beaten had shows by itself after a victory
     noise: { sneaking: 20 }     # the other distances stay as they are
     preparations: { open: true } # one press casts all lasting spells
   ```

2. Leave out the rest. The defaults are those of the rulebook and of the computer games that follow it: fights kill, sleep and webs run on, six come along, a night heals everything.
3. Is one story different? Say only that in its `settings.yaml`. The order is: scene, story, game, default. In groups such as `noise` and `trade` each line counts for itself. A scene can say `noise` too, for thick walls or a loud waterfall: `noise: { fight: 45 }`.
4. How hard fights are is said here too: `cleverness`, `enemy-rolls`, `damage-to-party` and others. [make-fights-easier-or-harder.md](make-fights-easier-or-harder.md) goes through them.
5. A new switch for all games: add it to `SettingsSchema`, with a comment that begins "For the game:" and a default as in the rulebook. If it is about walking or fighting, add it to `RunSettings` and `runSettingsOf` too. Then run `pnpm reference`.

## Check

- `pnpm check` finds nothing. A mistake in `game.yaml` is told with its name, such as `settings.night`.
- `npx vitest run packages/story/test/settings.test.ts apps/studio/test/other-game.test.ts` passes.

## Pitfalls

- `host`, `vocabulary`, `casts` and `priorities` belong to one story and cannot stand in `game.yaml`.
- Changed settings count at once, also in old saves. They are not part of a save.
- Never change a default without a line in every game that lives by the old one.
