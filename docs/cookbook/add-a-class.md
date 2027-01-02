# Add a class

Use this when a game needs a class that is not there yet, or when a class feature shall work like one of these: spells without preparing, a bloodline, a song that costs a round each round, a favored enemy, a fighting style. Archetypes: [authoring guide](../authoring/README.md).

## Files

| File | What you do there |
|---|---|
| `content/classes/<name>.yaml` | Hit die, attack, saves, skills, features by level, choices, spells |
| `content/class-features/*.yaml` | One file for each feature and for each thing to choose |
| `content/actions/*.yaml` | What a feature lets somebody do |
| `content/hero-kinds/<name>.yaml` | The way to begin with it: scores, feats, skills, spells, gear. Without it nobody can choose the class |
| `content/heroes/<name>.yaml` | A ready-made hero whom scenes can name |
| `content/spells/*.yaml` | The spells of a new list: one more word under `spell.lists` |

Read next to it: `sorcerer`, `bard` and `ranger` in `packages/rules-data/content`. In a game of your own the same folders lie in its `content`.

## Steps

1. **The class.** Copy the one that is closest. The number in `table` is the level. `choices` offers every feature with the tag that stands there. What the class cannot do yet goes into `ahead`: [show-the-levels-of-a-class.md](show-the-levels-of-a-class.md).

   An option that only brings a feat, such as a combat style of the ranger, is a feature of `kind: choice` with that feat in `features` and nothing else that it does. Then nobody is offered it who has the feat already, and nobody is offered the feat who has the option. As soon as the option does something of its own, it is always offered.
2. **Spells without preparing.** `kind: spontaneous`, and two tables: `known` says how many spells somebody knows, `slots` how often they cast. The first number is for cantrips. Cantrips are always there, and nobody has to choose them. `list` may be the list of another class: sorcerers cast from that of the wizard.

   <!-- from: packages/rules-data/content/classes/sorcerer.yaml -->
   ```yaml
   casting:
     list: wizard
     ability: cha
     kind: spontaneous
     arcane: true
     swaps: { at: [4, 6, 8, 10, 12, 14, 16, 18, 20] }
     known:
       1: [4, 2]
       2: [5, 2]
       3: [5, 3]
       4: [6, 3, 1]
       5: [6, 4, 2]
     slots:
       1: [1, 3]
       2: [1, 4]
       3: [1, 5]
       4: [1, 6, 3]
       5: [1, 6, 4]
   ```

   `swaps` says on which levels they may give up one known spell for another of the same level. `below: 1` keeps the highest level they can cast out of it, as with bards.
3. **Spells that begin late.** `0` in `slots` means: only whoever has bonus spells for a high ability. `behind` takes levels off the caster level.

   <!-- from: packages/rules-data/content/classes/ranger.yaml -->
   ```yaml
   casting:
     list: ranger
     ability: wis
     kind: prepared
     arcane: false
     behind: 3
     slots:
       4: [0, 0]
       5: [0, 1]
   ```

   Animals that come along with a class: [give-somebody-a-companion.md](give-somebody-a-companion.md). At home in one kind of land: [say-what-land-it-is.md](say-what-land-it-is.md).
   **Spells that have to be learned first:** `written`. `first` and the bonus of the ability at level 1, `each` with every level after it. `in` is the word players read for where they are kept: a `spellbook` if nothing is said, or a familiar. Spells from `book-spells`, such as those of a patron, are there on top and take no place.

   <!-- from: packages/rules-data/content/classes/witch.yaml -->
   ```yaml
   casting:
     list: witch
     ability: int
     kind: prepared
     arcane: true
     written: { first: 3, each: 2, in: familiar }
   ```

