# Give somebody a companion

Use this when a class, a feat or anything else that is a feature brings a creature along: an animal companion, a familiar, a steed, a rat behind the boiler. It is there as long as the feature is, grows with its master, and fights beside them. For a creature that a scene puts beside somebody, `belongsTo` in the scene is enough.

## Files

| File | What you do there |
|---|---|
| `content/creatures/<name>.yaml` | What it is: scores, attacks, speed, looks, and what it picks by itself |
| `content/classes/<name>.yaml` | How it grows: a class with `companion: true`, which no hero can choose |
| `content/feats/` or `class-features/<name>.yaml` | The feature that brings it |

## Steps

1. **What it is.** A stat block like any other. Hit dice, attack and saves are `0` if the class shall count them. `wishes` is what it picks as it grows, the first things first: a feat for every second hit die, ranks shared by the skills, and one score up with every four hit dice. Nobody asks the player for that. If the player shall have a say, see step 17.

   <!-- from: apps/studio/test/other-game/content/coal-rat.yaml -->
   ```yaml
   hitDice: 0
   hitDie: 8
   bab: 0
   saves: { fort: 0, ref: 0, will: 0 }
   attacks: [{ name: teeth, damage: 1d4, types: [piercing] }]
   wishes: { skills: [engines], raise: [dex] }
   ```

   Is there such a creature already? Say `under: creature.<name>` and write only what is different.

2. **How it grows.** Its level is not its hit dice: `dice` says how many it has at level 1, 2, 3 and so on. Features go into `table`, as in any class.

   <!-- from: apps/studio/test/other-game/content/grown-coal-rat.yaml -->
   ```yaml
   companion: true
   hitDie: 8
   bab: three-quarters
   goodSaves: [ref]
   skillPoints: 1
   # Two dice at first, then one more with every second level.
   dice: [2, 2, 3, 3, 4, 4, 5, 5]
   ```

3. **Numbers that are set.** `bases` says what a number is, instead of adding something to it: `hp`, `bab`, `save.fort`, `save.ref`, `save.will`, `natural-armor`, `score.<ability>`, and `ranks` for every skill. `own` is what it would be without this, `level` the level in this class. `master.` in front of any value asks the master, and `base.will` is a save before ability and magic.

   <!-- from: apps/studio/test/other-game/content/grown-coal-rat.yaml -->
   ```yaml
   bases:
     natural-armor: "own + floor(level / 2)"
     save.will: "max(own, master.base.will)"
   ```

   A familiar has `hp: "floor(master.stat.hp / 2)"`, `bab: master.bab` and `ranks: "max(own, master.ranks)"`.

4. **The feature that brings it.** `as` is the sort: nobody has two of one sort. `level` is worked out for the master, and below 1 there is no companion. `returns: rest` is the default: one that has died is back after the next night, with its name. `never` leaves it dead.

   <!-- from: apps/studio/test/other-game/content/coal-rat-friend.yaml -->
   ```yaml
   brings: { as: coal-rat, creature: creature.coal-rat, class: class.coal-rat, level: class.stoker, returns: never }
   ```

5. **Several classes for one companion.** Let `level` be the stat `companion.<as>`, and let every class add its share with a modifier: `{ stat: companion.animal, value: "class.ranger - 3" }`. They stack.

6. **What the master has of it.** Ordinary modifiers on the same feature. The condition `companion` is true while it is there and alive.

   <!-- from: apps/studio/test/other-game/content/coal-rat-friend.yaml -->
   ```yaml
   modifiers: [{ stat: skill.engines, value: 2, when: { companion: coal-rat } }]
   ```

7. **From the master to the animal.** An aura that lends the feature itself, only to a companion of this sort and not to whoever has been summoned:

   <!-- from: packages/rules-data/content/class-features/favored-terrain.yaml -->
   ```yaml
   aura: { feature: feature.favored-terrain, affects: linked, when: { is-companion: animal } }
   ```

8. **One of many.** Give each animal its own feature with the same `as` and the same tag, and let a class choose by that tag. Whoever learns anew and takes another one gets that one instead.

