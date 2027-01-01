# Give a weapon a name of its own

Use this when a weapon is called something else than in the rulebook: a bell clapper that is a heavy mace, a sword with a history. Players read below the name what it is, and the feats and the training for that weapon count for it.

## Files

| File | What you do there |
|---|---|
| `content/items/<name>.yaml` | The weapon, with `kind` |

## Steps

1. Is it an ordinary weapon and only the name is another one? Then no file is needed. Say the name where it lies: `items: [{ item: item.heavy-mace, name: "Father's Last Word" }]`. Go to step 4.
2. With a text, a price or magic of its own it gets a file. `kind` says which weapon it is in the rules:

   <!-- from: packages/rules-data/content/items/old-scimitar.yaml -->
   ```yaml
   weapon:
     { kind: item.scimitar, training: martial, hands: one, damage: 1d6, types: [slashing], crit: [20, 2] }
   ```

3. Write the other values as well: `kind` copies none of them, so the weapon may be better or worse than its kind.
4. That is all. Everything below follows from it:

   | Where | What one sees |
   |---|---|
   | Card in the bag, a chest, a shop | "Heavy Mace, simple one-handed weapon", if the name does not say it already |
   | The same card | Everybody of the party with a feat for it: "Weapon Focus: +1 to hit". Not with `show-fit: false` |
   | Card of the attack, wheel of the weapon sets | The kind, and the feats of the hero |
   | Choosing a feat for a weapon, for a new hero and with a new level | The kind once, with "Old Bell Clapper, in set I". What is in a weapon set of the hero comes first, with a gold line, then what lies in the bag. The card of the feat names the weapons in the sets too |

5. In a script or a window: `weaponKind(content, base)` is the kind, `weaponNames` the weapon and its kind, `weaponFeats(w, id, base)` what somebody has chosen for it. All three are in `@fukuro/rules`. `kindOfWeapon` and `featsFor` in `@fukuro/crpg` are the same in words.

## Check

```sh
pnpm validate
npx vitest run packages/crpg/test/fit.test.ts apps/studio/test/level.test.ts
```

## Pitfalls

- Without `kind` a weapon with a file of its own is a kind of its own: nobody's Weapon Focus counts for it, and it stands in the list of the feat.
- A kind is a weapon that has no `kind` itself.
- Something like a fishing rod is no weapon of the rulebook. It stays without `kind`.
