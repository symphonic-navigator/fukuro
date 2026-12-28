# Add a reaction

Use this for whatever somebody may do outside of their own turn, and only if they want to: counter a spell, parry, hold a shield before a friend, open a valve. Also to change what a reaction of the engine costs, to set how it begins, or to leave it out.

A reaction is content. The rules find everybody who could do it, ask once for the whole party with chance and price, take the price, and let enemies choose for themselves. The window, the page where players set "never, ask, always", saves and the log need nothing from you.

## Files

| File | What you do there |
|---|---|
| `content/reactions/<name>.yaml` | The reaction. `pnpm new reaction "Name"` writes one |
| `content/feats/<name>.yaml` or any other feature | `reactions: [reaction.<name>]` gives it to whoever has the feature |
| `scripts/<name>.ts` | Only if no [handler for reactions](../authoring/reference.md#handlers-for-reactions) does what you want |
| `packages/rules/src/news.ts` | Only for a moment nobody has reacted to yet: what the window tells about it |

## Steps

1. Is there one already that is nearly right? Then [change it](change-what-the-engine-brings.md). By the rulebook a counterspell has to be readied. This is all it takes to have it at any time:

   <!-- from: content/reactions/counterspell.yaml -->
   ```yaml
   change: reaction.counterspell
   cost: immediate
   ```

   `start: always` or `start: never` says how it begins, until the player sets it. `without: [reaction.counterspell]` in `game.yaml` leaves it out.

2. Write your own.

   <!-- from: packages/rules-data/content/reactions/saving-shield.yaml -->
   ```yaml
   cue: A blow would hit the friend beside you
   verb: Raise the shield
   on: attack.hit
   as: ally of target
   when: { wearing: shield }
   cost: immediate
   handler: cover-ally
   params: { bonus: 2, type: shield, feet: 5 }
   ```

   | Field | What it says |
   |---|---|
   | `on` | The moment it answers, from the [reference](../authoring/reference.md#moments) |
   | `as` | Who may: a role of the moment (`target`), `ally of target`, `enemy of caster`, `anyone`. Without it: the first role |
   | `cost` | `immediate`: the next swift action. `opportunity`: one of the attacks of opportunity. `readied`: it was waited for in one's own turn. `free` |
   | `uses` | A resource that one use costs. The feature that gives the reaction has it under `resources` |
   | `price` | What it takes beside that, in words: "The spell you spend" |
   | `cue`, `verb`, `text` | When it is possible, for the page. What the button says. What it does |
   | `everyone: true` | Everybody can do it, without a feature |
   | `limit` | From when on it is worth it, for the player to turn: a name, the steps, where it starts |

3. Give it to somebody: `reactions:` in a feature.

   <!-- from: apps/studio/test/other-game/content/steam-valve.yaml -->
   ```yaml
   resources: { valve: { max: 2, per: combat } }
   reactions: [reaction.steam-valve]
   ```

4. No handler fits? Write a script with two halves. `offer` says what could be done and changes nothing: no dice, no damage. `null` means that it cannot help, and nobody is asked. `run` does it, once it is paid.

   <!-- from: apps/studio/test/other-game/scripts/steam-valve.ts -->
   ```ts
   export const hideInSteam = defineScript({
     name: 'hide-in-steam', at: 'attack.hit', doc: 'A cloud of steam in which a blow may miss.',
     params: { goal: { kind: 'number', doc: 'What a d20 has to reach.', default: 11 } },
     offer: (ctx, blow) => (blow.negated ? null : { good: 'The blow misses', roll: { goal: ctx.params.goal, bonus: ctx.mod(ctx.self, 'dex'), one: false, twenty: false } }),
   ```

   | In an offer | What it is |
   |---|---|
   | `good` | What comes of it if it works, in one sentence without a full stop |
   | `roll` or `chance` | The d20 that decides, or percent. The window shows it. Without either it says that nobody can tell |
   | `price` | What it takes beside the cost, if that depends on the moment |
   | `way`, `name` | If there are several ways at once, such as one for each spell: a list of offers, each with its own `way` |
   | `weight` | What `limit` is measured against |
   | `worth` | For enemies: they take what is worth most, times its chance. 0 or less: never |

5. In the engine it is `defineReaction` in `packages/rules-data/src/handlers/reactions.ts`, with the same two halves. `notice` comes before the question, for dice such as recognising a spell. Then `pnpm reference`.

6. A new moment to react to: the window says what happens only for the moments in `TELLERS` of `packages/rules/src/news.ts`. For any other it shows the `cue` of the reaction. Add a teller there: who is the cause, what will happen, to whom. It may say only what the side that is asked can know.

## Check

```sh
pnpm check                                             # in a game
npx vitest run packages/rules-data/test/reactions.test.ts apps/studio/test/other-game.test.ts    # in the engine
```

Then fight in the Studio. **Dice** (F4) lets the blow hit. The question comes, the chance is right, and "Let it happen" costs nothing. Set it to "always" on the page behind the hero: it happens by itself.

## Pitfalls

- When the question is answered, the command runs again from the start with the same dice. Keep nothing outside the state.
- What a blow does beside its damage, such as poison, must not happen before the shield is raised. Listen to `damage.dealt`, or write `band: late`: those listeners come after the reactions, and not at all if the blow came to nothing.
- Ask only when it helps. A shield that could not turn the blow is no question. Every question stops the fight.
- Before their first turn nobody has an immediate action. In a test go to round 2.
- `offer` is called for enemies too, and while they think. It must be fast, and it must not tell the player anything they cannot know.
- One creature tries one reaction at each moment. "Let it happen" counts for all who were asked.
- The settings of the player belong to the save. If you rename a reaction: [bring-old-saves-up-to-date.md](bring-old-saves-up-to-date.md).
