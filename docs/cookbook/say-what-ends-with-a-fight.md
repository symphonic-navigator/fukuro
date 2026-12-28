# Say what ends with a fight

Use this when you write a condition that takes somebody out of a fight, or when your game wants such conditions to run on afterwards. Without it, nobody of the party has to wait for sleep, paralysis or fear when the fight is over.

## Files

| File | What you do there |
|---|---|
| `packages/rules-data/content/conditions/<name>.yaml`, or `content/` of your game | The condition |
| `stories/<name>/settings.yaml` | `held: run-on`, if it shall go on |

## Steps

1. Write the condition as always. If one of its rules takes away actions, it ends with the fight, and there is nothing else to say. These rules count, if they have no `when`: `can-act: false`, `can-attack: false`, `can-move: false`, `can-cast: false`, `move-only: true`, `single-action: true`. The rule `control` always counts: [take-control-away.md](take-control-away.md).

   <!-- from: packages/rules-data/content/conditions/webbed.yaml -->
   ```yaml
   rules:
     - { rule: can-move, set: false }
   ```

2. Fear often only weakens. Give it the tag `fear`, and it ends as well. The tag `confusion` does the same:

   ```yaml
   kind: condition
   tags: [fear]
   modifiers: [{ stat: attack, value: -2 }]
   ```

3. For a curse that outlasts the fight, use the tag `lasting`. It also survives a night: [change-what-a-night-does.md](change-what-a-night-does.md).

4. For a game that wants all of it to run on until its time is over, write this into the settings of the story:

   ```yaml
   held: run-on
   ```

5. In code, `endFight` does it, with `held` in the `RunSettings` as the switch. If you end fights without it, call `freeAll`:

   <!-- from: packages/crpg/src/scene.ts -->
   ```ts
       freeAll(w, [...party])
   ```

## Check

- `npx vitest run packages/crpg/test/meet.test.ts` passes.
- `pnpm story check stories/<name>` finds nothing.
- In the Studio, let a hero fall asleep and win the fight. They stand up at once.

## Pitfalls

- What only weakens or hurts goes on: blindness, poison, bleeding, being entangled. So do blessings.
- A condition without a duration stays. The story uses that: whoever it knocks out does not wake up because a fight ends.
- It is for the party and their pets. Enemies who are left, and allies who are not in the party, sleep on.
- Traps and scripts can put somebody to sleep outside of a fight. That runs its time, until a fight ends.
