# Losing control: fear, charm, domination, confusion

Status: built. Package 6 of the list of missing features. What the author of the code decided alone is marked "call".

## What it is for

Somebody is not their own master any more, for a while or for good. It works for heroes and for enemies in the same way. The computer steers them, and the player sees who it is, why, and for how long.

## Approaches

1. **Change `side` and `controller` while it lasts, and put them back.** Simple, but every way out has to put them back: the end of the spell, of the fight, a death, an old save. One forgotten way and a hero stays an enemy.
2. **Work it out from what is on the creature.** One rule, `control`, set by a feature. Who steers somebody, and whose side they are on, is asked for whenever it matters. Nothing has to be put back. Chosen.
3. **A list of the possessed in the fight.** The same trouble as 1, and it knows nothing outside of a fight.

For those who are lost for good the side does change: there is no way back.

## The rule `control`

| Value | What they do | Whose side | Who steers |
|---|---|---|---|
| `own` | what they want | their own | as before |
| `flees` | run from the source, and from enemies | their own | the computer |
| `comes` | go to the source | their own | the computer |
| `berserk` | strike at the source if somebody else is the source, otherwise at whoever is closest | nobody's | the computer |
| `serves` | fight for the source | that of the source | whoever steers the source |
| `befriended` | stand aside, and see a friend in the source | their own | the computer |

- `World.controlOf(id)` says what has taken hold: `{ kind, by, feature, instance }` or null. `sideOf(id)` and `handOf(id)` follow from it. If several have taken hold, the first one in the order flees, comes, berserk, serves, befriended counts.
- An aura cannot set the rule. An aura asks who is an ally, and that would ask the aura.
- Call: whoever serves a hero is played by the player. That is what the spell promises.

## The end of a fight

- An enemy who serves the party, or who is befriended by it, does not count as standing. If nobody else is left, the fight is won. They leave, and count as beaten. (Call: the alternative is a dominated goblin that has to be killed in the end.)
- A hero who is befriended still counts, and the enemies strike at them. That breaks the charm. So nobody waits forever.
- Heroes are free after a fight, as with sleep and fear.

## The content

- Fear has four steps: shaken, frightened, panicked, cowering. Two of them at once become a worse one. `feature.applying` can now put another feature in the place of the one that comes.
- Spells: Cause Fear, Scare, Fear, Remove Fear, Charm Person, Charm Monster, Confusion, Dominate Person. Command has its two missing words, approach and flee.
- Confusion throws d100 at the start of each turn. Whoever has been attacked strikes back instead.
- Call: whoever is dominated gets the new save at every start of a turn while somebody of their own side is there. The book gives it "against their nature", and to strike at friends is that.
- Call: there is no opposed Charisma check to talk a charmed creature into fighting. It stands aside.

## Lost for good

`turnAgainst(world, who, { source, side, feature })`: a hero leaves the party, takes what they wear along, and is an enemy from now on, in the middle of a fight too. A story does it with the effect `lose`, a script with the handler `lose-hero`, such as when a leaning reaches its end. A story asks for the fact `lost`. The effect `join` brings somebody back.

**The main hero is never lost.** The moment `hero.lost` is told with `main: true`, the log says it, and nothing else happens. The ending of a game takes over from there.

## Not in it

- The ending of a game when the main hero is lost.
- Orders for a charmed creature.
