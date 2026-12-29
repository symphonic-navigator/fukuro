# Show players a value of the story

Use this when players should see a number that the story keeps: how much somebody likes them, how far a town trusts them, how close the storm is. Or when they should see only a part of it, or something that is not true.

A state is hidden until it says where it is shown. The engine never decides that for you. How to make the number: [keep-a-value-between-two.md](keep-a-value-between-two.md).

## Files

| File | What you do there |
|---|---|
| the `.yaml` of the state | `show:`, and `better`, `rises`, `falls`, `pretends` if you need them |

## Steps

1. Say where, and how:

   <!-- story: tavern -->
   ```yaml
   id: state.respect
   summary: How much somebody respects somebody else.
   name: Respect
   owner: pair
   kind: number
   range: [-50, 50]
   steps:
     - { id: mocks, name: Mocks you, from: -20, until: -15 }
     - { id: respects, name: Respects you, from: 20, until: 15 }
   between: Does not know what to think
   rises: nods
   falls: raises an eyebrow
   show:
     - { at: after-answer, as: reaction }
     - { at: beside-answers, when: learned }
     - { at: talk, as: step }
   ---
   id: character.smith
   summary: A smith who thinks highly of nobody.
   name: Smith
   dialogue: dialogue.smith
   ---
   id: dialogue.smith
   summary: The smith wants to know whether you can work.
   voice: character.smith
   start: [{ to: anvil }]
   nodes:
     - id: anvil
       lines: [{ id: can-you, text: Can you hold a hammer? }]
       options:
         - { id: hammer, text: Give it to me., summary: You worked for the smith., once: ever, effects: [{ change: state.respect, of: character.smith, toward: main, by: 8 }], to: anvil }
         - { id: go-on, text: Another time., leave: true }
   ---
   id: playthrough.an-hour-at-the-anvil
   summary: Work earns respect.
   do: [{ talk: character.smith, choose: [hammer] }]
   expect: [{ state: state.respect, of: character.smith, toward: main, at-least: 8 }]
   ```

   | `at` | Where that is |
   |---|---|
   | `after-answer` | A card above the conversation once the number has moved. Outside a conversation it is a message |
   | `beside-answers` | A small face at the answer, with an arrow, before the player chooses |
   | `talk` | Below the portrait of whoever is speaking |
   | `sheet` | The page of a hero |
   | `page` | The page Companions in the book: a chart, the closer the fonder, and what each of them remembers |

   | `as` | What players see |
   |---|---|
   | `number` | The number, the line with its steps, and how far it has moved. This is what you get if you say nothing |
   | `step` | Only the name of the step. After an answer: only when a step was reached |
   | `reaction` | Only that it went up or down, in the words of `rises` and `falls` |
   | `face` | For `beside-answers`, which is always a face with an arrow |

2. Decide what players know before they choose. `beside-answers` tells everything at once. With `when: learned` a face appears only for a deed the player has already seen that person mind. That works for [deeds](let-people-mind-deeds.md), not for a plain effect `change`.

3. Say which way is the good one. `better: lower` for a number that should stay small, such as suspicion, and `better: neither` if it is no matter of good and bad. It decides colors only.

4. Somebody who hides what they think: `pretends`. Players see the number held between the two bounds, and everything they could tell the truth from is kept from them. The story goes on with the truth.

   ```yaml
   pretends:
     - { of: character.smith, at-least: 10 }     # always friendly to your face
   ```

5. With `page` the book gets the page Companions. It is there as soon as there is somebody to read about: companions of the story, and whoever the player has moved. It says why, too, in the `summary` of the option that did it. So write that one for the player: "You gave Odo the last beer." A number of the whole party stands below the chart.

6. Show nothing at all: leave `show` out. The number works all the same, and players feel it in what people say.

7. Good and evil, and what else belongs to a hero, is a [leaning](add-a-leaning.md). There `shown: [after-answer]` or `shown: [sheet]` says the same.

8. Another look: copy the page and change it, [replace-a-page.md](replace-a-page.md). `talk` hands over `reactions`, `speaker.regards` and `minded` on every answer, `hero` hands over `regards`, and `companions` everything there is to know about people. A page of your own in its place: `pnpm new part companions`. `<Scale of={regard} />` draws the line.

9. For code of the engine or the Studio: `story.regards(game, place)`, `story.moves(game)`, `story.foreseen(talk)`. They hand out only what players may see at that place, already with `pretends`.

## Check

```sh
pnpm story stamp <folder>
pnpm story check <folder>
```

`cannot-show` names a place or a way that does not fit the state. `only-for-players` means that a condition asks for what players were shown: ask for the number or the step.

Then look at it. In the Studio press **Play**, talk to somebody and give the answer that moves it. The demo does all of it: Hedda and Odo in `scenes/dry-cellar-tavern.yaml`, with `stories/tavern/people.yaml`.

## Pitfalls

- A number is an invitation to calculate. If you want players to listen to people, take `step` or `reaction`.
- `rises` and `falls` come right after a name: "Smith nods". They are used only for what somebody thinks of the player.
- Not every answer needs a card. Small changes that come often are noise: show them `as: step`, then only a new step is told.
- Quests must not hang on what was shown. It is for the eyes only.
