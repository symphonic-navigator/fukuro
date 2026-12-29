# Make fights easier or harder

Use this to make enemies duller or cleverer, weaker or stronger, to make wounds smaller, or to let more enemies come. And when you add another such number to the engine. Without any of it a fight goes by the rulebook.

## Files

| File | What you do there |
|---|---|
| `game.yaml` | `settings:`, for the whole game |
| `stories/<name>/settings.yaml` | Only what is different in this story |
| `scenes/<name>.yaml` | `reinforcement: true` on enemies who only come when more shall come |
| `content/**/*.yaml` | The tag `nasty` on spells and abilities that spoil the fun of a mild game |
| `packages/rules/src/odds.ts` | What bends the numbers of the rulebook for one side |

## Steps

1. Say it under `settings` in `game.yaml`:

   ```yaml
   settings:
     cleverness: 0.6            # 0.35 is dull, 1 as they are made, 2.6 nearly perfect
     tricks: false              # nobody uses what is tagged "nasty"
     enemy-rolls: -2            # on attacks, armor class, saves and maneuvers of enemies
     enemy-hit-points: 0.75     # a factor
     reinforcements: false      # those with "reinforcement" stay away
     damage-to-party: 0.6       # a factor, from wherever the damage comes
     critical-hits: half        # none, half or full
     karmic-dice: true          # after a streak of bad rolls the next ones are kinder
   ```

   [The reference](../authoring/story.md) lists them with their defaults. `falling`, `held` and `night` belong here too: [set-the-rules-of-the-house.md](set-the-rules-of-the-house.md).

2. Mark enemies who shall come only on a hard level. They need a place like everybody else, and may belong to groups, patrols and fights. With `reinforcements: false` nothing of them is there.

   ```yaml
     - { key: third-goblin, monster: creature.goblin, at: [9, 6], reinforcement: true }
   ```

3. Mark what a mild game shall not do to its players. Somebody can also be forbidden their tricks by themselves, with `values: { tricks: false }`: [say-how-enemies-think.md](say-how-enemies-think.md).

   <!-- from: packages/rules-data/content/spells/hold-person.yaml -->
   ```yaml
   tags: [nasty]
   ```

4. In code, hand the settings to `prepare`, and use `underSettings` when they change while somebody plays. It works in the middle of a fight: whoever has lost half of their hit points has lost half of them afterwards.

5. Another number of this kind: add it to `OddsSchema` in `packages/rules/src/state.ts`, read it in `packages/rules/src/odds.ts`, and use it in one place of the rules. Add the setting to `SettingsSchema` and `runSettingsOf`. A number nobody has changed must not stand in the state.

## Check

- `npx vitest run packages/rules/test/odds.test.ts packages/crpg/test/difficulty.test.ts` passes.
- `pnpm check` finds nothing.
- In a fight, the parts of an attack show a line "difficulty", and a wound says "10 by the rulebook, 6 by the difficulty".

## Pitfalls

- Enemies are all who do not belong to the side of the party, also bystanders and whoever is charmed right now.
- A blow that hurts at all hurts for at least 1.
- A reinforcement is an enemy and nobody else. A character of the story who is not there on most levels would break its quests, so the check does not allow it.
- Reinforcements come when a place is entered for the first time or again, never in the middle of it.
- `tricks: false` is about what enemies decide to do. A bite that paralyzes by itself still does.
