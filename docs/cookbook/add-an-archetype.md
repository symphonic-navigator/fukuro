# Add an archetype

Use this when a class shall also come in another shape: a ranger who is a spy, a fighter with one big weapon, a sorcerer with two bloodlines. An archetype takes something away from a class and puts something else there. Nobody has to have one.

## Files

| File | What you do there |
|---|---|
| `content/archetypes/<name>.yaml` | What is taken away and what comes instead |
| `content/class-features/`, `actions/`, `spell-effects/` | The new features, as in [a class](add-a-class.md) |
| `packages/rules-data/test/<name>.test.ts` | The numbers, from the rulebook |
| `docs/rulings/README.md` | Every call you made |

## Steps

1. Write the archetype. This one is complete:

   <!-- from: packages/rules-data/content/archetypes/field-operative.yaml -->
   ```yaml
   of: class.ranger
   removes: [feature.wild-empathy, feature.hunters-bond]
   without: [favored-enemy, favored-enemy-better, favored-terrain, hunters-bond]
   adds:
     1: [feature.cover-identity, feature.dossier]
     4: [feature.loose-ends]
   choices:
     tradecraft: { at: [3], tag: tradecraft, name: Tradecraft, text: "What nobody teaches you in the woods." }
   ```

   | Field | What it says |
   |---|---|
   | `of` | The class or path |
   | `removes` | Features of its table that are gone |
   | `without` | Choices of the class that are gone |
   | `adds` | Level → features that come instead |
   | `choices` | New choices. One with the name of a choice of the class takes its place |
   | `extraPicks` | So many picks more of a choice, such as `{ bloodline: 1 }` |
   | `casting` | Fields of the casting that are different, or `null`: casts nothing. Inside it `written`, `known` and `swaps` can be `null` too: a class that prepares from a book becomes one that knows its spells |
   | `ahead` | Later levels: [show-the-levels-of-a-class.md](show-the-levels-of-a-class.md) |

2. Nothing has to be registered. The editor offers it beside the class, level-up and retraining know it, and a story can ask for it with `fact: class`.
3. Two archetypes that touch the same feature or choice do not go together. That follows from the files.
4. **The same thing twice.** A choice whose features have variants (`asks`), such as ten dragons, can be picked again for another variant. `different: true` on the choice forbids that: two bloodlines are two different ones.
5. **What a picked feature brings later.** A bloodline gives powers on several levels. Make a small feature of each, and let the bloodline hand them out with `comes-with-levels`:

   <!-- from: packages/rules-data/content/class-features/fey-bloodline.yaml -->
   ```yaml
   on:
     progression.assembling:
       - { handler: comes-with-levels, params: { progression: class.sorcerer, choice: bloodline-power, features: { 1: [feature.laughing-touch], 3: [feature.fey-stride] } } }
       - { handler: comes-with-levels, params: { progression: class.sorcerer, choice: bloodline-spell, features: { 3: [feature.blood-knows-entangle], 5: [feature.blood-knows-hideous-laughter] } } }
   ```

   Whoever has one of them gets everything by itself. An archetype that lets somebody choose writes choices whose names begin like that, with nothing in them. Each bloodline puts in what it has up to that level:

   <!-- from: packages/rules-data/content/archetypes/crossblooded.yaml -->
   ```yaml
   extraPicks: { bloodline: 1 }
   adds:
     1: [feature.conflicting-blood]
   # Each blood puts its own into these: the handler comes-with-levels.
   choices:
     bloodline-power-1: { at: [1], from: [], name: Bloodline Power, text: "The first power of one of your bloodlines." }
   ```

   So a new bloodline works for both, and nobody has to touch the archetype.
6. **A spell with other energy.** The rule `energy-of-spells` turns the energy of every spell somebody casts into another, cantrips, scrolls and wands too. The spell then counts as one of that energy for everything: resistances, bonuses, its difficulty, the ground it sets on fire, its color on the screen.

   <!-- from: packages/rules-data/content/class-features/element-fire.yaml -->
   ```yaml
   rules: [{ rule: energy-of-spells, set: fire, when: { not: { has: feature.keeping-the-element } } }]
   ```

   Which damage types are energy stands in their definition: `energy: true`.
7. **A bonus against one enemy.** For the doer alone: the action puts a mark on the enemy, and the feature asks for it with `target-has`. Copy `open-dossier`, `on-file` and `dossier`. For friends as well: the handler `all-near-get`. Copy `freebooters-bane`.

8. **Closed doors.** The handler `book-forbids` takes a school or a descriptor from the spells of a class, and `book-spells` puts one on top. `leave-out` keeps features away from every choice: a witch without a familiar is not offered the hex that needs one.

   <!-- from: packages/rules-data/content/class-features/ice-magic.yaml -->
   ```yaml
   on:
     spellbooks.assembling:
       - { handler: book-spells, params: { book: class.witch, spells: { action.ray-of-frost: 0 } } }
       - { handler: book-forbids, params: { book: class.witch, tag: fire } }
   ```

9. **Another way to cast.** Only what differs stands in the archetype. Whatever goes by the ability of the class asks for `casting-mod.class.x`, and follows by itself. So do the best score and the free bonus of a new hero: in the `hero-kind` the two abilities change places.

   <!-- from: packages/rules-data/content/archetypes/defiant-witch.yaml -->
   ```yaml
   casting:
     ability: cha
     kind: spontaneous
     written: null
   ```

10. **A choice of its own among those of the class:** give the feature the tag of the choice and a prerequisite only the archetype fulfils. Others see it in grey, with the reason. Copy `hex-frostfoot`.

## Check

```sh
pnpm validate          # says when a feature or a choice is not there
npx vitest run packages/rules-data/test/two-bloods.test.ts packages/rules-data/test/ranger-archetypes.test.ts packages/rules-data/test/witch.test.ts
pnpm dev               # "Make the hero", choose the class, then the archetype beside it
```

## Pitfalls

- A feature that only grows is one feature. Its numbers ask for the level of the class: `"1 + floor(class.ranger / 5)"`.
- A new archetype is one more way through a game. Look for places that ask for a class or for a feature it takes away.
- Names and texts are yours. Rules may be taken from open game content, never names of a world, and nothing from computer games.
