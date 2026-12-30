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
   id: quest.lost-goat
   summary: The goat has left the barn, and wolves come out at night.
   name: Goat at Large
   start: { happened: entered, with: { place: place.barn } }
   stages:
     - id: find-goat
       journal: The barn is open and the goat is gone. In eight hours it is dark, and there are wolves about.
       objectives:
         - { id: look-on-meadow, text: Find the goat, done: { happened: entered, with: { place: place.meadow } } }
   outcomes: [{ id: goat-is-safe, text: The goat has not even noticed that it was lost. }]
   lock-outs:
     - id: nightfall
       when: { since: { happened: quest, with: { quest: quest.lost-goat, is: active } }, at-least: { hours: 8 } }
       because: It is dark. Something howls, and nothing bleats.
       warned: true
   ---
   id: place.barn
   summary: The barn behind the tavern.
   name: Barn
   ---
   id: place.meadow
   summary: The meadow by the river, with the best grass.
   name: Meadow
   ---
   id: playthrough.goat-forgotten
   summary: Whoever lets eight hours pass has lost the goat, and the journal says why.
   do:
     - { enter: place.barn }
     - { wait: { hours: 8 } }
     - { enter: place.meadow }
   expect: [{ quest: quest.lost-goat, is: failed }]
   ---
   id: playthrough.meadow-first
   summary: Whoever has seen the goat on the meadow before knows where it is.
   do:
     - { enter: place.meadow }
     - { enter: place.barn }
   expect: [{ quest: quest.lost-goat, outcome: goat-is-safe }]
   ```

3. If something happens at that moment, such as somebody travelling on, add `effects` to the lock-out. They also work if nobody ever took up the quest.

   <!-- from: packages/story/examples/tavern/lucky-bell.yaml -->
   ```yaml
   because: The day is over. The tinker has travelled on without her bell.
   warned: true
   effects: [{ fate: character.tinker, becomes: departed }]
   ```

4. Tell the player beforehand, in the journal or in a line of a dialogue. Then write `warned: true`. Without it the validator reminds you.

5. If the party can bring it about by leaving a place, sleeping or parting with somebody, the game asks before by itself and names the quest. `warning:` gives it words of your own, `warning: false` makes it a surprise: [ask-before-a-step.md](ask-before-a-step.md).

## Check

```sh
pnpm story check <folder>     # no "stuck", no "silently-lost", no "no-warning"
```

If the check says `not-proven`: it tries every situation in which the quest can be, and `only sampled` means that there were too many, and that a trap could be left. The warning names what the quest depends on. Look for what does not belong there:

- A condition about another quest, state or item, on an option or a lock-out of this quest, multiplies its situations with those of the other. Ask for the one thing that matters.
- A contribution that removes, locks or replaces an option of this quest does the same with its `when:`. One that only adds lines or options does not.
- `happened:` without `with:` can come from everywhere.
- A number with a wide range counts every value. Put [steps](keep-a-value-between-two.md) on it and ask for those: then it counts only the steps, however many deeds move it.

If a quest stands at the end of a long story, it drags all of it along: who is with the party, what they have done before. Let its proof begin where the story before it ends:

```yaml
proof-begins-after: [playthrough.home-with-the-smith, playthrough.home-alone]
```

Name one playthrough for each state of the world that makes a difference to the quest. The check then tries everything from there on, and says so: `(scene, after playthrough.home-alone): proven`. Everything before it has to be proven by the quests before it. In the game this changes nothing.

If something waits for a state that nobody sets yet, because the way there is still being written, say `not-built-yet: true` on that state. The check then takes it to come some day, at any time, and counts what the playthroughs show (a step `{ given: state.x, is: true }` sets it). What it does not find in a short search is a note, not a warning. Take the line away as soon as something sets the state.

If the check says `waits-for-step`: the quest has begun, and it can only end on another step of a number, such as when somebody likes the hero. The player may have done everything that could lead there. Give another way, or a lock-out. A quest that is only for friends can ask for the step in `start:`.

## Pitfalls

- A quest that is completed in the same moment as its lock-out is completed. Success comes first.
- A deadline counts from an event (`since: { happened: … }`) or from a state of the kind `time`, set with `to: now`. If neither has happened yet, no time has passed.
- `since` looks at the **last** time the event happened. Name enough fields in `with:` that only the right one fits. A node that can be said again starts the time again. Count from one that is entered only once, or from the start of the quest as above. `packages/story/examples/tavern/lucky-bell.yaml` shows how.
- Do not close a quest with `{ quest: …, do: fail }` in every place where it might go wrong. One lock-out sees them all.
