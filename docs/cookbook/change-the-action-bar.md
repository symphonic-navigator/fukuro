# Change the action bar, or say who is a sensible target

Use this when a new kind of skill should lie well on the bar a hero begins with, when a deed of your own should work from the bar, or when a creature suffers from something that helps others, or the other way round.

The bar has two rows of twelve places that stand as one piece. Names, pages and what is switched on stand above both.

- **The lower row is fixed.** The same thing lies at the same place for every class: attack on 1, Charge on 2. Whoever rather casts has the attack cantrips on 2. A place with nothing for it stays empty, so that nothing ever moves. From place 9 on everything is switched on and off, in round frames.
- **The upper row is the player's**, on as many pages as they like. Everybody begins with groups that fill themselves: "Hurts many", "Ground that holds them", "Blessings for one". A new spell finds its group. If the group is not there, it goes to a free place, or nowhere. What the player took off does not come back. The player can put everything there, also what lies in the lower row. It then lies in both.

A group holds up to twelve skills and shows what the player chose last. Is that used up, another one stands in for it, with a sign, and after the next rest the choice is back. A variant that also hurts friends never stands in for one that spares them. Groups lie in no other groups.

**A full attack is one order per blow.** After each blow a golden sign says how many attacks are left. The same weapon or style from the bar goes on with it. If nobody is left where the controller points, the pointer goes to the next enemy in reach. Ending the turn asks once while somebody could still be struck. This holds for every full attack, whatever feat or weapon gives the extra blows. It follows from `attacksLeft` in `commander.ts`; ending the turn always goes through `endTurn` there.

**On the ground there is another bar.** Whoever lies there in a fight has one row instead of both, until they stand. Getting up is the wide first place, with its cost and how many may strike. Then come crawling, the first weapon that works while lying, other attacks, spells that harm, spells that help, what the class and things bring, the turn on 8 as always, and all switches on 9. What needs feet, such as Charge, is left out. The book keeps showing the usual rows. Nothing gets up by itself: what is clicked while lying is done from the ground.

**While others act the bar is grey.** Everything stays readable, and nothing can be pressed. When a turn is over, the bar goes on to the next hero at once, also while the end of the last turn is still seen. A bar of your own (`interface/bar.tsx`) finds this in `data.waits`.

Nobody keeps a list for any of this. Where a skill belongs follows from what it does.

## Files

| File | What you do there |
|---|---|
| `packages/crpg/src/bars.ts` | Both rows as plain data: `ROLES` and `lower` (the fixed places), `THEMES` (the groups that fill themselves), `freshPages`, `takeIn` (something was learned), `GROUND_ROLES` and `ground` (the row for whoever lies on the ground), `shows` (what lies in front, who stands in), `readBars` (saves) |
| `packages/crpg/src/bar.ts` | One row: joining, taking out, walking. No screen, no clock |
| `packages/crpg/src/kit.ts` | `Shortcut`: what can lie on a bar at all. `kit` lists what a hero has |
| `apps/studio/src/game/desk.ts` | The light, the hand, pages, undo, "the last one again". Places 0 to 11 are the lower row, 12 to 23 the open page, from `STRIP` on what is switched on |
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

Where it lies in the lower row follows from its feature: more armor class is place 9, attack or damage place 10, one with `uses` is place 11, and one that changes no number, such as a light, is place 12. One that changes what an attack does, such as Cleave, is place 10 too: [change-what-an-attack-does.md](change-what-an-attack-does.md). If there are several for place 10, the others move on to 11 and 12 as long as these are empty, so that each is one press away.

**A spell or a class ability of your own**

Write it as in [the authoring guide](../authoring/README.md) and it has its place. To see which one, look at the book, page **Skills**: groups come first, with everything that is in them.

