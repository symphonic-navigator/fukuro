# Experience and levels

*2026-12-26. Asked for by Chris. What he decided is marked **[Chris]**. Marked **(call)**: a decision made while building this; change it if you disagree.*

## What we want

- Experience points, also for other things than fights: quests, conversations, checks, discoveries. **[Chris]** The designer says what each is worth. **[Chris]**
- The curve is the one of the rulebook. The designer can change its steepness with one dial, or write own numbers. **[Chris]** The dial counts fights per level and is only a guide value.
- Whoever avoids a fight gets as much as whoever wins it. **[Chris]**
- Heroes who wait at home get the same. **[Chris]** A setting can change that.
- Hooks before and after, so that features and games can change it. **[Chris]**

**Not now:** building a new hero from nothing, taking levels back, experience as a price for magic, classes above level 5.

**Would be a failure:** the same thing pays twice; a level that ends a conversation or a fight halfway; a hero who is stuck because a choice was not made; a window that knows classes by name.

## The curve

`packages/rules/src/experience.ts`. The medium curve of the rulebook is 20 fights that fit a party of four for each level. So the dial `fights-per-level` stretches every step by the same factor, and 20 is the rulebook. Own numbers replace single levels; what comes after them goes on with the steps of the curve. Behind level 20 the steps go on doubling every two levels. A curve on which a level costs no more than the one before is refused.

Somebody who begins at a higher level counts as if they had earned it. So old saves and ready-made heroes need no care.

## What gives experience

| What | How much by default | Counts once for |
|---|---|---|
| Beaten enemies, also those who ran away | what their challenge rating is worth in the rulebook | each creature |
| Enemies overcome in another way: effect `overcome` | the same | each creature, together with the line above |
| A completed quest | half a fight that fits the party | each quest |
| A check that succeeds in a conversation | a tenth | each check |
| Something hidden that is found, a lock that is picked | a tenth | each thing |
| The effect `experience` | what it says | every time |

- The amounts except enemies are measured in fights that fit the party, so they stay right at every level. **(call)**
- The whole is divided among the living who are there. Those at home get as much as one of them. The dead get nothing. **(call)**
- When the party flees, only enemies who are dead count. **(call)**
- `worth` on a quest outcome or a check makes a single one count more or less.
- The story engine knows nothing about experience. After a commit it tells the host what was done (`follow`), and the host pays.

## Going up

One command, `level-up`, holds the whole choice: class, archetypes for a new class, picks of the class, feats, ability point, skill points, spells. It is refused as a whole, with a sentence that says why.

- Any time outside of a fight, not only at a rest. **(call)**
- Choices can wait. What was left open can be chosen later with the same command. **(call)**
- Only what makes a build worse than before is refused. A hero who was already against the rules can still go up.
- Hit points are the average of the hit die, as for all heroes of the engine.
- New spell slots can be filled at once. Slots that are used stay used until a rest. **(call)**
- There are no extra points for a favoured class yet. **(call)**

Hooks: `experience.gaining` (change or stop an amount), `level.costing` (another pace for one hero), `level.gained` (something happens). Which classes, feats and picks there are comes from the content, and goes through the moments that were there before.

## The window

A page "Level" in the window of the heroes: K, a tab, the wheel of the controller, a double click on a portrait with a golden arrow. On the left is what there is to choose, on the right what it changes: numbers before and after, new abilities, and what is still open. Nothing happens before "Take level". A plan waits while the window is closed. `openPicks`, `featureOptions` and `levelPreview` in the rules do the thinking, so a window of another game needs nothing but them.

What the party gains appears as news at the top, whoever gave it: the Studio compares the heroes before and after each change.

## The save

New fields with a default, and no new format: `experience` and `raised` for each creature, and `awarded` in the running world, the list of what has been paid for.
