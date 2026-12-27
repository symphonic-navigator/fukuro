# Add something to use in a fight

Use this for barrels that burn, rocks that fall, a catapult, an altar, a bell. Heroes and enemies use the same things in the same way.

## Files

| File | What you do there |
|---|---|
| `scenes/<scene>.yaml` | Add an entry to `objects`: `barrel`, `device` or `lever` |
| `packages/rules-data/content/actions/<name>.yaml` | What it does, if no action fits. In a game: `content/actions` |

## Steps

1. A barrel breaks, and then its action happens around it. Fire breaks it if it is `weak` to fire.

   <!-- from: scenes/broken-fort.yaml -->
   ```yaml
     - { kind: barrel, key: oil-1, name: Barrel of lamp oil, at: [18.5, 11.5], breaks: { hp: 5, weak: [fire], action: action.barrel-of-fire-oil } }
   ```

2. A device is worked by somebody next to it. `cost` says how long: `swift`, `move`, `standard`, `full-round`, or `1-round`, which works before their next turn and can be broken off.

   <!-- from: scenes/broken-fort.yaml -->
   ```yaml
     - { kind: device, key: catapult, name: Catapult, asset: prop.catapult, at: [31.5, 21.5], turn: 270, cost: 1-round, action: action.catapult-stone, breaks: { ac: 5, hp: 40, hardness: 5 } }
   ```

3. A lever sets other objects (`does`), or lets something happen at a fixed `target`, [x, y, height]. `uses` says how often. Pulling it is a move action unless `cost` says otherwise, and it is `down` afterwards, so a plan can ask for `object: { key: winch, is: down }`.

   <!-- from: scenes/broken-fort.yaml -->
   ```yaml
     - { kind: lever, key: winch, name: Winch of the old gate, at: [12.5, 10.5], action: action.falling-rocks, target: [20, 13, 0], uses: 1 }
   ```

4. Write the action like any other. Whoever is hit gets it, friend or foe:

   ```yaml
   id: action.swarm-of-bees
   name: Swarm of Bees
   text: The hive did not like that.
   target: { kind: burst, range: 0, size: 10 }
   save: { type: ref, dc: 13, effect: half }
   damage: [{ dice: 1d4, times: 3, type: piercing }]
   ```

   Something that takes several rounds has `rounds`, and `tags: [steady]` if a blow does not break it off:

   <!-- from: packages/rules-data/content/actions/dark-ritual.yaml -->
   ```yaml
   cost: 1-round
   rounds: 3
   ```

5. Minds work out what it is worth from the action. If they cannot, such as with a ritual or an alarm, say it with `worth` in hit points, on the action or on the object.

6. `hidden: true` keeps it from the heroes, `hidden: <key of a secret>` until they find that.

## Check

```sh
pnpm game . check                                    # "No mind can tell what ... is good for"
pnpm sim --scene <scene> --seed 1 | grep -i "barrel\|uses the"
npx vitest run packages/crpg/test/direct.test.ts packages/rules/test/things.test.ts
```

## Pitfalls

- Whoever stands in the fire counts, friends included. A mind lets go of the barrel if its friends are closer than you.
- The state of an object is saved. A broken barrel stays broken after the fight.
- A device without `action` is a prop.
