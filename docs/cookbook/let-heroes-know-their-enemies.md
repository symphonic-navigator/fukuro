# Say what the party knows about its enemies

Use this when a new creature, a new skill or a story should have a part in what the heroes know: which skill recognises what, how hard it is, an older version of a creature, a book that tells of one.

When a fight begins, every hero of the party rolls for every kind of enemy they see. The best roll counts. The DC is 10 plus the challenge rating. Reaching it reveals the first part, and every 5 points above it one more:

| Part | What it is | Belongs to |
|---|---|---|
| 1 `defence` | Hit points, armor class, saves | this version |
| 2 `nature` | What hurts it, what does nothing to it, damage reduction | the whole kind |
| 3 `attack` | Its attacks, scores, speed | this version |
| 4 `gifts` | Its other abilities | the whole kind |

What is known stays known. Later meetings roll again until it is everything. **Nobody writes entries:** all of it is read from the creature.

## Files

| File | What to do there |
|---|---|
| `packages/rules-data/content/creatures/<name>.yaml` | `fame`, or `under` for a version of another creature. In a game of its own: `content/creatures` there |
| `packages/rules-data/content/skills/<name>.yaml` | `studies`: the types of creatures that the skill knows about |
| a feature, such as a feat | A bonus for knowing creatures |
| a dialogue or quest | The effect `tell-of` |

## Steps

1. Do nothing, if the creature is an ordinary one. Its `type` finds the skill, its `cr` the DC.
2. Is it seen on every street, or in no book? `fame: common` begins at 5 instead of 10, `fame: rare` at 15. Up to DC 10 even heroes without training may try.

   ```yaml
   id: creature.chapel-bat
   name: Chapel Bat
   text: Everybody knows it, and nobody has ever asked its name.
   fame: common
   cr: 0.25
   type: animal
   alignment: N
   size: small
   speed: 30
   scores: { str: 6, dex: 15, con: 10, int: 2, wis: 14, cha: 6 }
   hitDice: 1
   hitDie: 8
   bab: 0
   saves: { fort: 2, ref: 2, will: 0 }
   attacks: [{ name: Bite, damage: 1d3, types: [piercing] }]
   features: [feature.natural-weapons, feature.flight]
   ```
3. An older, bigger or leaner version of a creature names the first one with `under`, and only what is different. `scores`, `saves` and `skills` are filled up from below, `features` are added, `without` takes some away, everything else is replaced. Who knows the nature of one knows it of both. The numbers have to be found out for each.

   <!-- from: packages/rules-data/test/lore.test.ts -->
   ```ts
   const old = { id: 'creature.old-ghoul', under: 'creature.ghoul', name: 'Old Ghoul', cr: 4, hitDice: 5, scores: { str: 17 } }
   ```
4. A new skill, or a new type of creature: name the types, or subtypes such as `devil`, in `studies` of the skill. A creature may be known by several skills. Every hero takes their best.

   <!-- from: packages/rules-data/content/skills/knowledge-nature.yaml -->
   ```yaml
   studies: [animal, fey, monstrous humanoid, plant, vermin]
   ```

   A skill that replaces others with `replaces` gets what they studied. Nothing to do there.
5. A bonus only for this. Every such roll has the tag `recalling`:

   ```yaml
   id: feature.grave-reader
   name: Grave Reader
   text: +2 on Knowledge (Religion) to recognise the undead.
   kind: feat
   modifiers: [{ stat: skill.knowledge-religion, value: 2, when: { tag: recalling } }]
   ```
6. A story can tell without a roll, for example from a book: `{ do: tell-of, with: { creature: creature.ghoul, parts: 2 } }`. Without `parts` it is everything. It never takes knowledge away.
7. A window that shows it: `study(world, id)` reads a creature that stands there, `studyOf(content, key)` one that does not, and `knownOf(world, study)` says which parts the party knows. Always show the chance to hit, also for strangers. Knowing less must not hide what the player needs for a decision. The bestiary and the window in the fight do all of this already: [sort-the-bestiary.md](sort-the-bestiary.md).

## Check

```sh
pnpm validate
npx vitest run packages/rules/test/lore.test.ts packages/rules-data/test/lore.test.ts
pnpm dev      # begin a fight: the first lines of the combat log say who knows what, Y shows an enemy closely
```

## Pitfalls

- A creature of a type that no skill studies is never recognised. The test in `packages/rules-data/test/lore.test.ts` finds it.
- Features without a `text` do not appear among the abilities. So write one.
- `under` is about being the same kind, not about saving lines. A wolf and a dog share a lot, and still nobody learns about wolves from a dog.
- What the party knows is in the state, under `lore`, by the id of the creature. If you rename a creature, old saves forget it.
- `place` of the command `start-combat` is where the party says it has met them. A scene gives its name.
- `pnpm sim` and `pnpm balance` have no party that remembers anything, so nobody rolls there.
- These rolls take dice from the same row as all others. A test with a fixed seed may need another seed when a creature becomes known by another skill.
- Creatures made for a single fight by code, without a definition, are remembered by their own id.
