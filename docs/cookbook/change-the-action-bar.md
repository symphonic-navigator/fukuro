# Change the action bar, or say who is a sensible target

Use this when a new kind of skill should lie well on the bar a hero begins with, when a deed of your own should work from the bar, or when a creature suffers from something that helps others, or the other way round.

The bar has twelve places in one row. In a place lies a skill, or a group of up to twelve. A group shows what was used last, and that is where it opens. Groups lie in no other groups. The player changes all of it in the book, on the page **Skills**.

## Files

| File | What you do there |
|---|---|
| `packages/crpg/src/bar.ts` | The bar as plain data: `defaultBar`, joining, taking out, walking. No screen, no clock |
| `packages/crpg/src/kit.ts` | `Shortcut`: what can lie on a bar at all. `kit` lists what a hero has |
| `apps/studio/src/game/desk.ts` | The light, the hand, undo, "the last one again" |
| `apps/studio/src/game/commander.ts` | `targets` (who is offered), `reachable` (whom the free pointer reaches), `aimsFirst`, `tryOut` (the dry run) |
| `apps/studio/src/pad/pilot.ts` | What the controller does with it: `#skills`, `#bar`, `#changing`, `#table` |
| `packages/rules-data/content/monster-abilities/<name>.yaml` | What a creature suffers from, and what heals it. In a game: `content` |

## Steps

**A creature that is healed by what harms others**

Nobody marks spells as "for the undead". The effect has a type, the creature has a rule for it, and everything else follows: who is offered as a target, where aiming begins, what the card says, what the simple AI does. Give the rule to the kind of creature once, and all of them have it.

| Rule | What it does |
|---|---|
| `heals-from-negative` | Negative energy heals, positive energy hurts. A healing spell then offers this enemy as a target |
| `heals-from.<type>` | Damage of this type heals: one hit point for so many points. `1` in full, `3` a third |
| `immune.<type or tag>` | It does nothing, and the creature is not offered |

```yaml
id: feature.born-in-embers
name: Born in Embers
text: Fire heals it, one hit point for every three.
kind: monster-ability
rules: [{ rule: heals-from.fire, set: 3 }]
```

A creature that gets stronger when it is struck is a feature with a handler on `damage.dealt`; see [the hooks](../authoring/reference.md). It stays a target, because it is still hurt.

In code, `outcomeFor(w, actor, action, target)` tells whether an action harms, helps or does nothing, and why. Ask it. Do not write a list of your own.

**Something to switch on and off**

An action with `toggle: feature.x` is a stance: it costs nothing and lies on the bar with a small switch in its corner. A short press takes it up until the next turn of the hero. Held, it is locked and stays on until somebody switches it off. You write nothing for that. Between fights there are no rounds, so there every stance stays on.

In code that is `lasts: 'round'` or `'locked'` on the command `use`. Without it the command only switches, and what it switches on stays on. `Desk.canLock` and `Desk.lock` are what the buttons ask.

**A new kind of deed on the bar**

1. Add it to `ShortcutSchema`, and to `keyOf` and `kit` in `kit.ts`. Saves carry shortcuts, so a kind that was released stays readable.
2. Say in `Commander.aims` whether it has to be aimed, and in `#armedFor` what is armed then. From here on the bar, the keys, the mouse and the controller can use it.
3. If it throws a die, let `hint()` give `coats` and `chance`. The dry run in the bar is the same hint, so it needs nothing of its own.
4. If heroes should begin with it on the bar, give it its place in `defaultBar`. What finds no place goes to its own kind, into a group.

## Check

```sh
npx vitest run packages/crpg/test/bar.test.ts apps/studio/test/desk.test.ts apps/studio/test/commander.test.ts
pnpm dev     # open burning-hall, press Play
```

- Point at an enemy, press X: the card beside the bar shows the painted die against this enemy, also if they are still too far away.
- Use something out of a group twice. The second time it lies in front.
- Press Fight Defensively: the knob goes to the right, and after the next turn has begun it is off. Hold it: a lock, and it stays.
- Hold Y in the bar: a ring closes, then the turn is over. Let go before that and the bar can be changed.
- Look at it with **Settings, Size** at 100, 150 and 200 %, and as small as a phone.

## Pitfalls

- LB, RB, the cross and the portraits go only to those who are meant. The stick reaches everybody. Keep it so: a fire bolt at a friend is allowed, but never offered.
- What is in the way of a skill is said, and its chance is shown all the same. Hide nothing the hero could know.
- A bar is changed only through the functions of `bar.ts`. They return a new one, and undo depends on that.
- A bar from an older save has twenty places. `readBar` makes one of today out of it, and nothing is lost. Do not change what it does; add to it.
