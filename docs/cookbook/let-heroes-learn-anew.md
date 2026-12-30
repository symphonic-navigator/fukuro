# Let heroes learn everything anew

Use this when somebody in your game shall be able to undo what a player has chosen: a teacher, a fountain, a very patient librarian. The hero goes back to level 1 with other scores, another class, other feats, skills and spells, on the same screen on which heroes are made. Then the levels are taken again.

## Files

| File | What you do there |
|---|---|
| the dialogue of the teacher | One option that starts `retrain` |
| `content/hero-kinds/<name>.yaml` | Which classes there are to choose from: [let-the-player-make-a-hero.md](let-the-player-make-a-hero.md) |

## Steps

1. Start it from a dialogue. `done` is where the conversation goes on afterwards, `left` is for whoever would rather stay as they are.

   <!-- from: stories/ford/ford.yaml -->
   ```yaml
      - id: begin-anew~8b0inr
        text: Could I learn to count that far?
        summary: Whoever asks begins again at level 1 with other choices, for nothing. Their experience stays.
        effects: [{ start: retrain }]
        then: { done: counted, left: hello }
   ```

   | Parameter | Meaning |
   |---|---|
   | `gold` | What it costs. The party pays when the player says yes at the end, not before. Without it: nothing |
   | `who` | The character who learns. Without it: whoever talks, so a player can bring anybody of the party |

2. With a price, ask for the money first, so that nobody is sent away at the last moment:

   ```yaml
   - id: again
     text: Teach me something else.
     summary: The player begins again at level 1 with other choices, for 200 gold.
     when: { fact: money, of: main, at-least: 200 }
     effects: [{ start: retrain, with: { gold: 200 } }]
     then: { done: well-done, left: another-time }
   ```

3. Nothing else is needed. This stays: name, looks, portrait, species and its traits, sex, background, alignment, everything they carry, their experience, mythic paths, and spells that were copied into a book of the same class. This is open again: class, archetype, scores, feats, skills and spells.

   The hero is shown where they stand. Single things around them make way, and the camera takes the first side from which no wall, table or barrel of the landscape hides them.

4. In code it is one command, `retrain`, for tests and tools. It does not ask for money.

## Check

```sh
pnpm story check stories/<name>
npx vitest run packages/rules-data/test/retrain.test.ts apps/studio/test/anew.test.ts
pnpm dev               # "The fire at the ford", Play, talk to Iselin by the fire
```

When the conversation is over, the screen for new levels opens, and after it the page on which spells are prepared.

## Pitfalls

- Put the option into a conversation that has little else to prove. In a dialogue on which a quest depends, every new option multiplies the situations the check has to try.
- Conditions on `class` or `level` can be true before and false afterwards. Until the levels are taken again the hero is at level 1.
- Armor and weapons stay on, even if the new class cannot use them well.