4. **A new spell list** is only the name of it under `lists` of the spells. Scrolls and wands keep the level of the classes that cast most: a bard's list changes them only for spells that nobody else has.
5. **Something to choose.** Give each thing a feature with the tag of the choice. If it is one feature for one of many kinds, such as a favored enemy, write one file with a list: [let-a-feature-be-for-something.md](let-a-feature-be-for-something.md). A bloodline brings something on several levels: each thing is a small feature of its own, and the bloodline says when it comes.

   <!-- from: packages/rules-data/content/class-features/fey-bloodline.yaml -->
   ```yaml
   kind: choice
   tags: [bloodline]
   rules:
     - { rule: class-skill, set: true, when: { tag: skill.knowledge-nature } }
   modifiers: [{ stat: spell-dc, value: 2, when: { tag: compulsion } }]
   ```

   Its `on` hands out the rest with `comes-with-levels`: [add-an-archetype.md](add-an-archetype.md). Spells come with a feature such as `blood-knows-entangle`.

   A bloodline that differs from hero to hero, such as which dragon it was: `draconic-bloodline`. Its claws (`dragons-claws`) are a stance with `attacks` that is switched on by an action with `uses`, and the handler `upkeep` counts the rounds. While the stance says `holds-weapons: false`, weapons in hand rest.

   **Only for some:** `prerequisites: [{ is: good }]` or `{ not: [good, neutral] }`, by type, subtype or alignment. What does not fit is offered in grey and says why.

   **It has an answer for everybody.** `usual` in a choice of a class names what counts as long as nobody has picked: the first whose prerequisites fit. The page for making a hero still asks, but nothing is reported as missing. Use it when a class that heroes already have gets a new choice, so that saves and scenes go on.

   <!-- from: packages/rules-data/content/classes/cleric.yaml -->
   ```yaml
   choices:
     energy: { at: [1], tag: channeled-energy, name: Channeled Energy, text: "Whether your prayers heal the living or harm them. The good and the evil have no choice.", usual: [feature.positive-energy, feature.negative-energy] }
   ```

   **A talent that is itself a choice**, such as a feat on top. The handler `open-choice` adds one to the class of whoever has it. `choice` needs a name of its own, `tag` or `from` says what there is, and `at` the level of the class it comes at.

   <!-- from: packages/rules-data/content/class-features/combat-trick.yaml -->
   ```yaml
   on:
     progression.assembling: { handler: open-choice, params: { progression: class.rogue, choice: combat-trick, name: Combat Trick, text: "A feat that has to do with fighting, on top of the usual ones.", tag: combat-feat } }
   ```

   **A domain, or another small power with a number of uses a day:** three files, `class-features/x-domain.yaml` with `resources` and `book-spells`, `actions/x.yaml` with `uses`, and what the touch leaves behind in `conditions` or `spell-effects`. The bonus is worked out by the action and handed over in `state`. Copy `good-domain`, `touch-of-good` and `touched-by-good`, and add the domain to the list in `packages/rules-data/test/cleric-domains.test.ts`.

   **Magic without being a caster.** `like` takes a spell as it is. Say its `save.dc`, `uses` and `provokes`. `offer-chosen` offers the one that the feature was chosen for: the choice stands for `$choice` in the id.

   <!-- from: packages/rules-data/content/actions/major-magic-color-spray.yaml -->
   ```yaml
   like: action.color-spray
   provokes: true
   save: { dc: "11 + mod.int" }
   uses: major-magic
   ```

6. **One feature, chosen for one of many.** `asks` lists what it can be chosen for, and what each word means: all tags in `is` have to fit. `target-is: $choice` asks for them. A second feature with `same: true` offers only what the first one was chosen for.

   <!-- from: packages/rules-data/content/class-features/favored-enemy-better.yaml -->
   ```yaml
   kind: choice
   tags: [favored-enemy-better]
   prerequisites: [{ feature: feature.favored-enemy, same: true }]
   modifiers:
     - { stat: attack, value: 2, when: { target-is: $choice } }
     - { stat: damage.weapon, value: 2, when: { target-is: $choice } }
     - { stat: skill.all, value: 2, when: { all: [{ target-is: $choice }, { tag: [skill.bluff, knowledge, skill.perception, skill.sense-motive, skill.survival] }] } }
   ```

