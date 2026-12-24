# Rulings

Where the rules are ambiguous, or where we chose to differ, one line says what we do and why. "Later" marks things left out on purpose.

| Topic | What we do | Test |
|---|---|---|
| Partial squares | A square is open if at least half of it, and its middle, is free of walls and furniture. | `packages/crpg/test/scene.test.ts` |
| Areas | Counted on the grid the way the rulebook draws them: a 20-foot burst covers 44 squares. An area starts at a grid corner. | `packages/rules/test/basics.test.ts` |
| Full attack | One command per attack. After the first you may still decide to move instead. | `packages/rules/test/fight.test.ts` |
| Spells that take a round to cast | Sleep takes a full-round action and works at once, instead of just before the next turn. Later. | `packages/rules-data/test/slice.test.ts` |
| Web | Those who are stuck cannot move and get -2 on attacks and -4 Dexterity until they break free with a standard action. Burning webs: later. | `packages/rules-data/test/slice.test.ts` |
| Wizard's bonus feat at level 5 | Spell Focus and Combat Casting may be chosen, because metamagic and crafting feats don't exist yet. | |
| Opposition schools, arcane bond | Later. | |
| One-handed weapons in both hands | Always count as one-handed. Later. | |
| Rusty equipment of skeletons | The broken weapon and armor are items of their own. | |
| Average hit points | Monsters and heroes use average hit dice, heroes the maximum at level 1. | `packages/rules-data/test/slice.test.ts` |
