# Keep a value between two, with steps on it

Use this when somebody feels or owes something towards somebody: approval of companions, trust, fear, rivalry, debts, a romance, or who has met whom. Companions, people of the world and the main character all can have it, each towards each. Also use it to put steps on any other number, such as the fame of the party.

The engine knows no approval. It knows numbers that go from one character to another, and steps on them. What they are called, what moves them and what follows is yours.

## Files

| File | What you do there |
|---|---|
| any `.yaml` in the folder of the story | The state, what moves it, what hangs on it |
| nothing in `packages/story/src` | |

## Steps

1. Write the state. `owner: pair` makes it go from one to another. Each direction is a value of its own: Ann may like Bob, and Bob may not know that Ann exists.

   <!-- story: tavern -->
   ```yaml
   id: state.approval
   summary: How much somebody approves of somebody else.
   name: Approval
   owner: pair
   kind: number
   range: [-100, 100]
   starts:
     - { of: character.fiddler, toward: main, is: 10 }
   steps:
     - { id: loathes, name: Can't stand, from: -50, until: -40 }
     - { id: sour, name: Sour, from: -20, until: -10 }
     - { id: friend, name: Friend, from: 25, until: 18 }
     - { id: close, name: Close friend, from: 60, until: 50 }
   between: Getting along
   ---
   id: character.fiddler
   summary: A fiddler who travels with whoever goes somewhere.
   name: Fiddler
   killable: false
   dialogue: dialogue.fiddler
   ---
   id: dialogue.fiddler
   summary: The fiddler talks about the road, and about what she thinks of you.
   voice: character.fiddler
   start:
     - { to: last-word, when: { all: [{ state: state.approval, of: character.fiddler, toward: main, step: sour }, { option: heard-warning, was: never-offered }] } }
     - { to: hello }
   nodes:
     - id: hello
       lines:
         - { id: warm-hello, text: "There you are! I kept you a seat.", when: { state: state.approval, of: character.fiddler, toward: main, step: friend } }
         - { id: plain-hello, text: Yes?, when: { none: [{ state: state.approval, of: character.fiddler, toward: main, step: friend }] } }
       options:
         - { id: play-something, text: Play something for us., summary: You asked the fiddler to play., once: ever, effects: [{ change: state.approval, of: character.fiddler, toward: main, by: 15 }], to: hello }
         - { id: stop-that-noise, text: Stop that noise., summary: You called her music a noise., once: ever, effects: [{ change: state.approval, of: character.fiddler, toward: main, by: -30 }], to: hello }
         - { id: sell-the-fiddle, text: I have sold your fiddle., summary: You sold the fiddle., once: ever, effects: [{ change: state.approval, of: character.fiddler, toward: main, by: -45 }], to: hello }
         - { id: ask-for-the-song, text: What is the song you never finish?, when: { any: [{ state: state.approval, of: character.fiddler, toward: main, step: friend }, { quest: quest.the-song, is: active }] }, to: song }
         - { id: later, text: Later., leave: true }
     - { id: song, text: My mother's. I have forgotten how it ends., to: hello }
     - id: last-word
       text: One more like that, and you walk alone.
       options:
         - { id: heard-warning, text: I have understood., to: hello }
         - { id: walk-off, text: Hm., leave: true }
   ---
   id: reaction.fiddler-leaves
   summary: The fiddler has had enough and goes, but never without a warning.
   when: { all: [{ state: state.approval, of: character.fiddler, toward: main, step: loathes }, { option: heard-warning, was: chosen }] }
   effects: [{ fate: character.fiddler, becomes: departed }]
   ---
   id: quest.the-song
   summary: The fiddler tells a friend about the song she cannot finish.
   name: The Song Without an End
   start: { state: state.approval, of: character.fiddler, toward: main, step: friend }
   needs: [{ character: character.fiddler, because: She took the song with her. }]
   stages:
     - id: hear-it
       journal: She plays it when she thinks that nobody listens, and she always stops at the same place.
       objectives: [{ id: ask-her, text: Ask her about the song, done: { option: ask-for-the-song, was: chosen } }]
   outcomes: [{ id: heard, text: Now two of you know how it does not end. }]
   ---
   id: playthrough.a-friend-is-made
   summary: One deed is enough, because she liked you from the beginning.
   do:
     - { talk: character.fiddler, choose: [play-something, ask-for-the-song] }
   expect: [{ quest: quest.the-song, outcome: heard }]
   ---
   id: playthrough.she-warns-and-goes
   summary: She goes only after she has said so.
   do:
     - { talk: character.fiddler, choose: [stop-that-noise, sell-the-fiddle] }
     - { expect: [{ state: state.approval, of: character.fiddler, toward: main, step: loathes }, { fate: character.fiddler, is: alive }] }
     - { talk: character.fiddler, choose: [heard-warning] }
   expect: [{ fate: character.fiddler, is: departed }]
   ---
   id: playthrough.a-friend-is-lost
   summary: Whoever was a friend and is not any more can still ask about the song.
   do:
     - { given: state.approval, of: character.fiddler, toward: main, is: 25 }
     - { given: state.approval, of: character.fiddler, toward: main, is: 0 }
     - { talk: character.fiddler, choose: [ask-for-the-song] }
   expect: [{ quest: quest.the-song, outcome: heard }]
   ```

