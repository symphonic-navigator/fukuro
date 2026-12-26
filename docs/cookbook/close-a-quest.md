# Close a quest when it is too late

Use this when time runs out, when something can be destroyed, or when `pnpm story check` says `stuck` or `silently-lost`.

## Files

| File | What you do there |
|---|---|
| the `.yaml` of the quest | `lock-outs`, or `needs` |
| a dialogue or journal text | The warning |

## Steps

1. Find out which case it is.

   | Case | Use |
   |---|---|
   | somebody is dead, gone for good or hostile | `needs: [{ character: …, because: … }]` |
   | the same, but the quest can go on without them | `needs: [{ character: …, otherwise: some-stage }]` |
   | an item could be lost | `story: true` on the item |
   | anything else | a lock-out |

2. A lock-out has a condition and a reason. An active quest then ends as failed. One that nobody took up yet is missed.

   <!-- story: tavern -->
   ```yaml
   id: quest.night-watch
   summary: Somebody should keep an eye on the barn before morning.
   name: Night Watch
   start: { state: state.barn-is-free }
   stages:
     - id: watch
       journal: The innkeeper lets you sleep in the barn. Have a look around before eight hours are over.
       objectives:
         - { id: look-around, text: Look around in the barn, done: { happened: entered, with: { place: place.barn } } }
   outcomes: [{ id: quiet-night, text: Nothing but goats. }]
   lock-outs:
     - id: nobody-to-ask
       when: { all: [{ quest: quest.night-watch, is: unknown }, { any: [{ fate: character.innkeeper, is: dead }, { hostile: character.innkeeper }, { option: ask-for-barn, was: chosen }] }, { state: state.barn-is-free, is: false }] }
       because: Nobody will let you sleep in the barn.
       warned: true
     - id: morning
       when: { since: { happened: quest, with: { quest: quest.night-watch, is: active } }, at-least: { hours: 8 } }
       because: It is morning.
       warned: true
   ---
   id: place.barn
   summary: The barn behind the tavern.
   name: Barn
   ---
   id: playthrough.overslept
   summary: Whoever sleeps through the night misses it, and the journal says why.
   cast: charming
   do:
     - { talk: character.innkeeper, choose: [ask-for-barn], rolls: [20] }
     - { wait: { hours: 8 } }
   expect: [{ quest: quest.night-watch, is: failed }]
   ---
   id: playthrough.barn-first
   summary: Whoever has been in the barn before has nothing left to do.
   cast: charming
   do:
     - { enter: place.barn }
     - { talk: character.innkeeper, choose: [ask-for-barn], rolls: [20] }
   expect: [{ quest: quest.night-watch, outcome: quiet-night }]
   ```

3. Tell the player beforehand, in the journal or in a line of a dialogue. Then write `warned: true`. Without it the validator reminds you.

## Check

```sh
pnpm story check <folder>     # no "stuck", no "silently-lost", no "no-warning"
```

## Pitfalls

- A quest that is completed in the same moment as its lock-out is completed. Success comes first.
- A deadline counts from an event (`since: { happened: … }`) or from a state of the kind `time`, set with `to: now`. If neither has happened yet, no time has passed.
- `since` looks at the **last** time the event happened. Name enough fields in `with:` that only the right one fits.
- Do not close a quest with `{ quest: …, do: fail }` in every place where it might go wrong. One lock-out sees them all.
