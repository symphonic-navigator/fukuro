# Let heroes fall, and get up again

Use this to change what becomes of heroes who fall in a fight, or to let one die in the story. Without it nobody of the party dies in a fight: whoever still lies on the ground at its end gets up with 1 hit point and is injured until the next rest.

## Files

| File | What you do there |
|---|---|
| `stories/<name>/settings.yaml` | `heroes-killable: true`, if fights shall kill heroes |
| `stories/<name>/*.yaml` | The effect `fate`, for a death that belongs to the story |
| `packages/rules-data/content/conditions/injured.yaml` | What an injury costs, for all games |

## Steps

1. For real death by the rulebook, write this into the settings of the story. A hero then dies at minus their Constitution, and stays dead. Whoever only fell still gets up injured.

   ```yaml
   heroes-killable: true
   ```

2. To let a companion die in the story, whatever the settings say, use an effect in a dialogue or a reaction:

   ```yaml
   effects: [{ fate: character.brana, becomes: dead }]
   ```

   With `killable: false` on the character, or `npcs-killable: false` in the settings, they fall unconscious instead.

3. To change what an injury does, change its modifiers. It ends with the next rest, also with `night: rulebook`.

   <!-- from: packages/rules-data/content/conditions/injured.yaml -->
   ```yaml
   modifiers:
     - { stat: attack, value: -2 }
   ```

4. Let a story ask for it. The fact `feature` holds all conditions:

   ```yaml
   when: { fact: feature, of: character.brana, includes: injured }
   ```

5. In code, start the fight with `beginFight` and end it with `endFight`; they do all of this. `heroesKillable` in the `RunSettings` is the switch. If you run fights without them, pass `partyCanDie: false` to `start-combat`, and call `helpUp` when the fight is over:

   <!-- from: packages/crpg/src/scene.ts -->
   ```ts
       helpUp(w, [...party])
   ```

## Check

- `pnpm story stamp stories/<name>` and `pnpm story check stories/<name>` find nothing.
- `npx vitest run packages/rules/test/falling.test.ts packages/crpg/test/meet.test.ts` passes.
- In the Studio, lose a hero and win the fight. The card at the bottom shows a plaster, and a message says who is injured. Rest with N: "no longer injured".

## Pitfalls

- Only `active` and `temporary` members of the party and their pets are safe. Allies who are not in the party, and summoned creatures, die as always.
- Whoever is healed during the fight and stands at its end has no injury. That is what a healer is for.
- Two injuries are not worse than one.
- After a lost fight the story goes on from, the heroes get up with 1 hit point too. If their enemies still stand there, the next fight begins at once. Let the story move the party or the enemies.
- `start-combat` on its own goes by the rulebook, and so do `pnpm sim` without a scene and `pnpm balance`.
