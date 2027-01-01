# Let a chest be a monster

Use this for a mimic, or for anybody else who sits in a scene as a chest until a hero touches it.

## Files

| File | What you do there |
|---|---|
| `scenes/<scene>.yaml` | The chest, the creature that `poses-as` it, and a secret with its marks |
| `content/creatures/<name>.yaml` | Only for a version of your own: smaller, older, with another taste |

## Steps

1. Put a chest into the scene. It stays empty: nobody ever looks into it.

   ```yaml
   objects:
     - { key: dusty-chest, kind: chest, at: [12, 6], turn: 180 }
   ```

2. Add the creature. `poses-as` is the key of the chest. It stands where the chest stands and looks where the chest looks, so `at` does not count. What it has swallowed is its `loot` and `money`: the party finds that when it is beaten.

   ```yaml
   creatures:
     - { key: biter, monster: creature.mimic, at: [12, 6], poses-as: dusty-chest, money: 40, loot: [{ item: item.dagger }] }
   ```

3. Give attentive players a chance. A mimic has Disguise +30 as a thing, so hardly anybody sees through it with Perception alone. `tell` names a secret: whoever finds that knows what sits there.

   ```yaml
   secrets:
     - { key: drag-marks, name: Drag marks, at: [13, 7], dc: 14, text: Something heavy has moved here. By itself. }
   creatures:
     - { key: biter, monster: creature.mimic, at: [12, 6], poses-as: dusty-chest, tell: drag-marks }
   ```

   `tell` also works for somebody who `hides`.

4. Say how it goes on, if you like. Without a word from you:

   | What the party does | What happens |
   |---|---|
   | Opens it, unlocks it, picks the lock | It strikes first, and nobody is prepared |
   | Smashes it, because it is `locked` | It fights back, but nobody is surprised |
   | Sees through it | The creature is there to be seen. It goes on lying still: strike first, or leave it alone |
   | Fights somebody else beside it | It stays a chest |

5. A smaller or larger version is a creature `under` the mimic. Its figure is `figure.mimic`, with `size`, `wood`, `lid`, `metal`, `flesh` and `eyes`. Give the chest another `asset`, and it no longer looks like the mimic does.

   Chests from a model file (`add-an-asset.md`, with `opens`) need a mimic that wears the same file. Put this into `assets` of `code/index.ts`. With the `id` of ours every mimic of the game changes, with one of your own those that name it in their `look`:

   ```ts
   import { mimicFrom } from '@fukuro/game/figures'

   mimicFrom(engine, { id: 'figure.mimic', name: 'Mimic', file: 'chest.glb' })
   ```

   The lid is the node `lid` of the file, or the one you say as `lid`. Its origin lies in the hinge. The chest is as large as ours, or teeth and eyes sit beside it. `wood`, `lid` and `metal` of the look do nothing then.

6. For something sticky of your own, these are the pieces: `apply-on-hit` with `feature.stuck-fast`, `hold-weapon` with `feature.weapon-stuck`, the action handler `squeeze`, and `end-with-source`, which lets go of everybody when the creature is down. They are in `content/monster-abilities/adhesive.yaml` and `sticky-slam.yaml`.

## Check

```sh
npx vitest run packages/crpg/test/meet.test.ts -t "a chest that is none"
npx vitest run packages/rules-data/test/mimic.test.ts
pnpm sim --heroes fighter:4,cleric:4,rogue:4 --monsters mimic --runs 50
```

In the Studio: play the scene and open the chest.

## Pitfalls

- A mimic has Challenge 4 and holds the weapons of whoever strikes it. It wins nine times out of ten against three heroes of level 2. Measure it.
- Put nothing into it that a quest cannot do without: nobody has to open a chest.
- Players who were bitten once will look at every chest. One in a game is a joke, five are a habit.
- The rulebook lets nobody pull free while the mimic lives, unless strong alcohol dissolves the glue. Here a combat maneuver or Escape Artist against its combat maneuver defense is enough, as with every grapple.
- A save from before the creature was added has only the chest. It opens like any other, and it is empty.
