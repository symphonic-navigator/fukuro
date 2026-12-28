# Lose a companion for good

Use this when somebody of the party turns against it and does not come back: a curse has won, a betrayal, a rage without an end. They leave the party with all they wear and are its enemy, in the middle of a fight too.

## Files

| File | What you do there |
|---|---|
| `stories/<name>/…` | The effect `lose`, if the story decides |
| `content/` of your game, a feature | The handler `lose-hero`, if the rules decide |

## Steps

1. In a story, wherever effects may stand:

   ```yaml
   effects: [{ do: lose, with: { character: character.finn } }]
   ```

   They are berserk from then on and strike at whoever is closest. With `berserk: false` they keep a clear head and fight on the side of the enemies.

2. In the rules, at any moment that a feature can listen to. A leaning that has gone too far does it in the feature of its last step, see [add-a-leaning.md](add-a-leaning.md):

   ```yaml
   on:
     leaning.ended: { handler: lose-hero }
   ```

   `feature` is what stays on them, `feature.berserk` without a word, and `null` for a clear head. `side` is the side they fight on, `monsters` without a word.

3. Let the story know. The fact `lost` is true from then on, whoever has caused it:

   ```yaml
   when: { fact: lost, of: character.finn }
   ```

4. If there is a way back, the effect `join` is it. They are themselves again.

5. In code it is one call, inside of a change:

   ```ts
   turnAgainst(w, who, { feature: 'feature.berserk' })   // false: it was the main hero, and nothing has changed
   ```

## Check

- `npx vitest run packages/crpg/test/control.test.ts` passes.
- `pnpm story check stories/<name>` finds nothing.
- In the Studio, let it happen while the party walks. The lost one notices the party at the next look, and the fight begins.

## Pitfalls

- **The main hero is never lost.** The moment `hero.lost` is told with `main: true`, the log says it, and nothing changes. What it means is up to your game: a feature can listen to it.
- What the lost one carries in the bag stays: the bag belongs to the party. What they wear goes with them, until they are searched.
- Their pets go with them.
- A quest that needs them has to end another way. Ask for the fact `lost`, or the quest gets stuck.
- A companion in the reserve can be lost too. They are an enemy where they stand.
