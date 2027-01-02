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
   | `everything` | `true`: the main character can also become somebody else: name, portrait, species with its traits, sex, looks, background and alignment. Without it they stay who they are. Companions always do: the story knows them |
   | `peoples` | With `everything`: the species there are, such as `[human, elf]`. Without it those of `chosen` in this scene, and if it says nothing, only the traits can change. What they are already is always among them |
| `who` | The character who learns. Without it: whoever talks. With `who-talks: main` that is always the hero of the player, so companions need an option of their own, see below |
   | `new-gear` | `true`: they get what their new class begins with. What they wore and held is gone, except for quest items. For somebody who has just joined, not for a teacher: every visit would bring new things |

2. With a price, ask for the money first, so that nobody is sent away at the last moment:

   ```yaml
   - id: again
     text: Teach me something else.
     summary: The player begins again at level 1 with other choices, for 200 gold.
     when: { fact: money, of: main, at-least: 200 }
     effects: [{ start: retrain, with: { gold: 200 } }]
     then: { done: well-done, left: another-time }
   ```

3. Nothing else is needed. This stays, unless the teacher teaches `everything`: name, looks, portrait, species and its traits, sex, background, alignment. This always stays: everything they carry, their experience, mythic paths, and spells that were copied into a book of the same class. This is open again: class, archetype, scores, feats, skills and spells.

   The hero is shown where they stand. Single things around them make way, and the camera takes the first side from which no wall, table or barrel of the landscape hides them.

   Whoever becomes another species leaves ears, tail and the eyes of the old one behind. Eyes that somebody has chosen stay.

4. Somebody gets up as another species? The story hears of it: the event `reborn` says `from`, `to`, and with `was` the pronoun from before. In a conversation no time goes by, so this line is only said right after it happened:

   ```yaml
   - id: after
     lines:
       - id: with-a-beard
         text: "You sat down as an elf. And now look at that beard."
         when: { all: [{ happened: reborn, with: { from: elf, to: dwarf } }, { none: [{ since: { happened: reborn, with: { from: elf, to: dwarf } }, at-least: { seconds: 1 } }] }] }
       - { id: better, text: "There. Much better." }
   ```

   In a playthrough: `{ report: reborn, with: { from: elf, to: dwarf, was: she } }` before the step `finish: retrain`.

5. In code it is one command, `retrain`, for tests and tools. `person` says who they are from now on. It does not ask for money.

6. Somebody joins, and the player may say what they are good at? Let them ask once, right after `join`. Name, face and story stay; class, scores, feats, skills and spells can change. Whoever wants them as they are picks the other answer. If they can join in two places, both start the same dialogue with `{ start: dialogue.what-mira-does }`.

   ```yaml
   # dialogue.what-mira-does, voice: character.mira
   - id: what-i-do
     text: I hit things. If you need something else, say so now.
     options:
       - { id: as-you-are, text: Stay as you are., to: good }
       - id: something-else
         text: What else could you be?
         summary: The player chooses class, scores, feats, skills and spells for Mira.
         effects: [{ start: retrain, with: { who: character.mira, new-gear: true } }]
         then: { done: that-is-me, left: good }
   - { id: good, text: Good., to: end }
   - { id: that-is-me, text: Then that is what I am now., to: end }
   ```

7. A teacher for companions: one option for each, with `when: { in-party: character.mira }`, `unavailable: hide` and `who: character.mira`. No `new-gear` there.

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
- With `everything` all facts about the main character can change: `ancestry`, `background`, `pronoun`, `alignment`. Where a story wants to know what somebody was when they came, it has to remember that in a state.
- Another alignment puts the leanings that decide about it back to where that alignment begins. Other leanings stay.
- Lines in which a companion shows what they can do stay as they are written. If one of them only fits a class, ask for it: `{ fact: class, of: character.mira, includes: fighter }`.
- Without `new-gear` armor and weapons stay on, even if the new class cannot use them well.
