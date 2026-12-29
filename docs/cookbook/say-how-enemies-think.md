# Say how enemies think

Use this when somebody should fight like a coward, a pack, a machine or a mastermind, whether it is a whole people or one person in a scene.

## Files

| File | What you do there |
|---|---|
| `packages/rules-data/content/kinds/<name>.yaml` | A kind: what a whole people is like. Kinds lie under each other |
| `packages/rules-data/content/traits/<name>.yaml` | A trait: a few dials with a name, for any kind or creature |
| `packages/rules-data/content/creatures/<name>.yaml` | `kind`, `traits`, `values` of a stat block |
| `scenes/<scene>.yaml` | The same fields on a group or on one creature |

## Steps

1. Look whether it is there already: `brute`, `archer`, `coward`, `pack-hunter`, `healer`, `booster`, `caster`, `guard`, `cunning` and `mindless` are ready-made traits. Kinds are `anything`, `humanoid`, `goblin`, `giant`, `animal`, `vermin`, `undead` and `hero`.

2. In a scene, put them on a group or on one creature. What is closer to the creature counts more: kind, stat block, group, creature.

   <!-- from: scenes/four-camps.yaml -->
   ```yaml
     - { key: gang, faction: gang, members: [scar, b1, b2, b3, b4], leader: scar, traits: [trait.coward], values: { courage: 0.3, teamwork: 0.8 } }
   ```

   <!-- from: scenes/four-camps.yaml -->
   ```yaml
     - { key: b4, name: Archer, hero: rogue 2, side: monsters, at: [4, 48], traits: [trait.archer] }
   ```

3. For a trait of your own, start with `pnpm new trait "Berserker"`. All dials are in [the reference](../authoring/reference.md#dials-of-a-mind). Name only those that differ.

   ```yaml
   id: trait.berserker
   name: Berserker
   text: Goes for the strongest, and forgets everything else.
   values: { hunts: strongest, strike: 1.8, caution: 0, tactics: 0.1, courage: 1, flees: false }
   ```

4. For a people of its own, start with `pnpm new kind "Hill Clan"`. `under` names the kind above it.

   ```yaml
   id: kind.hill-clan
   name: Hill Clan
   text: Proud, loud, and quick to follow whoever shouts the loudest.
   under: kind.humanoid
   traits: [trait.berserker]
   values: { teamwork: 0.7 }
   ```

   A stat block belongs to it with `kind: kind.hill-clan`. Without a word it belongs to the kind with the name of its `type`, such as `kind.undead`.

5. The difficulty makes everybody more or less clever: the setting `cleverness`, see [make-fights-easier-or-harder.md](make-fights-easier-or-harder.md). A value that must stay as it is goes into `pinned`. Zero stays zero anyway, so a zombie walks on "hard" as it does on "easy".

   <!-- from: packages/rules-data/content/traits/mindless.yaml -->
   ```yaml
   pinned: [temperature]
   ```

6. Whoever has a bow in the bag and likes to keep away takes it out by themselves, and the sword again when somebody stands before them.

7. Look at the result: `--why` says after every command what was weighed, with points and reasons.

   ```sh
   pnpm sim --heroes fighter:3,wizard:3 --monsters "orc*4" --seed 7 --why
   pnpm sim --heroes fighter:3,wizard:3 --monsters "orc*4" --runs 100 --difficulty hard
   ```

## Check

- `pnpm validate` says `all fine`. It knows every dial and its range.
- For scenes: `pnpm game . check`, and `pnpm map <scene> --settings --of <key>` shows every dial and who has set it.
- `npx vitest run packages/mind packages/crpg/test/minds.test.ts` passes.

## Pitfalls

- `courage` does nothing without `flees` or `begs`. Whoever has both runs first, and begs in a corner.
- Whoever flees or is spared is gone for good, and the story knows them as `departed`. If a quest wants somebody dead, the check asks you to accept `departed` too.
- `distance` belongs to those who shoot or cast. With a sword in hand it only makes them run around.
- A group with a `leader` strikes whom the leader names. If the leader falls, that is gone for a round. Wolves need no leader: `pack: true`.