9. **One more animal companion** for rangers and druids takes two files, in `packages/rules-data/content` or in your game:

   - `creatures/companion-<name>.yaml`: copy `companion-wolf.yaml`. The starting numbers of the animal, with `hitDice`, `bab` and `saves` at 0, because `class.animal-companion` counts them.
   - `class-features/bond-<name>.yaml`, with both tags. `hunters-bond` offers it to rangers:

      <!-- from: packages/rules-data/content/class-features/bond-wolf.yaml -->
      ```yaml
      tags: [hunters-bond, animal-companion]
      brings: { as: animal, creature: creature.companion-wolf, class: class.animal-companion, level: stat.companion.animal }
      ```

   A further class with an animal needs a choice with `tag: animal-companion` and a feature like `feature.hunters-bond` that adds its levels to `companion.animal`. A choice that hangs on something else, as for the Animal domain of clerics, comes with the handler `open-choice`: see `animal-domain.yaml`.

10. **One more familiar** for wizards takes two files:

   - `creatures/familiar-<name>.yaml`: copy `familiar-cat.yaml`. The scores of the animal, with `hitDice`, `bab` and `saves` at 0, because `class.familiar` sets them. In `skills` only its own ranks. `reach: 5`, or something tiny cannot bite anybody.
   - `class-features/familiar-<name>.yaml`, with the tags `arcane-bond` (wizards) and `familiar` (witches), and what its master has of it:

      <!-- from: packages/rules-data/content/class-features/familiar-cat.yaml -->
      ```yaml
      tags: [arcane-bond, familiar]
      brings: { as: familiar, creature: creature.familiar-cat, class: class.familiar, level: "class.wizard + class.witch" }
      modifiers: [{ stat: skill.stealth, value: 3, when: { companion: familiar } }]
      ```

11. **One that stays out of fights.** The rule `keeps-out` leaves it out when a fight begins, and nobody notices it. Let a stance switch it off, so that the player decides:

   <!-- from: packages/rules-data/content/class-features/minds-itself.yaml -->
   ```yaml
   actions: [action.into-the-fray]
   rules: [{ rule: keeps-out, set: true, when: { not: { has: feature.into-the-fray } } }]
   ```

12. **One that touches for its master.** With the rule `carries-touch`, spells of the master with `range: touch` also reach from where it stands.

13. **One that comes with the story**, whatever class the hero has: a dog that follows whoever feeds it. The feature that brings it belongs to no class. The story gives it away, for good:

   ```yaml
   # content/class-features/found-a-friend.yaml
   id: feature.found-a-friend
   name: Found a Friend
   kind: choice
   brings: { as: stray, creature: creature.stray-dog, class: class.animal-companion, level: level }
   ```

   ```yaml
   # In a dialogue or a reaction
   effects: [{ do: bestow, with: { feature: feature.found-a-friend, character: character.ann } }]
   ```

   Without `character` it is whoever talks. If the same animal stood in the scene until then, let that one go with `{ do: walk-off, with: { character: … } }`. Conditions ask for it with `{ fact: feature, of: main, includes: found-a-friend }`. Use an `as` of its own, and it does not take the place of the animal of a ranger. If a ranger could also choose this very animal, `unique: true` in `brings` keeps the second one away: the other feature counts.

   If it shall be good company and no help in a fight, give it the rule `harmless` in a feature: enemies leave it alone as long as anybody else stands against them. Then measure with and without it: `pnpm sim`.

14. **One that is more than an animal.** Three rules for a feature of the creature, each off unless you say so:

   <!-- from: packages/crpg/test/pets.test.ts -->
   ```ts
   rules: [{ rule: 'rolls-along', set: true }, { rule: 'knows-aid', set: true }, { rule: 'holds-out', set: false }],
   ```

   | Rule | What it does |
   |---|---|
   | `rolls-along` | It is one of those who may roll when a conversation asks the party. The best one rolls, as always. Never for skills with the tag `talking`. Looking around for hidden things needs no rule: every companion does that |
   | `knows-aid` | It gives first aid like a hero: [help-the-dying.md](help-the-dying.md) |
   | `holds-out: false` | It does not fight on alone. Once nobody else of its side stands, the fight is lost |

   Bonuses are ordinary modifiers in the same feature: `{ stat: skill.heal, value: 2 }`. A skill that needs training also wants `{ rule: untrained, set: true, when: { tag: skill.knowledge-nature } }`.

