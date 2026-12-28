# Casting in the open world

*2026-12-28. Spells that harm or are aimed at the ground, while nobody fights. Marked **(call)**: a decision made while building; change it if you disagree.*

## The idea

A spell can be the first blow, as an attack always could. It is aimed as in a fight: the same circles, the same die, the same buttons. How to use it: `docs/cookbook/let-heroes-use-abilities-on-the-road.md`.

## Decisions

- **Nobody notices: the spell goes off at once**, before anybody can act, in the surprise round. Whoever is on guard rolls for initiative first, and the spell stays ready until it is the caster's turn. Nothing is used up before it goes off. **(call)**
- **Spells of a whole round** do not fit into the surprise round. They stay ready for the first turn after it. **(call)**
- **Only people of the party struck, or nobody**: no fight. The spell is done, and enemies within 120 feet who hear it go and look. A hero whom it fells gets up with an injury, as after a fight. **(call)**
- **The ground stays as it is.** A web lies there for as long as the spell says, and holds people once a fight begins there. Between fights it does nothing. **(call)**
- **Whoever is no enemy is never offered.** They can be meant with the free pointer. The text warns, and it is an attack on them. **(call)**
- **Summoning** takes the first creature of the list without asking. **(call)**
- **Still only in a fight**: a full attack, maneuvers, charges, and what lasts for a fight.

## How it works

On the road there are no squares. While somebody aims, `momentOf` makes a fight that never begins: everybody on the closest free square, the caster to move. The rules answer all questions about range, sight and who is caught on it. `doStrike` asks it who would be struck. Somebody: the caller begins the real fight and casts there, with the usual command. Nobody: the spell is done in the moment, and what it changed goes back into the world.

## Not built

- The chance beside every skill in the bar before one has chosen it. In a fight it is there.
- Ground that harms people who walk over it between fights.
