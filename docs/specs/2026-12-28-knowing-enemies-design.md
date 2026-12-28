# Knowing one's enemies

*2026-12-28. What the heroes know about creatures, and how they find it out. Marked **(call)**: a decision made while building; change it if you disagree.*

## The idea

Whoever meets a creature may recognise it. Every hero rolls by themselves, without being asked, and the better the best roll, the more the party knows. It is remembered, and a bestiary will show it. How to use it: `docs/cookbook/let-heroes-know-their-enemies.md`.

## Decisions

- **Nothing is written twice.** There are no entries. `study` reads the creature: numbers, features and their texts. A game with its own creatures has a bestiary without another line.
- **DC and skills from the rulebook**: 10 plus challenge rating, 5 plus for common and 15 plus for very rare creatures, one more piece for every 5 points above. Without training up to DC 10. Skills say with `studies` which types they are about, so a game with its own skills needs no code.
- **Four parts, in a fixed order. (call)** Defence, nature, attack, gifts. The rulebook leaves the choice of the piece to the game master.
- **Never forgotten, tried again at every meeting. (call)** The rulebook allows one try. Here the best result so far counts, so nobody has a reason to load an old save.
- **Versions.** `under` makes a creature a version of another one. Nature and gifts are known by feature, for the whole kind, in both directions. Numbers belong to the version, and its higher challenge rating makes them harder to know.
- **When**: at the start of a fight and when somebody joins it, for whoever sees the creature. Not while walking. **(call)**
- **The chance to hit is not part of it.** It is shown for everybody. Not knowing something never hides what a player needs for a decision.
- **Stories may tell** with the effect `tell-of`.

## Where it is

`packages/rules/src/lore.ts`, with `lore` in the state (level, times met, times beaten, by the id of the creature) and the event `lore`. Old saves begin with nothing known.

## Not built yet

The page of the bestiary and the window for looking closely at an enemy. Where somebody was first met is not kept yet.
