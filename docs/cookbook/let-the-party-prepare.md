# Let the party get ready with one press

Use this when the party should cast its lasting spells on everybody at once, by a plan the player makes once: armor for the day, blessings before a fight, the best for a boss. Also when a spell of yours should turn up there, or should not.

It is off. A game switches it on, or its story gives it to the player. One part of it is there in every game: little blessings that cost nothing are switched on once and stay on. See the last step.

## Files

| File | What you do there |
|---|---|
| `game.yaml` | `settings: { preparations: … }`: whether the game has it, and how it works |
| `stories/<name>/…` | The effect `set-preparations`, if the player has to earn it |
| `content/…` | Nothing. Spells and abilities are found by what they do |
| `packages/crpg/src/preparing.ts` | The rules: what lasts, who can cast it, what it is worth, the suggestion |
| `packages/crpg/src/upkeep.ts` | What stays on: renews it on the road, makes it fresh for a fight |
| `apps/studio/src/story/ready.ts` | Doing it on the road, taking it back, the morning, switching blessings |
| `apps/studio/src/parts/preparations.tsx`, `ready.tsx` | The plan and the small card. A game can [replace both](replace-a-page.md) |

## Steps

1. Switch it on for the whole game:

   <!-- from: game.yaml -->
   ```yaml
   settings:
     preparations: { open: true, begins-with: [action.mage-armor] }
   ```

   | Field | Default | What it says |
   |---|---|---|
   | `open` | `false` | The player has it from the beginning |
   | `takes-time` | `true` | The rounds it takes go by. Everybody casts at the same time, one spell a round |
   | `after-a-night` | `true` | The player may let the part for the day be done by itself in the morning |
   | `until-night` | `false` | What somebody casts on the road and lasts for minutes a level or longer holds until the next night. The rulebook does not know this |
   | `all-the-time` | `true` | What costs nothing stays on once it is switched on. Works without `open` too. `false`: it is cast once and runs out, and stands in the other parts of the plan |
   | `begins-with` | `[]` | What is in the plan before the player has changed it: a list of IDs of abilities, each on whom it helps, as long as somebody can cast it. `suggestion`: everything that helps. The player makes the rest, or presses Suggest |

2. Or leave `open` out and let the story give it, when somebody teaches the party, or a book is found:

   ```yaml
   effects: [{ do: set-preparations, with: { open: true } }]
   ```

   `open: false` takes it away again. What the story says counts more than `game.yaml`, and it is saved.

3. A spell or an ability needs nothing. It is in the plan if somebody of the party has it, it is meant for oneself or for friends, it works [on the road](let-heroes-use-abilities-on-the-road.md), and it leaves something behind that lasts longer than a round. The rules find that out by doing it once on a copy, so scripts work too. An ability with `uses` is counted by them:

   <!-- from: apps/studio/test/other-game/content/oil-the-joints.yaml -->
   ```yaml
   apply: [{ feature: feature.oiled-joints, duration: { minutes: "60" } }]
   uses: oil
   ```

4. Where it stands follows from how long it lasts. The player can move it.

   | Part | What is in it by itself |
   |---|---|
   | All the time | What never runs out: cantrips, and abilities without `uses`. No lights |
   | For the day | An hour or longer |
   | Before a fight | Everything in between |
   | For the worst | A round for each level |

   Each part does what is missing of those before it too, except "All the time", which needs nobody to press anything. What still has a quarter of its time is left alone.

5. The numbers come from `modifiers`. Two bonuses of the same type do not add up, so the page says "in vain" by itself. An effect without numbers "helps in its own way" and is never called vain.

   What a caster can keep on one creature at a time, such as Light, is a choice of one: the line says "1 at a time", and picking another hero moves it. With two casters it is "2 at a time". Nothing has to be said for that: the board casts it twice and looks whether the first one still has it. The handler `only-the-newest` makes such an effect. It is never kept up "all the time".

6. To keep something of yours out of it: `duration: combat`, or make it a stance with `toggle`. Both wait for a fight or are switched by hand.

