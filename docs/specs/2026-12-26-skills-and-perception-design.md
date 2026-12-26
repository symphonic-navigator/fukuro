# Skills, checks and hidden things

*Status: decided by Chris on 2026-12-26 (the list of skills, how a game changes it, hooks for quests and dialogues, agentic first). The rest is how it was built.*

## Why

Heroes should notice things when they enter a room, by a roll. Quests and dialogues will ask for skill checks as well, so checks have to work for everyone, not only in fights.

## Decisions

| # | Decision | By | Why |
|---|---|---|---|
| 1 | All 35 skills of the rulebook are the base | Chris | A game can take away more easily than add |
| 2 | A game can drop skills, merge several into one, and define its own, with TypeScript behind them | Chris | Fewer skills are easier to play, and a special game needs special skills |
| 3 | Every extension point has a recipe for agents | Chris | The engine is agentic first |
| 4 | Skills are content (`skill.`), not a table in the engine | build | Then dropping, merging and inventing is one pack, and old content goes on working |
| 5 | Code of a skill hangs on `check.before` and `check.after`, like that of features | build | One way to write hooks, not two |
| 6 | Quest and dialogue system untouched | Chris | Chris designs it first. It can use the command `check` and the event `found` |

## How it fits together

- **A skill** has an ability, says whether armor gets in the way and whether it needs training, may replace others, and may have listeners.
- **A name** such as "climb" is looked up once, in `content.skill()`. It leads to the skill, to the one that replaced it, or to null.
- **A check** is `skillCheck()` on the world: the skill's code, the features, the roll, the features, the skill's code.
- **A secret** is a part of the saved state, not of the scene: what has been found stays found.
- **Noticing** never asks a question, because that would give the secret away. A failed roll is shown by default, without what was missed (decided by Chris on 2026-12-26). Each skill, and each hidden thing, can keep its rolls hidden: `passive: hidden`.

## Left out

Traps that go off, monsters that hide, taking 10 and 20, helping, opposed checks, looking around while walking freely (there is no walking outside of fights yet).
