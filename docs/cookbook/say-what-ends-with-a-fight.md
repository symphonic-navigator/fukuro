# Say what ends with a fight

Use this when you write a condition that takes somebody out of a fight, or when your game wants sleep, paralysis and webs to end with the fight. Without it they run on until their time is over, as in the rulebook. Fear, charm, domination and confusion always end with it, because nobody can play them on the road.

## Files

| File | What you do there |
|---|---|
| `packages/rules-data/content/conditions/<name>.yaml`, or `content/` of your game | The condition |
| `game.yaml`, under `settings`, or `stories/<name>/settings.yaml` | `held: end`, if it shall be over with the fight |

## Steps

1. Write the condition as always. With `held: end`, it ends with the fight if one of its rules takes away actions, and there is nothing else to say. These rules count, if they have no `when`: `can-act: false`, `can-attack: false`, `can-move: false`, `can-cast: false`, `move-only: true`, `single-action: true`. The rule `control` always counts, whatever `held` says: [take-control-away.md](take-control-away.md).

   <!-- from: packages/rules-data/content/conditions/webbed.yaml -->
   ```yaml
   rules:
     - { rule: can-move, set: false }
   ```

2. Fear often only weakens. Give it the tag `fear`, and it ends as well, whatever `held` says. The tag `confusion` does the same:

   ```yaml
   kind: condition
   tags: [fear]
   modifiers: [{ stat: attack, value: -2 }]
   ```

3. For a curse that outlasts the fight, use the tag `lasting`. It also survives a night: [change-what-a-night-does.md](change-what-a-night-does.md).

4. Turn it on for the whole game under `settings` in `game.yaml`, or in the settings of one story:

   ```yaml
   held: end
   ```

5. In code, `endFight` does it, with `held` in the `RunSettings` as the switch. If you end fights without it, call `freeAll`:

   <!-- from: packages/crpg/src/scene.ts -->
   ```ts
       freeAll(w, [...party])
   ```

## Check

- `npx vitest run packages/crpg/test/meet.test.ts` passes.
- `pnpm story check stories/<name>` finds nothing.
- In the Studio, with `held: end`, let a hero fall asleep and win the fight. They stand up at once.

## Pitfalls

- `feature.prone` needs nothing from you: after a fight everybody who can act gets up, enemies too, whatever `held` says. Whoever cannot act yet follows as soon as they can. In code it is `standUp`.
- What only weakens or hurts goes on: blindness, poison, bleeding, being entangled. So do blessings.
- A condition without a duration stays. The story uses that: whoever it knocks out does not wake up because a fight ends.
- It is for the party and their pets. Enemies who are left, and allies who are not in the party, sleep on.
- Traps and scripts can put somebody to sleep outside of a fight. That runs its time, until a fight ends.
