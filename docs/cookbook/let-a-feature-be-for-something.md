# Let a feature be for something

Use this when a feature is the same for everybody, but each hero says what it is for: a favored enemy, a kind of land, a cantrip, a weapon, the dragon in the blood. Also when a kind is missing in such a list.

## Files

| File | What you do there |
|---|---|
| `content/class-features/<name>.yaml` or `content/feats/<name>.yaml` | The feature, with the list `asks` |
| `content/classes/<class>.yaml` | The choice that offers it, under `choices`: [add-a-class.md](add-a-class.md) |

## Steps

1. Write the list. Each line has an ID, a `name`, and a `text` for the card. For creatures, `is` says what has to be true of them, all of it: type, subtype or side of the alignment.

   <!-- from: packages/rules-data/content/class-features/favored-enemy.yaml -->
   ```yaml
     dragons: { name: Dragons, is: [dragon], text: "True dragons, drakes and wyverns." }
   ```

   `not` says what must not be true, any of it. That makes a line for the rest:

   <!-- from: packages/rules-data/content/class-features/favored-enemy.yaml -->
   ```yaml
     other-humanoids: { name: "Humanoids: all others", is: [humanoid], not: [aquatic, dwarf, elf, giant, gnoll, gnome, goblinoid, halfling, human, orc, reptilian], text: "Every people that has no line of its own here." }
   ```

   For weapons, schools and skills no list is needed: the tags `needs-weapon`, `needs-school` and `needs-skill` offer all there are.

2. Use what was chosen: `$choice` stands for it in `target-is`, `terrain`, `tag` and in the parameters of a handler.

   <!-- from: packages/rules-data/content/class-features/favored-enemy.yaml -->
   ```yaml
     - { stat: attack, value: 2, when: { target-is: $choice } }
   ```

3. A skill that needs training, but not for this: the rule `untrained` knows whom a roll is about, and the tag `recalling` says that somebody tries to recognise a creature.

   <!-- from: packages/rules-data/content/class-features/favored-enemy.yaml -->
   ```yaml
     - { rule: untrained, set: true, when: { all: [{ target-is: $choice }, { tag: knowledge }, { tag: recalling }], not: { is-companion: animal } } }
   ```

4. A feature that stands on another one for the same thing says `same: true` in its `prerequisites` and has no list of its own. It offers only what the other one was chosen for.

   <!-- from: packages/rules-data/content/class-features/favored-enemy-better.yaml -->
   ```yaml
   prerequisites: [{ feature: feature.favored-enemy, same: true }]
   ```

5. A line can bring `features` of its own, for what differs from line to line: the energy of a dragon. It can also say something about `look`, in the words of a [people](add-a-people.md): `looks` and `choices`. With such lines the feature always asks, and nobody can take it without saying for what.

   <!-- from: packages/rules-data/content/class-features/draconic-bloodline.yaml -->
   ```yaml
     gold: { name: "Gold dragon: fire", text: "Lives wherever it is needed, and takes its time. Later its breath is a cone of fire.", features: [feature.dragon-blood-fire], look: { looks: { scaleColor: "#e0ab32", scaleSheen: metal } } }
   ```

6. A game adds a line, or says one anew, with `change`:

   ```yaml
   change: feature.favored-enemy
   asks: { moth-people: { name: "Humanoids: moth people", is: [humanoid, moth], text: "Whoever lives for the lamp." } }
   ```

   Then add `moth` to the `not` of `other-humanoids` too, or they fit both lines. They count only once anyway.

7. The screen needs no change. If a choice has only this one feature, every line is a card of its own. If it is one of several, such as Minor Magic among the talents of a rogue, a press on it asks for what. In a hero that is written down it is `feature.favored-enemy:dragons`.

## Check

```sh
pnpm validate
npx vitest run packages/rules-data/test/singers-hunters-blood.test.ts apps/studio/test/making.test.ts apps/studio/test/rising.test.ts
```

Then make such a hero in the Studio and look at the page of the choice.

## Pitfalls

- An ID in the list never changes: saves and heroes know it.
- Two lines that both fit one creature do not add up. The same feature counts once.
- Without `text` each card shows the text of the feature, the same on all of them.
