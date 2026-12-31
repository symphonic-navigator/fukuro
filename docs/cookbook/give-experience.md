# Give experience for more than fights

Use this when the party shall learn from a conversation, a quest, or from getting past somebody without a fight.

## Files

| File | What you do there |
|---|---|
| your quests and dialogues | `worth`, or the effects `overcome` and `experience` |
| `game.yaml` | Only for what all of them are worth: [set-the-pace-of-levels.md](set-the-pace-of-levels.md) |

## Steps

1. Do nothing first. These give experience by themselves, each only once: beaten enemies, a completed quest, a check that succeeds in a conversation, a hidden thing that is found, a lock that is picked.

2. Make a single quest or check worth more or less with `worth`. 1 is the usual, 3 is three times as much, 0 is nothing. It stands in the outcome of a quest, or beside the `dc` of a check:

   ```yaml
   outcomes:
     - { id: saved, text: Everybody got out., worth: 3 }
     - { id: fled, text: Only we got out., status: failed }
   ```
   ```yaml
   check: { skill: diplomacy, dc: 15, worth: 2 }
   ```

3. Whoever gets past an enemy with words or sausages should get as much as with a sword. Say so with `overcome`, where the story lets them go away. It gives what the fight would have given, and never twice, also if there is a fight later:

   <!-- from: stories/tavern/dog-and-doors.yaml -->
   ```yaml
   effects: [{ take: item.sausage }, { do: overcome, with: { character: character.fat-rat, times: 2 } }, { fate: character.fat-rat, becomes: departed }]
   ```

   `times` is for one character who stands for several creatures. The scene has to say who the character is, with `character:` at the creature.

4. For everything else there is `experience`: `fights` counts in fights that fit the party, so it stays right at every level. `each` is a plain number for every hero.

   ```yaml
   effects:
     - { do: experience, with: { fights: 0.5 } }
     - { do: experience, with: { each: 200 } }
   ```

5. From code: `earn(world, content, key, { reason: 'story', fights: 0.5 })` in `packages/crpg`, with a key that is given only once, or `null`. Inside the rules it is `award(w, …)`.

## Check

- `pnpm story check` for your story: no errors.
- In the Studio press Play and do it. "Experience +…" appears at the top, and the log has a line for each hero.

## Pitfalls

- A failed quest gives nothing by itself. Give it `status: completed` or an `experience` effect if it should.
- Enemies who come at night give it to each hero only once at each level in each place, if the game says nothing else: [choose-how-a-game-rests.md](choose-how-a-game-rests.md).
- A check counts by its option or place, and only its first success. Trying it again gives nothing more.
- `overcome` needs somebody with a sheet in the rules. Somebody who only talks is worth nothing; the engine says so.
- The check of stories plays without experience, so conditions on it cannot be proven there.
