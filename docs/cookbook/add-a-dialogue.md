# Add a dialogue

Use this when somebody has something to say, or when the player should persuade, lie, threaten or trade words.

## Files

| File | What you do there |
|---|---|
| any `.yaml` in the folder of the story | The character, the dialogue, states it changes |
| `settings.yaml` | Only for a new skill or fact, under `vocabulary` |

## Steps

1. Write the character and the dialogue. `pnpm story new character miller <folder>` writes both as a start.

   <!-- story: tavern -->
   ```yaml
   id: character.miller
   summary: The miller, who waters his flour and hopes that nobody talks about it.
   name: The miller
   groups: [group.townsfolk]
   dialogue: dialogue.miller
   ---
   id: state.miller-caught
   summary: The miller has admitted that he waters his flour.
   owner: world
   ---
   id: dialogue.miller
   summary: The miller is nervous about his flour.
   voice: character.miller
   start:
     - { to: beaten, when: { state: state.miller-caught } }
     - { to: greeting }
   nodes:
     - id: greeting
       lines:
         - { id: best-flour, text: Best flour in the valley. }
         - { id: they-talk, text: Whatever they say at the inn is a lie., when: { option: ask-for-rumors, was: chosen } }
       options:
         - id: accuse
           text: Your flour is half water.
           summary: The player accuses the miller of watering his flour.
           check: { skill: bluff, dc: 12, success: admits, failure: laughs }
         - { id: bye-miller, text: Good day., leave: true }
     - id: admits
       lines:
         - { id: puts-down, voice: narrator, text: "The miller puts the sack down, very slowly." }
         - { id: who-told, text: "Who told you? Please. I have debts." }
       effects: [{ set: state.miller-caught, to: true }]
       to: end
     - { id: laughs, text: Prove it., to: greeting }
     - { id: beaten, text: "Not so loud!", to: end }
   ```

2. Every option needs exactly one way on:

   | | |
   |---|---|
   | `to: node` | goes on there; `to: end` ends the conversation |
   | `leave: true` | ends it, and nothing can take this option away |
   | `check: { skill, dc, success, failure }` | a roll decides. A failure has to lead somewhere too. `skill` is a skill, or a bare ability such as `strength`. A natural 20 and a natural 1 can lead [elsewhere](let-a-roll-go-critical.md) |
   | `then: { won: node, lost: end, … }` | after a fight or another action that `effects` starts with `start:`. One entry per outcome |

3. Options with effects or a check need a `summary`: one sentence about what happens. Log and validator use it.

4. Tell what happens in the middle of the talk with `voice: narrator`. Such a line has no name and stands in italics, between what is said:

   ```yaml
   lines:
     - { id: not-me, text: "Water? In my flour?" }
     - { id: looks-away, voice: narrator, text: He looks at the river. The river looks away. }
     - { id: fine, text: "Fine. A little." }
   ```

   | Where | What it does |
   |---|---|
   | on a line | this line is told |
   | on a node | its `text` is told, and its lines, too, unless one has a `voice` of its own |

   One line is either said or told. A sentence with both is split: what is said, what happens, what is said. The person stays the one the player talks to: their picture stays, and checks count against them. Told lines are recorded with the voice of the narrator.

5. Let somebody do something while a line is said, with `gesture`. It is the name of a [movement](make-a-movement.md); `pnpm movement` lists them:

   ```yaml
   lines:
     - { id: welcome-back, text: "Our best customer!", gesture: curtsy }
     - { id: both-bow, voice: narrator, text: Everybody bows to everybody., gesture: { speaker: curtsy, character.miller: curtsy } }
   ```

   | Write | Who does it |
   |---|---|
   | `gesture: curtsy` | whoever says the line |
   | `gesture: { character.miller: curtsy }` | whoever is named, also several. `speaker` is the one of the party who talks |

   It works on a line and on a node with a `text`. It begins together with its line, with a recording or without, and happens once. It is only for the eyes: no condition can ask for it, and nothing waits for it.

   Say with `mood` which face somebody makes, so that nobody smiles at bad news. It shows on their portraits:

   ```yaml
   lines:
     - { id: he-is-dead, voice: character.miller, text: "Oh no. Is that him?", mood: { everyone: worried, character.miller: sad } }
   ```

   | Write | Whose face |
   |---|---|
   | `mood: sad` | whoever says the line |
   | `mood: { character.miller: sad }` | whoever is named, also several. `speaker` is the one of the party who talks |
   | `mood: { everyone: worried }` | everybody who is there. Whoever is named beside it has their own |
   | `mood: own` | takes it back: the face they always have |

   The faces are `calm`, `smile`, `sly`, `surprised`, `worried`, `sad`, `grim`, `angry` and `hurt`. A face stays until another one is named, or until the conversation ends. It works on a line and on a node with a `text`. Whoever is badly hurt looks hurt, whatever is said. A painted portrait shows a mood only if it has a look of that name.

6. Decide what the player sees while `when:` is not met: `unavailable: hide`, `grey`, or `explain` (with the reason). Hide what would give something away.

   A lamp, a lever or a notice board is a dialogue with `thing: true` and no `voice`. It needs no character, and a playthrough begins it with `{ talk: dialogue.lamp }`. `packages/crpg/examples/lighthouse` has one.

7. Let people like or dislike what is said: [keep-a-value-between-two.md](keep-a-value-between-two.md), [let-people-mind-deeds.md](let-people-mind-deeds.md).

8. Let people remember. These cost no state at all, because everything said is in the log:

   | Condition | Is met if |
   |---|---|
   | `{ option: accuse, was: chosen }` | the player said it |
   | `{ option: accuse, was: refused }` | they could have said it, and did not |
   | `{ option: accuse, was: never-offered }` | they never had the choice |
   | `{ happened: said, with: { node: admits } }` | this node was reached, so for example a check succeeded |

