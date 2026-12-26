# Add a group or a faction

Use this to say who belongs together, who hates whom, and who stands with the party against a common enemy.

## Files

| File | What you do there |
|---|---|
| `scenes/<scene>.yaml` | `groups`: who belongs together here. `factions`: only for scenes without a story |
| `stories/<name>/*.yaml` | A group of the story is a faction too: give it `as` and `toward` |

## Steps

1. Describe the faction. `as` is what it thinks of the party, `toward` what it thinks of others.

   <!-- from: scenes/night-at-the-well.yaml -->
   ```yaml
   factions:
     raiders: { name: The raiders, as: foe, toward: { hungry: extreme } }
     hungry: { name: The hungry dead, as: extreme }
   ```

   In a story it is the same, and lasts through all its scenes:

   ```yaml
   # In a file of the story.
   - id: group.raiders
     name: The raiders
     as: foe
     toward: { group.hungry: extreme }
   ```

   | Word | Meaning |
   |---|---|
   | `ally` | Fights on the side of the party |
   | `neutral` | Stays out of it until somebody attacks |
   | `foe` | Attacks |
   | `extreme` | Attacks, and is so hated that lesser enemies make a truce to get rid of it |

2. Put the creatures into a group.

   <!-- from: scenes/night-at-the-well.yaml -->
   ```yaml
     - { key: gang, faction: raiders, members: [ulf, sten, chief, r1, r2, look1, look2], leader: chief }
   ```

   Whoever attacks one of them has all of them as enemies. Those who are further away come when they hear the fight.

3. One creature may think differently: `as: neutral` in its own entry. `as` in the entry of a group comes after that, and the faction last.

4. The story changes it with the effect `set-stance`:

   ```yaml
   do:
     - { set-stance: { faction: group.raiders, to: neutral } }
   ```

A truce is made by the rules: two sides that are only `foe` to each other don't touch each other as long as a side stands there that is `extreme` to both. When it has fallen, both get a round of warning. If somebody strikes before, the truce is broken. With three equal enemies, everybody fights for themselves.

## Check

<!-- from: packages/crpg/test/check.test.ts -->
```ts
  expect(faults({ groups: [{ key: 'g', faction: 'group.bandits', members: ['a', 'b'], leader: 'a' }] })).toEqual([])
```

```sh
npx vitest run packages/rules/test/sides.test.ts packages/crpg/test/meet.test.ts apps/studio/test/story.test.ts
```

## Pitfalls

- A group without a faction, or with one that nobody has described, is a mistake. The check says so.
- A truce needs `extreme` from both sides: `toward: { hungry: extreme }` of the raiders, and `as: extreme` of the dead toward the party.
- `leader` has to be one of the `members`.
