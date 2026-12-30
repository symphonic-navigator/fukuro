# Add a quest

Use this when the player should have something to do that the journal remembers, with a beginning, an end, and an answer to every way it can go wrong. With clicks instead of YAML: [write-a-quest-in-the-studio.md](write-a-quest-in-the-studio.md).

## Files

| File | What you do there |
|---|---|
| any `.yaml` in the folder of the story, best a new one | The quest, what it needs, its playthroughs |
| the dialogues that belong to it | Options that start it and go on with it, see [add-a-dialogue.md](add-a-dialogue.md) |
| nothing in `packages/story/src` | |

A story is a folder with a `settings.yaml`. These recipes use `packages/story/examples/tavern`.

## Steps

1. Look at what is there, so that you use the same names.

   ```sh
   pnpm story list characters packages/story/examples/tavern    # also: states, items, places, quests, words, tags
   ```

2. Write the quest. Objectives ask **what was achieved, not how**, so whatever the player did before counts. `needs` names the people it cannot do without.

   <!-- story: tavern -->
   ```yaml
   id: quest.spare-mug
   summary: The regular wants a mug of his own, one that never runs dry.
   name: A Mug of One's Own
   needs: [{ character: character.witness, because: Nobody is left who wants the mug. }]
   stages:
     - id: find-a-mug
       journal: The regular dreams of a mug that never runs dry. They say one is sold at the market.
       objectives:
         - { id: have-mug, text: Find the mug, done: { obtained: item.bottomless-mug } }
     - id: give-it
       journal: You have the mug. The regular is waiting at the counter.
       objectives:
         - { id: gave-mug, text: Give it to him, where: character.witness, done: { option: give-mug, was: chosen } }
   outcomes:
     - { id: happy-regular, text: He has not put it down since. }
   ---
   id: dialogue.mug-talk
   summary: The regular talks about the mug of his dreams.
   voice: character.witness
   start: [{ to: dream }]
   nodes:
     - id: dream
       text: A mug that never runs dry. That would be something.
       options:
         - id: offer-to-look
           text: I'll keep an eye out.
           summary: The player promises to look for the mug.
           when: { quest: quest.spare-mug, is: unknown }
           unavailable: hide
           effects: [{ quest: quest.spare-mug, do: start }]
           to: hope
         - id: give-mug
           text: Look what I found.
           summary: The player gives the mug away.
           when: { all: [{ quest: quest.spare-mug, is: active }, { held: item.bottomless-mug }] }
           unavailable: hide
           effects: [{ take: item.bottomless-mug }]
           to: joy
         - { id: leave-dreamer, text: Dream on., leave: true }
     - { id: hope, text: "You would do that?", to: dream }
     - { id: joy, text: "It's still full. IT'S STILL FULL.", to: end }
   ```

   A character has one `dialogue:`, what talking to them starts. To put this conversation there, make it their dialogue, or add its options from outside: [change-a-dialogue-from-outside.md](change-a-dialogue-from-outside.md).

   <!-- story: tavern -->
   ```yaml
   id: contribution.mug-talk
   summary: Whoever talks to the regular hears about the mug.
   preflight: { on: talk, with: character.witness, redirect: dialogue.mug-talk }
   ```

   `where` puts a star on the map and lets a small arrow show the way: [show-a-map-to-the-player.md](show-a-map-to-the-player.md). Leave it out if the player shall search. A quest that belongs to a bigger one has `part-of`: [make-a-quest-of-parts.md](make-a-quest-of-parts.md).

3. Think about how it can become impossible. The item can be sold, unless it is `story: true`. That makes it a [quest item](make-a-quest-item.md) as well, with a mark in the bag. People can die: `needs` ends the quest with a reason, `otherwise: some-stage` goes on another way. Everything else is a lock-out: [close-a-quest.md](close-a-quest.md).

   <!-- story: tavern -->
   ```yaml
   id: item.bottomless-mug
   summary: A mug that never runs dry.
   name: Bottomless mug
   story: true
   sources: [{ where: at the market }]
   ```

4. Write at least three playthroughs: the plain way, one in an unusual order, one in which somebody dies.

   <!-- story: tavern -->
   ```yaml
   id: playthrough.mug-first
   summary: Whoever bought the mug before hearing of it can give it at once.
   do:
     - { get: item.bottomless-mug }
     - { talk: character.witness, choose: [offer-to-look, continue, give-mug] }
   expect: [{ quest: quest.spare-mug, outcome: happy-regular }]
   ---
   id: playthrough.no-more-regular
   summary: The dead have no use for a mug, and the journal says so.
   do:
     - { talk: character.witness, choose: [offer-to-look] }
     - { kill: character.witness }
   expect: [{ quest: quest.spare-mug, is: failed }]
   ```

5. `pnpm story stamp <folder>` gives every node, option, objective and stage its permanent ID, and corrects the references to them. Write names without `~` and let it do the rest.

## Check

```sh
pnpm story stamp <folder>
pnpm story check <folder>       # "✓ quest.spare-mug (…): proven, … situations", no errors
pnpm story play mug-first <folder>
```

`stuck` means: the quest is active, but can no longer be completed. The message shows the shortest way there, ready to be pasted into a playthrough. Mend the cause, keep the playthrough.

## Pitfalls

- An outcome with `status: failed` is an end, but no way out for the check: as long as a quest is active, completing it has to stay possible. So an item that the player may keep, and lie about, still is `story: true`.
- `obtained` is "ever had it", `held` is "has it now". Finding something is `obtained`. Handing it over needs `held`.
- The last objective is about the option that was chosen, not about the item being gone: it could be gone for other reasons.
- Without `start:` something has to start the quest: an option or a reaction with `{ quest: …, do: start }`.
- Quests have no `speaker`. Use `of: main` or `of: anyone`.
- Do not write states that repeat what the engine knows already. What was said, found, visited, and who died can all be asked for.
