# Say on whom a skill works

Use this when a skill needs something of its target: a second enemy beside them, feet on the ground, a wound. As soon as the player chooses a skill or looks at it in the bar, a ring around the feet of everybody it concerns says what it does to them. Skills, spells, songs and areas all speak the same language:

| Ring | What it says | Over the head |
|---|---|---|
| Full | It works on them for sure | `100%` or `✓` |
| Broken | It may work: a roll or a save decides | The chance, or `✓` if nobody can say |
| Thin, gray, with a stroke through it | It leaves them cold, though they are near enough | Why: `not undead`, `immune to fire`, `unhurt` |
| None | Out of reach, or not meant | Nothing. If there is nobody at all, why |

The color says whether the player wants it: green, or red with a `!` for friends in the fire and enemies who would be healed. The shape says the rest, so nobody needs to tell the colors apart. Both colors are `good` and `bad` of the look of the interface, so a game changes them there: [bring-your-own-look.md](bring-your-own-look.md).

You say the condition once. The rings, the words beside the pointer, the minds of enemies and the rules themselves ask the same place.

## Files

| File | What you do there |
|---|---|
| `content/actions/<name>.yaml`, `content/spells/<name>.yaml` | `target`: what every skill can say without code |
| `scripts/<name>.ts` | `refuses` and `lacks` of the script behind the skill |
| `packages/rules-data/src/handlers/actions.ts` | The same in a handler of the engine |

## Steps

1. Look at `target` first. `who`, `range`, `only`, `except` and `maxHitDice` need no code, and the rings follow from them, also the gray ones with their reason. Immunity does as well. So do charge, trip, disarm, bull rush and every attack.

2. It cannot be done to some at all? `refuses` gives the reason, or null. The rules turn the order down with it, so `run` does not ask again.

   <!-- from: apps/studio/test/other-game/scripts/storm-glove.ts -->
   ```ts
   refuses: (ctx, target) => (ctx.rule(target, 'flies') ? 'the storm finds no way into the air' : null),
   ```

3. It can be done, but only a part of it works? `lacks` says what is missing. They get no ring, and a press still does it. If the action takes the place of an attack, [as Cleave does](change-what-an-attack-does.md), it stays a plain attack against them. Let `run` use the same function as `lacks`, or the two will differ one day. Cleave asks `besides` in both:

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

   - A skill for a whole area shows it, and marks whom it works on in there: friends in the fire and enemies who would be healed are red. You do nothing for it.
   - An area around whoever does it, such as channeling, shows this as soon as the player looks at it in the bar. If it works on nobody, they say why: `not undead`, `unhurt`, `too far`.

5. Write the reason in a few small words without a full stop. When nobody fits, it stands over the heads, up to the first colon or comma.

6. How far it goes: a line on the ground shows how far a skill reaches, as soon as the player chooses it or looks at it in the bar. You do nothing for it: it follows from `target.range`, from the reach of the weapon, or from its range when it shoots or is thrown.

   - Inside the line lies every square where the rules let somebody be a target. Walls cut it off.
   - Whoever has to walk first sees the line around the place where the walk ends while they point at somebody.
   - There is no line if nothing on the map is too far away, for a cone or a line, for a charge, which shows its runs, and for what stays with whoever does it.
   - A script that sends something farther than `target.range` says would make the line lie. Write the range into `target`, with a formula if it grows: `"25 + 5 * floor(caster.level / 2)"`.
   - In code: `rangeSquares(w, { actor, action, casterLevel })` and `weaponSquares(w, actor, weapon, thrown)` in `packages/rules`. Any overlay draws it with `squares.range`, and a ring with `notes`: `{ text, fate, bad }`. `unmoved(w, { actor, action, casterLevel }, id)` says why it leaves somebody cold.

7. It works all around whoever does it, such as a song or a magic circle? Give the stance or the spell effect an `aura`. The picture follows from it, and you do nothing more:

   <!-- from: packages/rules-data/content/stances/song-against-sounds.yaml -->
   ```yaml
   aura: { feature: feature.deaf-to-spells, affects: everyone, self: true, radius: 30 }
   ```

   - In a fight, whoever looks at the skill in the bar sees a white line at `radius`, and everybody it reaches has a full ring. Enemies who have something of it because of `affects: everyone` have a red one. Friends near enough who have nothing of it are gray, with the reason if `when` says `not: { is: [...] }`. Nothing happens and no die falls for it.
   - As it begins, a ring of light runs to the edge, and whoever it reaches flashes.
   - While it goes on, looking at it in the bar, or pointing at whoever bears it, shows it again. For enemies there is only the ring at the beginning.
   - Without `radius` it goes over the whole map. Then there is no line, only the ones it reaches. Walls do not stop an aura.
   - It has to be on the one who uses it: `toggle`, or `apply` with `target: { kind: self }`. A spell cast on somebody else shows it with the ring, and later when pointed at. `affects: linked` and what somebody always has show nothing.
   - In code: `auraReach(state, content, who, feature, { seenBy })` in `packages/rules`, and the cue `wave`.

8. Too far away? In a fight the hero goes there first, if the turn has time for the walk and the skill. You do nothing for it: it follows from `target` and `cost`.

   - It works for blows, shots, throws, touches, spells at one or several, and areas. A cone or a line goes near enough to the enemy the player points at, and around friends if it can.
   - They go to the nearest square from which it works, and no step farther. A way on which nobody may strike comes first, for spells and shots also a square beside nobody. Through something bad only if there is no other way, and then the game asks.
   - Something in the way counts like too far: without a line of effect they go around the corner.
   - The walk before a skill or a shot wants a second press. The player switches that off with **Ask before walking into range** in the settings (`asksToWalk`), and then one press does both. If somebody may strike on the way, or it leads through harm the party knows of, such as fire or a found trap, it always wants the second press. That holds for a plain blow with a few steps before it too. While a turn is written into the score nobody asks for the walk, because it can be taken back. In code: `commander.asksToWalk`, and `commander.waitsForYes` has the words while it waits.
   - A skill for the whole turn leaves time for a 5-foot step and no more.
   - Between fights nobody walks for a spell by themselves. Blows do: the fight begins first.
   - The player sees the way, the square and the range from there beforehand. Chance and damage are those from there as well.
   - `refuses` is asked as if they stood there already, like `lacks`.
   - Somebody wants to be nearer than they have to be, such as for a bonus at short range? The rule `comes-within` says so in feet, [as the switch of Point-Blank Shot does](change-what-an-attack-does.md). It is only a wish: without the time, or if somebody may strike on the way, they shoot from where they stand.

9. Who may strike on the way: a red arrow from each of them to the place where they would, with their chance to hit. It is there for every walk, charge, shot and spell that lowers the guard, and you do nothing for it.

   - In code: `foreseenStrikes(state, commands, content)` in `packages/rules` gives `{ who, at, chance, reason }` for orders that follow one another. Nothing happens and no die falls. Any overlay draws them with `strikes: [{ from, to, text }]`.

## Check

```sh
pnpm check                                                                       # in a game
npx vitest run apps/studio/test/commander.test.ts apps/studio/test/walk-into-range.test.ts packages/rules-data/test/slice.test.ts packages/rules-data/test/auras.test.ts    # in the engine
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
- Skills for a whole area ask neither `refuses` nor `lacks`. Whoever is in it goes by `target`, and by what the damage or the healing does to them.
