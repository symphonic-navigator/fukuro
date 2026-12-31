# Add a cantrip

Use this when casters should have another small spell that never runs out, or when a spell should make somebody tired, dazzle them, or give temporary hit points. Spells of level 1 and up are written the same way.

## Files

| File | What you do there |
|---|---|
| `content/spells/<name>.yaml` | The spell. In the engine: `packages/rules-data/content/spells` |
| `content/spell-effects/<name>.yaml`, `content/conditions/<name>.yaml` | What it leaves on somebody, if nothing there fits |

## Steps

1. Write the spell. A `0` under `lists` makes it a cantrip of that class. Everybody with that list has it at once, on every level and in every save: cantrips are never chosen, learned or prepared. Sorcerers use the list of the wizard.

   <!-- from: packages/rules-data/content/spells/jolt.yaml -->
   ```yaml
   target: { kind: creature, range: "25 + 5 * floor(caster.level / 2)" }
   attack: ranged-touch
   damage:
     - { dice: 1d3, type: electricity }
   spell: { lists: { wizard: 0 }, school: transmutation, descriptors: [electricity], resistance: true }
   ```

   Leave `resistance` out if spell resistance does not stop it, as with Acid Splash.
2. Whom it works on stands in `target`: `only: [undead]`, `maxHitDice: 4`. Then the player is told before the spell is wasted.
3. What it does to somebody is a feature. Look for one first: `feature.dazzled`, `feature.fatigued`, `feature.shaken`, `feature.dazed`. With `stacking: ignore` a second one changes nothing, not even how long it lasts.
4. Something for one roll ends itself after it:

   <!-- from: packages/rules-data/content/spell-effects/vigor.yaml -->
   ```yaml
   damage.dealt: { as: source, handler: end-feature, when: { tag: melee } }
   ```

5. Temporary hit points come with one handler at three moments. It gives them, takes back what is left when the time is over, and ends the feature once they are used up. `dice` and `bonus` say how many:

   <!-- from: packages/rules-data/content/spell-effects/virtue.yaml -->
   ```yaml
   feature.applied: { as: target, handler: temporary-hit-points, params: { bonus: 1 } }
   damage.dealt: { as: target, handler: temporary-hit-points }
   feature.ending: { as: target, handler: temporary-hit-points }
   ```

6. Two rules that few know: `can-charge: false` for whoever is too tired, and `flanks-for-enemies: true` for whoever helps the other side to flank. All others: [reference.md](../authoring/reference.md).
7. A game that does not want one of ours leaves it out, or gives it to other classes: [change-what-the-engine-brings.md](change-what-the-engine-brings.md).

## Check

```sh
pnpm validate      # also says if no enemy can tell what it is good for
npx vitest run packages/rules-data/test/cantrips.test.ts
pnpm sim --heroes wizard:1,cleric:1 --monsters "orc*3" --why
```

- It lies in the lower row of the action bar: what harms with the attack cantrips, what helps with the little blessings.
- A scroll and a wand of it exist by themselves: [add-scrolls-and-wands.md](add-scrolls-and-wands.md).

## Pitfalls

- It never runs out. One that helps can be [switched on for good](let-the-party-prepare.md) and is there at the beginning of every fight. So keep the bonus small.
- A small spell that helps with skills counts by itself in conversations, if the game has [help with rolls](help-with-a-roll.md). Enhanced Diplomacy makes every Diplomacy check of a party with a cleric easier by 2.
- Fear on top of fear makes it worse: somebody shaken who is shaken again is frightened.