7. **A song, or something else that costs a round each round.** Three files:
   - The feature gives the rounds, and `upkeep` takes one at the start of each turn. If none is left, or the bearer cannot act, it ends.

      <!-- from: packages/rules-data/content/class-features/bardic-performance.yaml -->
      ```yaml
      resources: { performance: { max: "2 + 2 * class.bard + mod.cha", per: rest } }
      on:
        turn.started: { handler: upkeep, params: { tag: performance, uses: performance } }
      ```

   - The action switches a stance on and names the same `uses`. Beginning costs the action and one round. Stopping is free and costs nothing. Whatever costs rounds can only be begun in a fight, and ends with it.

      <!-- from: packages/rules-data/content/actions/inspire-courage.yaml -->
      ```yaml
      target: { kind: self }
      uses: performance
      toggle: feature.song-of-courage
      ```

   - Bringing others under it works the same way, with a `target` and a `save` in the action: `fascinate`. The condition on them has `ends-with` and goes when the stance does. The stance has `ends-without` and stops when nobody is left. Whoever stops it aims at nobody.
   - A roll that stands in for saves: `roll-skill` throws it into the `state` of the stance, `stand-in-for-save` in the feature of its aura lets it count, and `free-with-total` gives a new save to those who are held already. They go by the words of a spell, its `descriptors` and `tags`: `sonic`, `language`, `pattern`, `figment`. Give a spell whose effect is over at once the tag `instantaneous`.

      <!-- from: packages/rules-data/content/spell-effects/deaf-to-spells.yaml -->
      ```yaml
      on:
        save.after: { as: saver, handler: stand-in-for-save, params: { total: state.perform }, when: { tag: [sonic, language] } }
      ```

   - The stance has an `aura`, which gives friends a feature as long as they are near. `tags: [performance]` on all of them: only one of these at a time. Where it is heard shows by itself: [say-on-whom-a-skill-works.md](say-on-whom-a-skill-works.md), step 7.
8. **Something that is never used up**, such as a hex. A feature with the tag of the choice, and its action. Its difficulty goes by the ability the class casts with: `casting-mod.class.witch` is the right one even if an archetype casts with another.

   <!-- from: packages/rules-data/content/actions/slumber.yaml -->
   ```yaml
   tags: [hex, sleep, nasty]
   target: { kind: creature, who: enemies, range: 30, except: [undead, construct] }
   save: { type: will, dc: "10 + floor(class.witch / 2) + casting-mod.class.witch", effect: partial }
   apply: [{ feature: feature.asleep, duration: { rounds: class.witch }, save: failed }]
   handler: once-each
   params: { mark: feature.had-slumber }
   ```

   - **Once a day on the same one:** `once-each` with a mark. `effect: partial` lets the handler run for those who made the save as well, and `save: failed` keeps the effect from them.
   - **One of several effects:** `choose-one`. `saved` is how long it lasts for those who made the save: `evil-eye`.
   - **Keep it going:** effects with a tag such as `hexed` last longer with `prolong`: `cackle`.
   - **Touch through the familiar:** the tag `carried` on the action. Whoever has the rule `carries-touch` then carries it like a spell: `healing-hex`.
   - **Until a bad save:** `after-save` with `success: false`. With `as: source` and a `feature` it answers those who withstand the bearer: `witchs-ward`, `grudge`.
   - **The next roll only:** `roll-twice` with `times`: `ill-omen`.
9. **One skill instead of another.** The rule `skill-by` names a skill that counts if it is better. `untrained` lets somebody use skills they never learned. `class-skill` makes one more class skill.

   <!-- from: packages/rules-data/content/class-features/versatile-strings.yaml -->
   ```yaml
   rules: [{ rule: skill-by, set: skill.perform, when: { tag: [skill.bluff, skill.diplomacy] } }]
   ```

10. **What it wears.** `look` with `outfit`, `cloth` and `trim`: [say-what-things-look-like.md](say-what-things-look-like.md). New clothes: [shape-people-from-one-body.md](shape-people-from-one-body.md).
11. **The way to begin**, `hero-kinds/<name>.yaml`, and **a hero** for scenes. `spells` and `skills` are lists from the most to the least wanted. `makeHero` takes from the front what fits and is allowed.

## Check

```sh
pnpm validate
npx vitest run packages/rules-data        # test numbers come from the rulebook
pnpm reference                            # only if you wrote a handler or a rule
pnpm dev                                  # "Make the hero" in "The festival green": page Class, all levels, Spells
```

Take `packages/rules-data/test/singers-hunters-blood.test.ts` as a model. It tests the tables, every choice, and that the ready-made hero has nothing left to choose on any level.

## Pitfalls

- What a feature gives to **somebody else** counts with the numbers of whoever bears it. `class.bard` in the feature on a friend is 0. Hand the number over in `state`, as `inspire-competence` does. An aura counts with the numbers of its source.
- Enemies that a computer plays do not begin songs. They use only stances that cost nothing: [let-enemies-use-an-ability.md](let-enemies-use-an-ability.md).
- A skill that is in no scene helps nobody. Look at what the game asks for before you give a class to somebody.
- A class without a line in `hero-kinds` is there for scenes only.