15. **One that never falls**, but has had enough: the rule `gives-up`, see [let-heroes-fall-and-get-up.md](let-heroes-fall-and-get-up.md).

16. **Whom it belongs to.** It belongs to whoever has the feature, and nobody has to write that down anywhere: `link.to` of the creature is the master. It goes where they go, stays at home when they do, and is gone when the feature is. A story that gives one to the hero of the player says `character: main` in `bestow`. A page of a game finds the master in `goesWith` of every hero, and the animals of a hero in `companions` of the page `hero`. In code, `withPets` puts them behind their masters.

17. **Let the player choose.** An animal picks by itself, unless its class has `choices`, as the class of a hero has. `at` are levels in this class. Each pick takes the place of one feat it would have picked, whether it is chosen already or not.

   <!-- from: apps/studio/test/other-game/content/grown-coal-rat.yaml -->
   ```yaml
   choices:
     habit: { name: Habit, text: What it has got used to beside the boiler., at: [3, 6], from: [feature.likes-it-hot, feature.bites-twice] }
   ```

   With `tag` instead of `from` it offers whatever has this tag. Give things that only this animal can learn `kind: choice`, or every hero is offered them as a feat. What is chosen stays while it grows, and goes with the level that brought it. Its face shows the sign that something is still to be chosen, its page **Hero** leads there with the same button as for the levels of a hero, **Still to choose** stands at the bottom of the screen, and in a script it is the command `level-up` with the animal as `actor` and no `into`.

    Nobody takes a level for the animal. The page on which its master goes up says what it gains, and so does the message afterwards: numbers, and the features that come with the level, by `name` and `text`. So give a change that comes with a level a feature of its own in `table`, even if it is only asked for by another one with `has`. A condition on the level alone, such as `at-least`, is not seen by the player. Its page **Hero** says at which level there is something to choose the next time.

18. **Two attacks at once.** A second kind of attack gets `secondary: true` and goes along with the first in a full attack, at -5. One that comes with a level stands in the `attacks` of a feature in `table`. `feature.multiattack` makes it -2. A bite that pushes back whom it hits, as that of a wolf trips:

   <!-- from: packages/rules-data/test/handlers.test.ts -->
   ```ts
   feature('pushy', { resources: { shove: { max: 1, per: 'round' } }, on: {
     'damage.dealt': { as: 'source', handler: 'follow-up-push', params: { uses: 'shove' }, when: { tag: 'natural' } },
     'attacks.finished': { handler: 'follow-up-push', params: { uses: 'shove' } },
   } }),
   ```

   It needs both moments: in a full attack it waits for the last blow, so that none is lost.

## Check

```sh
pnpm validate
npx vitest run packages/rules/test/pets.test.ts packages/crpg/test/pets.test.ts    # in the engine
```

A test asks `petOf(state, master, 'animal')`. Then look: `pnpm dev`, take the level, and the animal stands beside its master and in the party bar. Its face stands right behind that of its master, tied to it by a cord, wherever faces of the party are shown. Click it: it gets the golden frame of whoever is selected, though on the road a hero still goes first. Its page **Hero** has **Give a name** and **Goes with …**, and the page of its master leads to it. Put it into a fight, and put its master on the other side with [lose-a-companion.md](lose-a-companion.md): it goes along.

## Pitfalls

- It takes its own turn, and the player plays it. Tricks and the skill Handle Animal are not asked for.
- Whatever it picked by itself is chosen anew with every level. Only what the player has chosen in step 17 stays. Do not write into its `feats` or `skills` from a script: give it a feature instead.
- With `hitDice` in the stat block **and** `dice` in the class it has both. That is right for a familiar, and wrong for an animal companion.
- In most games the party only falls, and so do its animals: `returns` matters only where they can die.
- A game whose saves name an animal keeps its ID for good, or brings old saves up to date: [bring-old-saves-up-to-date.md](bring-old-saves-up-to-date.md).
