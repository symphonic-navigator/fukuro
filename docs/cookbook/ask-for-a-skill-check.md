# Ask for a skill check

Use this when a dialogue, a quest, a trap or a spell wants to know whether somebody can do something: persuade the guard, read the runes, jump the gap, kick in the door.

## Files

| File | What you do there |
|---|---|
| a dialogue of the story engine | Nothing here: write `check:` in the option, see [add-a-dialogue.md](add-a-dialogue.md) |
| your own code | Run the command `check` and read the event |
| a handler in `packages/rules-data/src/handlers` | Call `ctx.skillCheck()`, if the check is part of an ability |
| nothing in `packages/rules` | The hooks below are there |

## Steps

1. From outside of the rules, run the command. It works in a fight and outside, and costs no action.

   <!-- from: packages/rules-data/test/cookbook/ask-for-a-skill-check.test.ts -->
   ```ts
   const ask: AnyCommand = { type: 'check', actor: speaker, skill: 'bluff', dc: 20, tags: ['dialogue'] }
   const problem = whyNot(state, ask, content) // null, or a sentence such as "needs training in Linguistics"
   let result = execute(state, ask, content)
   // A feature may offer to roll again. Show the question and go on with the answer.
   while (result.status === 'question') result = answer(result.state, result.question.options[0]!.id, content)
   if (result.status === 'rejected') throw new Error(result.reason)
   const check = result.events.find((e) => e.type === 'check')!
   // Keep result.state: the dice have moved on. check.success says how the story continues.
   ```

2. From a handler, call it directly.

   <!-- from: packages/rules-data/test/cookbook/ask-for-a-skill-check.test.ts -->
   ```ts
   const { success } = ctx.skillCheck(ctx.self, 'sense-motive', 12)
   ```

   The result also has `natural`, `bonus`, `total`, `dc` and `parts`. Options: `target` (the other side), `tags`, `unseen: true` for a roll that nobody should hear of, and `twenty: true` or `one: true` if a natural 20 always succeeds or a natural 1 always fails. The command `check` takes these two as well.

3. To show the bonus before anyone decides, read `w.stat(actor, 'skill.bluff')`: `total`, and `parts` for where it comes from.

4. Where no skill fits, ask for a bare ability: `strength`, `dexterity`, `constitution`, `intelligence`, `wisdom` or `charisma` in place of the skill. That works everywhere, also in the `check:` of a dialogue. There are no ranks and no armor penalty in it.

   ```yaml
   check: { skill: strength, dc: 18, success: door-breaks, failure: door-holds }
   ```

   Its id, its stat and its tag are `ability-check.str` and so on, and it also has the tag `ability-check`. What counts for `skill.all` does not count here. `checkKind(content, 'strength')` gives id, name and tags of anything that can be checked.

5. To bend checks from a feature, listen at `check.before` and `check.after`. The tags of a check are `skill`, the id of the skill, its own tags such as `knowledge`, and what you pass in. So a feature can help only in dialogues:

   ```yaml
   id: feature.silver-tongue
   name: Silver Tongue
   text: +2 on Bluff and Diplomacy, as long as nobody draws a sword.
   kind: feat
   modifiers:
     - { stat: skill.all, value: 2, when: { all: [{ tag: [skill.bluff, skill.diplomacy] }, { tag: dialogue }] } }
   tags: [dialogue]    # some definition has to have a tag before others may ask for it
   ```

6. In a conversation the game decides who rolls, with `who-rolls` in `game.yaml`. One option can decide otherwise with `who` in its `check`.

   | `who-rolls` | Who rolls |
   |---|---|
   | `best`, the default | Whoever of the party is there and has the best chance. On equal chances whoever talks |
   | `by-skill` | Whoever talks, for skills with the tag `talking`: Bluff, Diplomacy, Intimidate. The best one for all others and for bare abilities |
   | `speaker`, `main` | Whoever talks; the main character |
   | `player` | Whom the player picks |

   The answer shows who would roll, and with which bonus. An animal that comes along can be one of them: `rolls-along` in [give-somebody-a-companion.md](give-somebody-a-companion.md).

   Nobody persuades themselves. If the party talks to one of its own, the `voice` of the dialogue, that companion never rolls with a skill of talking. For a skill without that tag, such as Sense Motive, write `who: main`.

7. If anybody may roll, no line may depend on who it was: it is recorded once. So after such a roll the narrator tells what happens, in neutral words, or the other person answers without a name. The hero still says the answer that was picked. When somebody else rolls for them, the narrator says so first. That is one line for the whole game, for hired companions too:

   ```yaml
   # game.yaml
   settings:
     who-talks: main
     who-rolls: best
     steps-in: [{ id: steps-in~k3v8qa, text: "Your companion steps in to help." }]
   ```

   A companion can have lines of their own, which go before it. `for` names skills or kinds of skills: the tags of skills such as `talking` and `knowledge`, or `ability-check`. `pnpm story stamp` gives them their IDs in the files of a story. In `game.yaml` write six letters or digits of your own after the `~`, and never change them.

   <!-- story: tavern -->
   ```yaml
   id: character.ann
   summary: Ann, who comes along.
   name: Ann
   steps-in:
     - { id: ann-steps-in, text: "Ann steps in to help." }
     - { id: ann-smiles, for: [bluff, diplomacy], text: "Ann smiles, and takes over." }
   ```

   Nobody has to remember this. `pnpm story check` and the Studio warn:

   | Warning | What to do |
   |---|---|
   | `anybody-rolled` | A line right after the roll is said by the hero or a companion, or names one of them. Give it to the narrator. If it is right whoever has rolled, write `whoever-rolled: true` on the line. A line whose `when` asks for the `roller` is left alone |
   | `nobody-steps-in` | Somebody else may roll for the main character, and nothing says so. Add `steps-in` |

   Companions are those who join in the story, and those whom a condition asks for with `in-party`. The check looks at the node the roll leads to, and at what this node lets somebody call out with `say`. What comes after that is up to you.

| Hook | What it is for |
|---|---|
| command `check`, event `check` | Ask for a check; know how it went. `check` in the event is the id of the skill, or `ability-check.str` |
| `whyNot(state, command, content)` | Gray out an option, and say why |
| moments `check.before`, `check.after` | Features and skills that change checks |
| event `found`, moment `secret.found`, `state.secrets[id].found` | Something hidden has been found, see [hide-something.md](hide-something.md) |

## Check

```sh
npx vitest run packages/rules-data/test/cookbook   # all green
pnpm typecheck
```

## Pitfalls

- Use `result.state` from then on. With the old state the same check always rolls the same number.
- `rejected` is not a failed check. The creature could not even try, for example because it needs training.
- A game can drop or merge skills. The event names the skill that was really used, which may not be the one you asked for.
- In a conversation the party can help before the roll, and roll again after it, if the game wants that: [help-with-a-roll.md](help-with-a-roll.md).
- Never roll a die yourself and never use `Math.random()`: saved games would go on differently.