7. In code, from a scene to a party that is ready:

   ```ts
   const board = prepBoard(world, deps)          // what there is: spells, who has them, how many are left
   const plan = suggestedPlan(board)             // or the plan of the player: world.preparations.plan
   const done = prepareParty(world, deps, plan, 'fight')   // world, rounds, casts, misses, took
   ```

8. What the player does then:

   - The sign beside the orders says how the party stands and which button opens the card. A hint explains it once: `get-ready` in `packages/game/src/hints.ts`, and a game can [say it anew](tell-something-once.md).
   - Hold Y, or press Space: the card. It says how each part stands, what would be cast, and what it does to the armor class. A does it. Y opens the plan.
   - The plan: a line for each spell, a column for each hero. A puts somebody in or takes them out, X everybody it helps (or nobody, where only one can have it), X held makes a suggestion. LT and RT choose who casts it, the right stick moves it to another part, View or Z takes a change back.
   - The pill beside a spell says what it costs: "Level 1" with a dot for each one that is prepared, "Level 2, 3 of 5 shared" where all spells of a level use the same slots, "Cantrip" for what never runs out.
   - Until somebody takes a step, all of it can be taken back: Z, or the button on the card.

9. What stays on:

   | Where | What the player does |
   |---|---|
   | The bar, on the road | Take a little blessing, or "All little blessings", and click a hero: on. Once more: off. "For everybody" beside it (Enter) is for all of them, also for whoever joins later. On a controller the light is on it first, so A means everybody; the stick or a trigger goes to one hero, and then A means them and Y everybody. Beside the question stands for whom it is on |
   | The page Preparations | "All the time": a switch for each hero, the name of the spell for everybody, and one switch for all of it |

   How it goes on from there, in `keepUp`:

   - **On the road** it is renewed once a round, when half of its time or five rounds are left, and after a roll in a conversation that has used it up. No message, no movement, no time.
   - **A fight** begins with all of it fresh. What the first look at the enemies uses up is put back. In the fight nothing is renewed: casting it again costs an action. Afterwards it goes on by itself.
   - **It rests** while nobody who can cast it is on their feet, close enough and along. The switch stays on.
   - In front of somebody who minds magic nothing is renewed.
   - On the portraits all of them are one sign on the road. In a fight each has its own, with its time.

   Your own cantrip or ability is part of it without a line of code: it helps, it lasts longer than a round, and it has no `uses`. `begins-with: [action.guidance]` switches one on from the start. A script or a tool can switch it as well:

   ```ts
   world.preparations.plan = { 'action.guidance': { on: ['*'], by: null, when: null } }   // '*': everybody
   ```

## Check

```sh
npx vitest run packages/crpg/test/preparing.test.ts packages/crpg/test/upkeep.test.ts apps/studio/test/ready.test.ts apps/studio/test/other-game.test.ts
pnpm dev     # open a scene with a cleric or a wizard, press Play, then Space
```

- The card names the spell, and afterwards its symbol is on the portraits.
- Without `open` there is no sign beside the orders, Space does nothing, and the page has only "All the time". With `all-the-time: false` as well there is no page. The same goes for a party in which nobody has anything to prepare: a fighter alone never hears of it.

## Pitfalls

- An ability without `uses` that is strong stays on for the whole game. Give it `uses`, or `duration: combat`.
- Every spell is really cast: it uses its slot, armor can spoil it, somebody who stands too far away is left out. The card says so afterwards, with the reason.
- The plan keeps the IDs of actions and of heroes. Never use an ID again for something else.
- What nobody has prepared today stays in the plan, grey: it is there again tomorrow.
- Nothing here asks the player for a choice. A spell that asks takes "no" or the first answer.
- As long as the player has changed nothing, the plan follows the party: a new companion is in it at once. Afterwards it stays as it is, and so does a suggestion somebody has asked for.
- The suggestion spends at most half of the slots that are shared, and leaves out what has a price, such as a smaller armor class. Before a fight it also leaves out what helps skills alone, such as Enhanced Diplomacy.
- `interface/layout.yaml` hides the sign with `ready: { hide: true }`. The card still opens.