| What the action says | Where it lies |
|---|---|
| A cantrip that harms | Place 2 for casters, else 3 |
| A cantrip that helps for a while | Place 7. Outside of turns "All little blessings" lies there in front and means all of them; in turns it is the one used last. Both are remembered. On the road a click [switches it on for good](let-the-party-prepare.md), and once more off |
| `uses`, from a class | Places 5 and 6. What costs from the same store shares a place |
| Only a thing that is worn or held brings it (`kind: item-property`), and it is no switch | The upper row, "What you wear". The lower row stays the same whatever somebody puts on |
| `pours` | The group "Ground that holds them" |
| Harms, with a cone, a burst or a line | "Hurts many", else "Hurts one". Without damage: "Takes their turn" |
| `heal` | "Healing" |
| Helps many, helps one | "Blessings for all", "Blessings for one" |

Two or more spells that are the same thing in several versions, such as every Fireball, get a group of their own. The first theme that fits takes the spell; nothing lies in two groups.

**A new theme**

Add a line to `THEMES` in `bars.ts`. It asks what the action does, never for its id. The order is the order on the bar, and the first one that fits wins. Its name and sign show in the book by themselves. Then run the tests: one of them looks through every class and says when something finds no place.

**Something else for whoever lies on the ground**

Skills find their place there by themselves. To change what a place is for, change `GROUND_ROLES` and `ground` in `bars.ts` together. Keep standing up first: the light of the controller begins there. A game with its own `bar` part gets the same row in `places`, and `ground` says that it is this one; `own` and `pages` are empty then.

**A new kind of deed on the bar**

1. Add it to `ShortcutSchema`, and to `keyOf` and `kit` in `kit.ts`. Saves carry shortcuts, so a kind that was released stays readable.
2. Say in `Commander.aims` whether it has to be aimed, and in `#armedFor` what is armed then. From here on the bar, the keys, the mouse and the controller can use it.
3. If it throws a die, let `hint()` give `coats` and `chance`. The dry run in the bar is the same hint, so it needs nothing of its own.
4. Say in `below` in `bars.ts` whether it lies in the lower row, and in `lower` at which place. Else give it a theme.

## Check

```sh
npx vitest run packages/crpg/test/bar.test.ts packages/crpg/test/bars.test.ts apps/studio/test/desk.test.ts apps/studio/test/commander.test.ts
pnpm dev     # open burning-hall, press Play
```

- Point at an enemy, press X: the card beside the bar shows the painted die against this enemy, also if they are still too far away.
- Leave the mouse on a skill and end the turn: the next hero shows the squares they can reach. The same as soon as a controller is used.
- Use something out of a group twice. The second time it lies in front. Hold A or the mouse in an open group: it lies in front and nothing is used.
- Use up what lies in front: another one stands in, with an hourglass. Rest: the first one is back.
- Open the book, turn to a new page, lay something down, mark the page for fights. It comes up when one begins.
- Press Fight Defensively: it shows above the bar on the right, the knob goes to the right, and after the next turn has begun it is off. Hold it: a lock, and it stays.
- Begin a full attack and take the same weapon from the bar again: it is not grey, and the next blow falls. End the turn before that: it asks once. `pnpm hands "every blow"` plays it.
- Hold Y in the bar: a ring closes, then the turn is over. Let go before that and the bar can be changed.
- Let somebody be tripped: one row is there, the light begins on Stand up, and after it both rows are back.
- Look at it with **Settings, Size** at 100, 150 and 200 %, and as small as a phone.

## Pitfalls

- On a phone held sideways the bar is one row with pages, without empty places: [play-on-a-phone.md](play-on-a-phone.md). A finger that stays shows the card there and on tablets. Pushing it up does what holding does with the mouse.
- LB, RB, the cross and the portraits go only to those who are meant. The stick reaches everybody. Keep it so: a fire bolt at a friend is allowed, but never offered.
- What is in the way of a skill is said, and its chance is shown all the same. Hide nothing the hero could know.
- A bar is changed only through the functions of `bar.ts`. They return a new one, and undo depends on that.
- The lower row is no place for exceptions. If a class has nothing for a place, it stays empty: hands remember where things are.
- A bar from an older save has twelve or twenty places in one row. `readBars` makes the first page out of it, without what now lies below. Do not change what it does; add to it.
