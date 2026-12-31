# Say on whom a skill works

Use this when a skill needs something of its target: a second enemy beside them, feet on the ground, a wound. Whoever fits stands on green as soon as the player chooses the skill or looks at it in the bar. Everybody else says why not.

You say the condition once. The green squares, the words beside the pointer, the minds of enemies and the rules themselves ask the same place.

## Files

| File | What you do there |
|---|---|
| `content/actions/<name>.yaml`, `content/spells/<name>.yaml` | `target`: what every skill can say without code |
| `scripts/<name>.ts` | `refuses` and `lacks` of the script behind the skill |
| `packages/rules-data/src/handlers/actions.ts` | The same in a handler of the engine |

## Steps

1. Look at `target` first. `who`, `range`, `only`, `except` and `maxHitDice` need no code, and they turn green by themselves. So do charge, trip, disarm, bull rush and every attack.

2. It cannot be done to some at all? `refuses` gives the reason, or null. The rules turn the order down with it, so `run` does not ask again.

   <!-- from: apps/studio/test/other-game/scripts/storm-glove.ts -->
   ```ts
   refuses: (ctx, target) => (ctx.rule(target, 'flies') ? 'the storm finds no way into the air' : null),
   ```

3. It can be done, but only a part of it works? `lacks` says what is missing. They are not green, and a press still does it. Let `run` use the same function as `lacks`, or the two will differ one day. Cleave asks `besides` in both:

   <!-- from: packages/rules-data/src/handlers/actions.ts -->
   ```ts
   lacks: (ctx, first) => (besides(ctx, first).some((id) => sees(ctx, ctx.self, id)) ? null : 'nobody beside them to go on to'),
   ```

   To look around, a script of a game takes `sees`, `canReach`, `mainWeapon` and `space` from `@fukuro/game/scripts`.

4. Does your script always work on whoever it reaches, with no die and nobody who resists? Then say `certain: true` beside `run`, as `stabilize` does. The player sees 100% over their heads instead of a tick. Skills without a script need nothing: 100% follows from having neither `attack` nor `save`. Spell resistance, armor and concentration are taken off by themselves.

   <!-- from: packages/rules-data/src/handlers/spells.ts -->
   ```ts
   name: 'stabilize', certain: true, doc: 'Stops the dying from bleeding.',
   ```

   The card of the skill reads the same entry: how long it lasts, what it does, what is rolled. A script has to help it there, or the card keeps quiet or lies.

   - It leaves something behind? `lasts` says how long, beside `run`: a duration as in `apply`, or `{ rolled: '1d4' }` for so many rounds by dice, with `of: 'hours'` for hours. Only reads.

     <!-- from: packages/rules-data/src/handlers/control.ts -->
     ```ts
     lasts: ({ params }) => ({ rolled: params.rounds }),
     ```

   - It rolls? Then the action says so with `roll: Climb check`, in 40 letters at most.
   - What only a made save leaves, `apply` with `save: succeeded`, never counts as what the skill does.

5. Write the reason in a few small words without a full stop. When nobody fits, it stands over the heads, up to the first colon or comma.

6. How far it goes: a line on the ground shows how far a skill reaches, as soon as the player chooses it or looks at it in the bar. You do nothing for it: it follows from `target.range`, from the reach of the weapon, or from its range when it shoots or is thrown.

   - Inside the line lies every square where the rules let somebody be a target. Walls cut it off.
   - A skill that walks up first, such as Cleave, shows its line around the place where the walk ends while the player points at somebody.
   - There is no line if nothing on the map is too far away, for a cone or a line, for a charge, which shows its runs, and for what stays with whoever does it.
   - A script that sends something farther than `target.range` says would make the line lie. Write the range into `target`, with a formula if it grows: `"25 + 5 * floor(caster.level / 2)"`.
   - In code: `rangeSquares(w, { actor, action, casterLevel })` and `weaponSquares(w, actor, weapon, thrown)` in `packages/rules`. Any overlay draws it with `squares.range`.

## Check

```sh
pnpm check                                                                       # in a game
npx vitest run apps/studio/test/commander.test.ts packages/rules-data/test/slice.test.ts    # in the engine
```

A test asks `shortfall(w, { actor, action, casterLevel }, target)` for `lacks` and `targetProblem` with the same arguments for `refuses`. Then choose the skill in a fight in the Studio, with somebody who fits and somebody who does not.

## Pitfalls

- `certain` is a promise. A script that rolls, asks for a save or strikes with a weapon must not say it.
- `refuses` and `lacks` only read. They are asked again and again, for every target and also while enemies think. No dice, no changes.
- `ctx.targets` holds only the one who is asked about.
- For whoever has to walk up first, `lacks` is asked as if they stood there already. So go by where `ctx.self` stands, and it is right by itself.
- Do not give away what the hero cannot see: ask `sees(ctx, ctx.self, id)` before somebody counts.
- `refuses` is also asked without a fight, if the skill works there. There are no squares then: look at `ctx.state.encounter` first.
- Something that concerns only the one who uses it, such as an empty glove, is no matter of the target: `ctx.refuse(why)` in `run`.
- Skills aimed at the ground show their area instead of green squares.
