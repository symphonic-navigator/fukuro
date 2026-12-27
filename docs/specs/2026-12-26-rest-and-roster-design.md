# Rest, camps and the roster

*2026-12-26. Asked for by Chris. What he decided is marked **[Chris]**. Marked **(call)**: a decision made while building; change it if you disagree.*

## A night

- The party rests where it stands, and nobody is moved. The designer can ask for a camp instead: the party is taken there, and back afterwards. **[Chris]**
- One night heals everything. **[Chris]** That is: all hit points, ability damage, negative levels and conditions. Spells and daily uses come back. The dead stay dead, and so does what is tagged `lasting`, such as a curse. **(call)** The night of the rulebook (1 hit point per level) is a switch: `night: rulebook` in the settings of a story.
- There is a hook before and one after, for each character. **[Chris]** Before: a plan of what the night will give back, which can be changed. After: anything.

| Who has a word | Before | After |
|---|---|---|
| a feature, item or curse | moment `rest.before` | moment `rest` |
| the game, in code | `night.before` in `words.ts` | `night.after` |
| the story | `preflight: { on: rest }`: forbid it, or lead to a dialogue | event `rested`: a reaction can start a talk or an attack |

- For content without code there is the handler `change-night`: a share of the hit points, what stays, what goes, no spells. A reaction with `again: true` fires every night, not only the first. **(call)**
- Everybody sleeps: those who came along, those at home, and pets.
- Not in a fight, and not while an enemy who can reach the party is within 60 feet. **(call)** Eight hours pass for the world too: guards walk on and calm down.

## Camps

A scene has `camps`: a place with a name and a radius. It has two jobs, and a designer can use either alone.

| Field of a scene | `anywhere` | `camps` | `nowhere` |
|---|---|---|---|
| `rest` | where they stand (default) | only at a camp; from elsewhere they can go there and back | never |
| `swap` | wherever they are | only at a camp (default) | only the story does it |

The same two words stand in the settings of a story, for all its scenes. How the player shall pick companions is still open **[Chris]**, so swapping is a property of a place: a camp in the wild and the door of a home base are the same thing, one entry in the scene.

## The roster

- `party` of the rules already knows `active`, `reserve` and `temporary`. The reserve is who stays at home.
- Loot and money are shared, and the bag counts everybody. **[Chris]** Built with the goods.
- Those at home stand around the camp marked `home` (or the first one). One can talk to them there. In a scene without a camp they are not seen.
- They take no part in fights, even if one breaks out beside them. **(call)**
- At least one has to come along. Temporary companions are not up for swapping. `party-size` in the settings limits how many come along; whoever joins a full party goes home. Without it there is no limit. **(call)**
- "This one never stays at home" is a rule of a story, not of the engine: `preflight: { on: swap, with: character.x }` with `forbid`.
- A story hears `comes-along` and `stays-home`, and has effects `bring-along` and `send-home`.

## In the Studio

One window, "Company": who comes along, who stays at home, and the night. It opens with a button, with N, with the wheel of the controller, and at a camp. After a night the screen is dark for a moment and says what everybody got back.

## Saves

No new format. The party was saved already; a visit to a camp is a new field of the world of the story, empty in older saves.

## Not now

Food, watches at night, camps built by hand, talks around the fire of their own. Reactions to `rested` carry the last one already.

## Falling and dying

*2026-12-27.*

- Heroes do not die in fights. Whoever falls gets up when the fight is over, with an injury that lasts until the next rest. Real death comes only through the story. **[Chris]**
- `heroes-killable: true` in the settings of a story brings back the death of the rulebook. Whoever only fell still gets up injured. **(call)**
- Falling is not dying in the rules either: with `partyCanDie: false` in a fight, a deadly blow, a lost last level or a spell that kills puts a hero on the ground, no deeper than where they would have died. So the log says "goes down", a healer can still help during the fight, and nothing that waits for a death goes off. **(call)**
- Whoever was helped up during the fight has no injury. Two injuries are not worse than one. Pets count as heroes, summoned creatures do not. **(call)**
- It is the same after fleeing, after a fight without a winner, and after a lost fight that the story goes on from. **(call)**
- Saves have one new word in a running fight. Older ones go on by the rulebook until that fight is over.
