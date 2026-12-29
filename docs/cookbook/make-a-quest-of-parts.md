# Make a quest of several smaller ones

Use this when a big quest has parts that are open at the same time, one after the other, or that may fail without ending the whole. And when a quest shall get another name once the player knows more.

## Files

| File | What you do there |
|---|---|
| `stories/<name>/*.yaml` | The main quest, and each part as a quest of its own with `part-of` |

## Steps

1. Write each part as a quest: [add-a-quest.md](add-a-quest.md). `part-of` names the main quest. A part begins when its `start` is met, and never before the main quest has begun. The journal lists the parts in the order in which you write them in one file, and the first open goal is the one the player is led to. Several files come in the order of their names.

   <!-- story: tavern -->
   ```yaml
   id: quest.quiet-evening
   summary: It is far too quiet in the tavern, and the player finds out why.
   name: A Quiet Evening
   # The first one whose condition is met. Without any, the one above.
   names:
     - { name: The Thirsty Tavern, when: { quest: quest.look-around, is: completed } }
   main: true
   start: { all: [] }
   stages:
     - id: what-is-it
       journal: It is quiet in here. Too quiet for a tavern.
       objectives:
         - { id: find-out, text: Find out why, done: { quest: quest.look-around, is: completed } }
     - id: down-there
       journal: The well behind the house has run dry, and something in it is snoring.
       objectives:
         - { id: climb-down, text: Climb into the well, done: { happened: entered, with: { place: place.well-shaft } } }
   outcomes: [{ id: found, text: It was only the cook. }]
   ---
   id: quest.look-around
   summary: The player has a look behind the house.
   name: Look Around
   part-of: quest.quiet-evening
   start: { quest: quest.quiet-evening, is: active }
   stages:
     - id: outside
       journal: Something is not as it was behind the house.
       objectives:
         - { id: look, text: Go behind the house, done: { happened: entered, with: { place: place.back-yard } } }
   outcomes: [{ id: seen, text: The well is dry. }]
   ---
   id: place.back-yard
   summary: Behind the tavern, with the well.
   name: Back yard
   ---
   id: place.well-shaft
   summary: Down in the dry well.
   name: Well
   ---
   id: playthrough.quiet-evening
   summary: Whoever looks around knows what the evening is called.
   do: [{ enter: place.back-yard }]
   expect: [{ quest: quest.look-around, is: completed }, { happened: renamed, with: { quest: quest.quiet-evening } }, { quest: quest.quiet-evening, is: active }]
   ```

2. Let the main quest wait for its parts where it needs them: `done: { quest: quest.look-around, is: completed }`. A part it does not wait for may fail, and the main quest goes on.

3. One part that takes the place of another starts when that one is over: `start: { quest: quest.first-part, is: completed }`.

4. `names` give it another name as soon as a condition is met. The journal says "Until now: …" beside it, so that the player knows it again. `renamed` is an event that reactions can wait for.

5. A part may fail while the rest goes on. Say with a [lock-out](close-a-quest.md) when, and what the journal says then. If leaving a place does it, the game warns before: [ask-before-a-step.md](ask-before-a-step.md).

## Check

```sh
pnpm story stamp stories/<name> && pnpm story check stories/<name>
npx vitest run packages/story/test/parts.test.ts
```

In the game, the journal (J) lists the parts below their main quest, and its page has a section for each of them. In the Studio, **Quests** has fields for both.

## Pitfalls

- When the main quest is over, the parts that are still open are over, too, and those not begun never begin.
- A main quest that needs a part which can fail gets stuck. Give the stage another way: `{ quest: …, is: [completed, failed] }`.
- A quest that already waits for a condition of its parts does not need the same objectives again.
- The permanent ID belongs to the quest, not to its name. Change `name` whenever you like.
