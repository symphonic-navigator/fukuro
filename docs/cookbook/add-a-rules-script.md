# Add a script for the rules

Use this when a weapon, feat, spell or condition of your game does something that modifiers, actions and the [shared handlers](../authoring/reference.md) cannot say. It works like a handler of the engine, but it lies in your game.

## Files

| File | What you do there |
|---|---|
| `scripts/<name>.ts`, `scripts/index.ts` | The script: [write-a-script.md](write-a-script.md) |
| `content/**/*.yaml` | The feature, action or item that calls it |
| `docs/authoring/reference.md` | All moments, with what each one tells, and all handlers there are |
| `apps/studio/test/other-game.test.ts` | How to test one in a fight |

## Steps

1. Look through the handlers in the reference first. `extra-damage` and others take params and cover most ideas.

2. Something that happens at a moment: `at` is its name. The second argument is the event; what may be changed in it, the reference says. What a feature has to remember goes into `ctx.instance.state`.

   <!-- from: apps/studio/test/other-game/scripts/storm-glove.ts -->
   ```ts
   export const chargeTheGlove = defineScript({
     name: 'charge-the-glove', at: 'attack.hit', doc: 'Every blow stores one bolt.',
     params: { most: { kind: 'number', doc: 'So many bolts and no more.', default: 3 } },
     run(ctx) {
       const stored = Number(ctx.instance.state['stored'])
       if (stored < ctx.params.most) ctx.instance.state['stored'] = stored + 1
     },
   })
   ```

   Something that somebody *may* do at a moment, if the player wants: [add-a-reaction.md](add-a-reaction.md).

3. Something that somebody does on their turn: `at: 'action'`. `ctx.targets` are those it is aimed at, `ctx.failed` those whose save has failed. `ctx.refuse(why)` stops it, and nothing is spent.

   <!-- from: apps/studio/test/other-game/scripts/storm-glove.ts -->
   ```ts
   for (const target of ctx.targets) {
     const amount = ctx.roll(`${bolts}${ctx.params.die}`, ctx.self, 'the storm')
     ctx.damage({ target, source: ctx.self, parts: [{ amount, type: 'electricity', label: 'the storm' }], half: !ctx.failed.includes(target) })
   }
   ```

   Does it depend on the target whether it works? Then `refuses` and `lacks` say so beforehand: [say-on-whom-a-skill-works.md](say-on-whom-a-skill-works.md).

4. Call the first one in a feature. `as` says which role in the event belongs to whoever has it, `state` where its memory begins. `band: late` waits until nobody can turn the blow aside any more, and does nothing if somebody has.

   <!-- from: apps/studio/test/other-game/content/stored-storm.yaml -->
   ```yaml
   state: { stored: 0 }
   resources: { let-go: { max: 1, per: combat } }
   actions: [action.let-the-storm-go]
   on: { attack.hit: { as: attacker, band: late, handler: charge-the-glove, when: { using: this-item } } }
   ```

5. Call the second one in an action. `worth` tells enemies how good it is: they cannot look into a script.

   <!-- from: apps/studio/test/other-game/content/let-the-storm-go.yaml -->
   ```yaml
   handler: let-the-storm-go
   worth: 4
   ```

6. Params go beside the name: `handler: { name: charge-the-glove, params: { most: 5 } }`, in `on` as `params: { most: 5 }`.

## Check

```sh
pnpm check                                             # in a game
npx vitest run apps/studio/test/other-game.test.ts     # in the engine
```

Then fight with it in the Studio. The log names the feature.

## Pitfalls

- Dice only with `ctx.roll`. A die thrown another way falls differently when the command runs again.
- A moment runs for everybody who has the feature. `when: { using: this-item }` keeps a weapon from answering for another one.
- The same script runs while an enemy only thinks something through. So it changes nothing but what its context offers.
- If the moment you need does not exist, add a general one to the engine, never a line about your thing.
- Is it in the rulebook, and could other games use it? Then it is a handler of the engine: [the ladder](../authoring/README.md).