9. Say the hero's name, and she, he or they. The player decides both, so write a gap. It works in every text except names:

   <!-- story: tavern -->
   ```yaml
   id: character.ferrywoman
   summary: The ferrywoman, who has heard of the hero.
   name: The ferrywoman
   groups: [group.townsfolk]
   dialogue: dialogue.ferrywoman
   ---
   id: dialogue.ferrywoman
   summary: The ferrywoman gossips about the hero.
   voice: character.ferrywoman
   start: [{ to: gossip }]
   nodes:
     - id: gossip
       text: So you are <name>. They say <she/he/they> never <pays/pays/pay> for a boat.
       options:
         - { id: pay-ferry, text: <name> always pays., to: end }
         - { id: bye-ferry, text: Good evening., leave: true }
   ```

   Three forms, always in the order she, he, they. Do not forget the verb: "they pay". Any words fit, also none: `<sister/brother/friend>`, `know<s/s/>`. `<name>` is the main character, whoever talks; `<speaker.name>` and `<speaker.she/he/they>` are the one of the party who talks. For whole sentences of their own ask with `when: { fact: pronoun, of: main, is: she }`.

10. `pnpm story stamp <folder>`.

**Coming back to the same answers.**

A node with answers is often the place a conversation comes back to: ask, listen, ask the next thing. Normally its lines are said each time. With `coming-back: quiet` in the [rules of the house](set-the-rules-of-the-house.md) each line is said once in a conversation, and only the answers come back. A line whose `when` is met only later is said then. The next conversation begins anew. What stands in a node without answers is always said, because the player has asked for it.

A node can say otherwise with `coming-back: again` or `coming-back: quiet`. `again` is for what has to be heard every time, such as "Time is running out."

**What the hero does.**

An answer at a thing (`thing: true`) is a deed, such as "Knock.", and stands in italics, among the answers and in what was said. In a conversation with a person an answer is speech. `aloud: true` or `aloud: false` on the option says otherwise. The same word decides what is [recorded](give-a-story-voices.md).

**Two skills for one roll.**

If more than one skill could know it, name them all. Whoever rolls takes the one they are best at, and the option shows which one that is:

```yaml
check: { skill: [knowledge-planes, knowledge-religion], dc: 10, success: it-is-staff, failure: only-a-brand }
```

## Check

```sh
pnpm story check <folder>                    # no errors, nothing "never-reached"
pnpm story talk character.miller <folder>    # play it. "why" shows the reason for every option
```

The people who are present in the terminal and in the check are those listed in `here:` of the `casts` in `settings.yaml`. Add your character there.

## Pitfalls

- The name stands beside everything that somebody says in a row. So do not write what somebody does into their lines, also not in parentheses: "He looks away." reads as if the miller said it. Write `voice: narrator`.
- Whoever sits, or has a figure with clips of its own, such as a dog, leaves a `gesture` out. Only people shaped by sliders take movements.
- `pnpm story check` finds a misspelled movement if the story has a `host.ts` with `sceneHost`. With the reference host list them under `vocabulary: { gestures: [curtsy] }`, or nobody looks. The same goes for `mood` and `moods`.
- Somebody with their back to the party turns around as soon as the node or the dialogue has their `voice`. A conversation behind their back has no `voice`, and gives them one only on the node where they have noticed. A single line of theirs, such as one they mutter, turns nobody around.
- A line without a `voice` belongs to whoever has the node or the dialogue. Only in a dialogue without a `voice`, such as one with `thing: true`, it is told by itself.
- The window shows about six lines at once. What lies below shows as "More", and Space reads on. Better split a long node: `to:` the next one gives the player a "Continue".
- Everything in a conversation happens on a copy, and becomes real when it ends. Something given and taken back was never there. `commit: true` on a node makes everything before it real.
- Who of the party talks is said by `who-talks` in `game.yaml`. `leader`, the default: whoever goes first. `main`: always the main character, and the others [help](help-with-a-roll.md). Who rolls is another switch, `who-rolls`: [ask-for-a-skill-check.md](ask-for-a-skill-check.md). Choose `main` if your answers name companions, such as "Ann lifted the grate." Otherwise Ann may be the one who says it.
- With `who-talks: main` they walk up to people themselves. If the party has split up, whoever is selected goes there, and the main character still speaks. If they wait in another scene, nobody begins a conversation, and the game says why. What the story begins by itself is answered by whoever is there.
- Lines after a roll must not say who has rolled, if that can be anybody. `pnpm story check` warns with `anybody-rolled`.
- `speaker` in a condition is the character of the player who talks. Who talks to them is the `voice`.
- An option with a check can be tried once in the whole game. `once: no` changes that; then the player can roll until it works.
- What follows from a success goes into the `effects` of the node it leads to, not into those of the option: those happen in any case.
- Items and money that change hands are told by the game at once, at the side: "Received: Cellar key" (with its picture, before anything else that is told), "Given away: Beer", "Paid: 5 gp". In a dialogue with `thing: true` nobody is given anything, so what it takes is "Gone". So no line has to say it for the sake of the player. Before the conversation is over the game is not saved yet, and quests notice it only then, or at a node with `commit: true`.
- A node without options shows a lone "Continue". In a playthrough it is picked by itself; writing `continue` is allowed.
- Somebody with `killable: false` can still be knocked out or become hostile, and then nobody can talk to them.
- A node with `options` has no `to`, and the other way round.
- Texts with `: ` or ` #` in them need quotes, also inside of `{ }` a comma does.
