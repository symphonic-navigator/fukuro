# Stories in the Studio: click the innkeeper

*2026-12-26. Asked for by Chris: dialogues and the journal belong into the Studio. Marked **(call)**: a decision made while writing this; change it if you disagree.*

## Why

The story engine is complete, but only a terminal can play it. We want to walk into a tavern, click the innkeeper, talk, roll, fight, and read the journal, on the way to a first act that can be played from beginning to end.

**Goals**

- A scene can belong to a story. Then **Play** begins with walking around and not with initiative.
- The party walks where one clicks. A click on somebody walks there and begins to talk.
- A conversation shows who speaks, what can be said, who would roll, and the painted die with every bonus. The same die falls.
- A fight that begins in a conversation is fought at this very place, and then the conversation goes on.
- The journal, and saved games, everywhere: walking, talking, fighting.
- Mouse, keys, finger and controller.
- An agent can add a story and its scene with a recipe.

**Not now:** several scenes connected with each other, loot, trade, resting in the interface, a pathfinder for large worlds, spoken lines.

**Would be a failure:** a conversation that shows other numbers than the rules use; a story that can only be started from the editor of one machine; a second way to describe characters.

## Three ways, one choice

| | How | For | Against |
|---|---|---|---|
| **A. The scene knows who is who** | An entry of a scene says `character: character.innkeeper`, the scene says `story: tavern` | One place for looks and equipment, the editor shows it, the validator uses the same people | Scene and story have to fit; a test checks that |
| B. The story knows places | Characters have coordinates | A story is complete by itself | A story could only be told in one scene, and moving a chair would mean changing a story |
| C. A third file joins both | A table from one to the other | Both stay clean | One more thing to forget |

**A.** **(call)**

## How it works

- **`stories/<name>`** beside `scenes/`: YAML, `hooks.ts` and `words.ts` if it needs code, and a `host.ts` of three lines, so that `pnpm story check` plays it with the people of its scene.
- **Scene:** `story`; for creatures `character` and `away` (comes later, with the effect `arrive`); `spots`, places that open a dialogue or are a place of the story. Whoever has a `character` and no side is a bystander, and takes no part in fights until the story turns them hostile.
- **`packages/crpg/src/tale.ts`:** from a scene to the world of a story, who fights, and what is left after a fight. `walk.ts`: a way around walls and people, and places for those who follow. **(call)** The party walks together, and whoever is selected leads and speaks.
- **`apps/studio/src/story/tale.ts`:** one running story without React and without pixels: walking, talking, fighting, saving. Its state is the game of the story engine and where everybody stands, nothing else.
- **The interface** lies over the fight as layers of deeds. While somebody talks, the camera goes down to the two of them.
- Whoever is hostile and awake attacks as soon as a conversation is over. **(call)**
- A lost fight can be taken back to where it began. If the story says what comes after losing, one can also go on. **(call)**
- Creatures that belong to a character come, go and fight with them. Bystanders stand in the way during a fight.
- A won fight ends by itself after a moment, nobody has to confirm it (Chris, after playing). After a defeat the player decides.
- After a won fight, heroes who only fell get up with 1 hit point, and whatever lies on the ground is picked up. **(call)**, until resting and loot exist.
- One talks to somebody across a counter without walking around it. The camera of a conversation looks from the side and never through a wall.
- Everybody of the party can roll for an option; the best one is proposed. **(call)**, `who-rolls: player` in the settings of the story.
