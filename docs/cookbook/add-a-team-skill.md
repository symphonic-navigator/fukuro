# Add a team skill

Use this for whatever somebody gains because a friend stands in the right place and has learned the same: two on both sides of an enemy, two shields side by side, a banner everybody stays near. Also to know why the grid shows a sign, or none.

A team skill is content. The interface needs nothing from you: the signs on the squares, the words beside the pointer and the arrows to the enemy come from the rules. They look at the same fight twice, once with the friends far away. What is better with them is what the place gives.

## Files

| File | What you do there |
|---|---|
| `content/feats/<name>.yaml` | The skill |
| `content/feats/<other-name>.yaml` | Only for a skill with a reach: what the friends nearby get |

## Steps

1. Is it about flanking? Then it is a condition, `partner-has`: whoever stands across from the bearer has this feature.

   <!-- from: packages/rules-data/content/feats/precise-strike.yaml -->
   ```yaml
   on:
     damage.building:
       as: source
       handler: extra-damage
       params: { dice: 1d6, type: weapon, precision: true }
       when: { partner-has: feature.precise-strike }
   ```

   With `partner-has` you need no `tag: flanking` beside it. A bonus on every blow that flanks, whoever the friend is: `when: { tag: flanking }`.

2. Is it about standing near each other? Then it is an `aura` that reaches only those who have learned it too. `radius: 5` means the squares beside the bearer. `when` is asked about the friend.

   <!-- from: packages/rules-data/content/feats/shield-wall.yaml -->
   ```yaml
   when: { wearing: shield }
   aura: { feature: feature.behind-the-shield-wall, affects: allies, radius: 5, when: { all: [{ has: feature.shield-wall }, { wearing: shield }] } }
   ```

   What the friend gets is a feature of its own. Values in it are worked out for the one who lends it. `worn.<tag>` counts what they wear with this tag, so a larger shield can give more:

   <!-- from: packages/rules-data/content/feats/behind-the-shield-wall.yaml -->
   ```yaml
   modifiers: [{ stat: ac, value: "1 + min(1, worn.large-shield)", when: { not: { tag: touch } } }]
   ```

3. One skill can do both.

   <!-- from: apps/studio/test/other-game/content/tongs.yaml -->
   ```yaml
   modifiers: [{ stat: damage.weapon, value: 4, when: { partner-has: feature.tongs } }]
   aura: { feature: feature.in-step, affects: allies, radius: 5, when: { has: feature.tongs } }
   ```

4. Shall the friend strike when something happens? The handler `opening-for-partners` gives an attack of opportunity to everybody who flanks the target with the bearer and has the feature `with`.

   <!-- from: packages/rules-data/content/feats/outflank.yaml -->
   ```yaml
   on:
     damage.dealt: { as: source, band: late, handler: opening-for-partners, params: { with: feature.outflank }, when: { all: [{ tag: critical }, { partner-has: feature.outflank }] } }
   ```

5. Give it to the heroes: in a class, or as a feat to choose, with `tags: [teamwork-feat]`.

## Check

```sh
pnpm check                                             # in a game
npx vitest run packages/rules/test/together.test.ts packages/rules-data/test/teamwork.test.ts    # in the engine
```

A test asks for one place with `new Company(state, content, who).at(point)`: `own` is what they gain, `others` what friends gain from them, `with` names the friends. `kindAt(point)` is the quick answer for a sign: `flanking`, `team` or nothing. Which squares get a sign is decided by comparing them: `signsOf(places.map((at) => company.gainsAt(at)))`.

Then fight in the Studio with two who have it. Choose one of them. Squares where it works carry a gold sign: two points towards each other for flanking, two small linked rings for everything else. Only places that differ get the rings: what more than half of the squares in reach have gets none, and the words tell it. Whoever would walk out of it reads `Loses …`. Point at one, and the words say with whom and how much. **Settings, Show where friends help** has to be on.

## Pitfalls

- A creature has to have the feature on both sides. A skill that works with any friend asks for `tag: flanking`, or its aura has no `has`.
- `partner-has` is only true while a blow is worked out. It says nothing on a save or on the armor class.
- Only what can be known beforehand is shown: armor class, combat maneuvers, saves, attack and damage of the main weapon, the features of auras. What a handler does later, such as an opening after a critical hit, stands in the text of the feat.
- An aura may lend something that only works while flanking: every part of it asks for `partner-has` or `tag: flanking`. Then being near is no gain yet, and only the squares that flank tell it.
- Somebody with a bow in hand does not flank, neither does somebody who cannot act. There is no sign then, and that is right.
- Enemies whom the hero cannot see are left out. The signs do not give them away.
- Auras cost time: they are asked for each square. The signs are worked out in small slices and appear a moment later. Do not work them out all at once.
- The name of the feature that friends get is what the player reads. Give it the name of the skill.
