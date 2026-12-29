# Speech bubbles, quests of parts, and a word before a step

The player sees who has something to say, what belongs to what in the journal, and what a step would cost. Recipes: `show-who-has-something-to-say.md`, `make-a-quest-of-parts.md`, `ask-before-a-step.md`.

## Decisions

- **A bubble belongs to the dialogue** and is computed from its condition. No state, nothing in the save. Companions who want to talk at a rest (`wants-to-talk`) keep their own system, because they wait in a line; both show the same sign.
- **A part is a quest** with `part-of`. So everything a quest can do, a part can do: fail, need people, be proven. It begins only while its main quest runs, and ends with it.
- **Names have conditions.** The save keeps which names the player has seen, so the journal can say what it was called until now. Other quests and conditions know the ID, never the name.
- **Nobody keeps a list of what breaks what.** Before a step the engine runs it on a copy of the game, and the quests judge as always. Those of the journal that are failed afterwards are named. A quest has words of its own for that, or keeps quiet for a surprise.
- **One question.** What the story asks and what would fail stand together, with one yes and one no.
- **"No" changes nothing.** The step has not begun yet.
- **On by default,** because it only tells what the game does anyway. `warn-of-failing: false` turns it off.

## Limits

- It sees what fails at once. What merely becomes impossible later is for the author to say, and for `pnpm story check` to find.
- The other scene is not loaded for the trial: conditions about who stands there see those who are here.
- It works for leaving a scene, a rest and a swap. Choices in a dialogue do not warn: there, the text is the warning.