2. What the state can say:

   | Field | |
   |---|---|
   | `kind` | Any: `flag` for who has met whom, `set` for what somebody knows about somebody, `number` for how much |
   | `start`, `starts` | Where everybody begins, and who begins somewhere else |
   | `steps` | Only for numbers, with any owner. Reached at `from`, kept until the value is back beyond `until`, so nobody flickers at the edge. `from` above `until` leads up, below it down |
   | `between` | What players read while the value is on no step |

3. Change it, and ask for it. `of` is who feels it, `toward` whom it is about. Both take a character or a word such as `main`, `speaker` and `everyone`.

   ```yaml
   effects: [{ change: state.approval, of: character.fiddler, toward: character.innkeeper, by: -5 }]
   when: { state: state.approval, of: character.fiddler, toward: main, step: friend }
   ```

   Steps lie on top of each other: a close friend is a friend as well. For "a friend, but no close one" add `none: [{ …, step: close }]`.

4. Let something happen at the moment a step is reached or left. Every crossing is an event:

   ```yaml
   when: { happened: step, with: { state: state.approval, of: character.fiddler, toward: main, step: friend, is: reached } }
   ```

   That is once and for all: it has happened, whatever came later. If it matters how things stand **now**, ask for the state.

5. Somebody who leaves: a reaction with `fate: …, becomes: departed`, as above. The warning is a node at the top of `start`, and the reaction waits until it was heard. So nobody is gone without a word.

6. In code: `ctx.state('state.approval', 'character.fiddler', 'main')`, and in scripts `game.steps(…)` for the steps.

7. Know what the proof does. `pnpm story check` takes steps as given, like a cast: it plays every quest on every step that matters to it, and lets the steps change in between. It does not count the deeds, so there can be as many as you like. For you that means:

   - A quest may wait for a step before it **begins**.
   - Once it has begun, it must be possible to end it on every step, because nobody knows which deeds the player has done. Otherwise the check says `waits-for-step`. Give another way, or a lock-out.
   - `step-out-of-reach`: all deeds together do not lead to a step that somebody asks for.

   A bare number (`at-least: 25`) in a condition of the quest brings the counting back, and it doubles the work with every deed that can be done once. Ask for a step.

## Check

```sh
pnpm story stamp <folder>
pnpm story check <folder>     # "proven" for the quests that hang on it
pnpm story why state.approval <folder>
```

In the Studio: **Story** (F2) shows the value of everybody who comes along, with its step, and lets you change it.

## Pitfalls

- `set` has `to:` for the value. The other person is always `toward:`.
- Give deeds that move a value `once: ever`, or somebody will click their way to the top.
- Do not repeat in a flag what a step says already.
- What a hero **is**, and rules calculate with, such as good and evil, is a [leaning](add-a-leaning.md), and not a state.
- The IDs of the state and of its steps are written into saves. Do not rename them. The state can be renamed with `was:`.
- `pnpm story check` lets steps change between conversations. In the middle of one, only what its own deeds do is followed.
- Older games may have kept this with `owner: character`. How to bring their saves along: [bring-old-saves-up-to-date.md](bring-old-saves-up-to-date.md).
- Players see nothing of it until the state says so: [show-a-value.md](show-a-value.md).
