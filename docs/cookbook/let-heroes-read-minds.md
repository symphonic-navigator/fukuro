# Let heroes read minds

Use this when players should see what enemies have in mind: in a whole game, in one scene, or because of a spell or an item.

## Files

| File | What you do there |
|---|---|
| `game.yaml`, `stories/<story>/settings.yaml`, `scenes/<scene>.yaml` | `mind-reading: 1` |
| `packages/rules-data/content/…` | A feature that lets one hero read |
| `packages/crpg/src/insight.ts` | The sentences, for another language or tone |

## Steps

1. For a scene, or in the settings of a story, or under `settings` in `game.yaml` for the whole game:

   <!-- from: scenes/broken-fort.yaml -->
   ```yaml
   mind-reading: 1
   ```

   0 shows nothing. 1 shows what somebody wants to do and to whom, as a thought above the head. A thought that no longer holds is crossed out.

2. For one hero, raise the stat `mind-reading` with a feature. A spell, a ring or a class can grant it:

   ```yaml
   id: feature.open-ear
   name: Open Ear
   text: The thoughts of others are a little too loud.
   kind: spell-effect
   modifiers: [{ stat: mind-reading, value: 1 }]
   ```

3. Some have no thoughts to read. The dial `readable: false` keeps them silent, and players see "…".

## Check

```sh
pnpm sim --scene broken-fort --seed 1 --why      # what they think in full
npx vitest run packages/crpg/test/direct.test.ts
pnpm dev                                         # open "The broken fort" and attack
```

## Pitfalls

- What players read is the real plan, made before the turn. If it changes, that is because something has happened.
- Nobody reads the mind of somebody whom no hero sees.
- Thoughts name people as the enemy sees them, such as "the one in iron". Names would give away what it does not know.
