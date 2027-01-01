# Say what kind of land a scene is

Use this so that somebody can be at home there: a ranger with the favored terrain Forest is quicker and sees more in a forest. Or when a feature of yours shall work only in the snow, or only below ground.

## Files

| File | What you do there |
|---|---|
| `scenes/<name>.yaml` | `terrain`: a list, because a ruined town in a swamp is both |
| `content/class-features/favored-terrain.yaml` | `asks`: the kinds of land there are to choose from |
| `content/**/<name>.yaml` | The condition `terrain`, in a feature of your own |

## Steps

1. **The scene.** Without the line nobody is at home there.

   ```yaml
   terrain: [forest]
   ```

   The rulebook has `cold`, `desert`, `forest`, `jungle`, `mountain`, `plains`, `planes`, `swamp`, `underground`, `urban` and `water`. Rooms and cellars of a town are `urban`, caves and dungeons `underground`, heaven and hell `planes`.

2. **A feature that depends on it.** `$choice` is the land that was chosen for it, and a name is that land.

   <!-- from: packages/rules-data/content/class-features/favored-terrain.yaml -->
   ```yaml
     - { stat: initiative, value: 2, when: { terrain: $choice } }
   ```

3. **A land of your own**, such as the inside of a whale: change the feature in the content of your game, and use the name in your scenes.

   ```yaml
   change: feature.favored-terrain
   asks: { whale: { name: Inside of a whale } }
   ```

   More about `asks`: [let-a-feature-be-for-something.md](let-a-feature-be-for-something.md).

## Check

```sh
npx vitest run packages/rules-data/test/hunters-bond.test.ts packages/crpg/test/check.test.ts    # in the engine
```

The Studio says so if nothing in the rules knows the name. While you play, click the roll for initiative in the combat log: it names Favored Terrain with its +2.

## Pitfalls

- It holds for the whole scene. A cave under a forest that is a scene of its own says `underground`.
- It is not the ground of single squares: mud and ice are in [paint-the-ground.md](paint-the-ground.md).
- Give players places where their choice counts. Whoever chose Water and never sees a river was given nothing.
