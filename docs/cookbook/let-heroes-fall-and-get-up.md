# Let heroes fall, and get up again

Use this to change what becomes of heroes who fall in a fight, or to let one die in the story. Without it fights kill, as in the rulebook. Whoever still lies on the ground at the end of a fight, but is not dead, gets up with 1 hit point and is injured until the next rest.

## Files

| File | What you do there |
|---|---|
| `game.yaml`, under `settings`, or `stories/<name>/settings.yaml` | `falling`: what becomes of heroes who fall. `enemies-falling`: the same for enemies |
| `stories/<name>/*.yaml` | The effect `fate`, for a death that belongs to the story |
| `packages/rules-data/content/conditions/injured.yaml` | What an injury costs, for all games |

## Steps

1. A hero dies at minus their Constitution, and stays dead. For a milder game write this under `settings` in `game.yaml`, or into the settings of one story:

   ```yaml
   falling: injured
   ```

   | `falling` | Whoever falls in a fight |
   |---|---|
   | `dies` | Dies at minus their Constitution. That is the default |
   | `second-time` | Gets up injured. Whoever is injured already and still lies there at the end of a fight is dead |
   | `injured` | Always gets up injured. Only the story lets them die |
   | `unhurt` | Gets up as if nothing had happened |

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

5. In code, start the fight with `beginFight` and end it with `endFight`; they do all of this. `falling` in the `RunSettings` is the switch. If you run fights without them, pass `partyCanDie: false` to `start-combat`, and call `helpUp` when the fight is over:

   <!-- from: packages/crpg/src/scene.ts -->
   ```ts
       helpUp(w, [...party], options.settings?.falling)
   ```

6. Enemies go by the rulebook too: at 0 they are disabled, below it they lie there bleeding, and die at minus their Constitution. For a simpler game, where a beaten enemy is a dead one:

   ```yaml
   enemies-falling: dies
   ```

   It is for everybody the party fights against. Heroes, their pets and friends of the party keep their rules. Whoever fights on below zero does so until minus their Constitution, and a troll still needs fire. In code of your own call `setFoesDie(w, 'heroes')`.

7. Somebody who shall never lie there, let alone die, such as a dog everybody loves, has had enough instead. The rule `gives-up` names the condition that takes hold of them in place of falling. It needs the tag `out-of-it`:

   ```yaml
   # content/conditions/offended.yaml
   id: feature.offended
   name: Offended
   text: Has had enough, and looks the other way.
   kind: condition
   tags: [out-of-it]
   serious: true
   rules: [{ rule: can-act, set: false }, { rule: threatens, set: false }]
   ```

   ```yaml
   # In a feature of theirs
   rules: [{ rule: gives-up, set: feature.offended }]
   ```

   They sit where they stood, nobody can hurt them, enemies leave them alone, and they do not bleed. Any healing wins them over again. After the fight they get up with 1 hit point and without an injury. It counts by every setting, also with `falling: dies`. An animal with a pose `sit` sits, others are drawn lower: [add-a-creature-model.md](add-a-creature-model.md).

How the others keep somebody from bleeding to death: [help-the-dying.md](help-the-dying.md).

## Check

- `pnpm story stamp stories/<name>` and `pnpm story check stories/<name>` find nothing.
- `npx vitest run packages/rules/test/falling.test.ts packages/crpg/test/meet.test.ts` passes.
- In the Studio, lose a hero and win the fight. The card at the bottom shows a plaster, and a message says who is injured. Rest with N: "no longer injured".

## Pitfalls

- With everything but `falling: dies`, only `active` and `temporary` members of the party and their pets are safe. Allies who are not in the party, and summoned creatures, die as always.
- Whoever is healed during the fight and stands at its end has no injury. That is what a healer is for.
- First aid does not spare them the injury, unless the game says so: `spares` in [help-the-dying.md](help-the-dying.md).
- Two injuries are not worse than one.
- With `enemies-falling: dies` a story hardly ever finds an enemy unconscious after a fight. Somebody who has to live gets `killable: false`.
- After a lost fight the story goes on from, the heroes get up with 1 hit point too. If their enemies still stand there, the next fight begins at once. Let the story move the party or the enemies.
- `start-combat` on its own goes by the rulebook, and so do `pnpm sim` without a scene and `pnpm balance`.
