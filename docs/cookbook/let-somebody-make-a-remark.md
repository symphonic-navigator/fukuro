# Let somebody make a remark in passing

Use this for a bark: a line over the head of whoever says it, while the game goes on. It opens no conversation and waits for no answer.

## Files

| File | What you do there |
|---|---|
| `stories/<name>/*.yaml` | The bark, and what makes somebody say it |
| `assets/heroes/files/line-<ID>.mp3` | A recording, if it shall be heard: [give-a-story-voices.md](give-a-story-voices.md) |

## Steps

1. Write the bark. `pnpm story new bark <name> stories/<story>` gives you one to begin with.

   <!-- from: packages/story/test/bark.test.ts -->
   ```yaml
   ---
   id: bark.pond
   summary: At the pond.
   lines:
     - { id: has-rod, text: 'At last, a use for my rod, <name>!', when: { held: group.rods } }
     - { id: no-rod, text: I wish I had brought my rod. }
   ```

   The first line whose condition is met is said. `held` takes an item, or a group for a whole kind of items: put `groups: [group.rods]` on each of them.

2. Say who speaks. Without `voice` it is `speaker`: whoever of the party goes first. `voice: main` is always the hero of the player. `voice: character.brana` is somebody else, for the whole bark or for a line. Lines of people who are not there are left out. There means anywhere in the scene, however far away. A companion who can also stay behind in this scene needs `when: { in-party: character.brana }` on the line, or their voice comes from nowhere.

3. `pick` says which lines are said, of those that fit:

   | `pick` | Said |
   |---|---|
   | `first` | the first one (normally) |
   | `in-turn` | another one each time, then from the beginning |
   | `all` | all of them, one after the other: a short exchange |

   <!-- from: stories/ford/barks.yaml -->
   ```yaml
   pick: all
   ```

   Two lines of the same person make a pause for effect. `pause` is the silence before a line, in seconds:

   ```yaml
   pick: all
   lines:
     - { id: somebody-should, text: "Perhaps somebody should have a look at…" }
     - { id: at-it, text: "… it?", pause: 2 }
   ```

4. Let it be said. Where the party walks: `says:` of a trigger, see [react-to-where-the-party-walks.md](react-to-where-the-party-walks.md). Anywhere else with the effect, in a reaction, a dialogue, a quest or a hook:

   <!-- from: stories/ford/barks.yaml -->
   ```yaml
   effects: [{ say: bark.back-at-the-fire }]
   ```

5. A remark about what the player has just put on somebody: a reaction to `puts-on` or `takes-off`.

   <!-- from: apps/studio/test/clothes-remarks.test.ts -->
   ```yaml
   when: { happened: takes-off, with: { who: character.smith, item: item.chain-shirt } }
   effects: [{ say: bark.cold }]
   ```

   The story hears of it once the page is closed, so nobody talks while the player still tries things on. Only what is different then counts: on and off again is nothing. Without `who` it is anybody of the party, without `item` anything. `once: true` on the reaction says it only the first time. Weapons count too, also when somebody changes to another set of weapons. What the story itself puts on somebody with `equip` is not heard: say the line right there, see [let-somebody-put-something-on.md](let-somebody-put-something-on.md).

6. Stamp it: `pnpm story stamp stories/<name>`. `pnpm story lines stories/<name>` then lists the lines that can be spoken. A recording plays by itself as soon as it is there.

## Check

```sh
pnpm story check stories/<name>
npx vitest run packages/story/test/bark.test.ts apps/studio/test/teller.test.ts   # in a game: pnpm check
pnpm dev       # press Play: the text stands over the head and goes along with the figure
pnpm play      # in a game: the same in the finished game
```

## Pitfalls

- Keep it to one short sentence. The text stands as long as the recording lasts, or as long as it takes to read, at least three seconds.
- A bark that comes while somebody talks waits until the conversation is over. A conversation cuts off a bark. What had not been said yet comes once the party walks again. The line that was being said comes again only if it had lasted less than a second, and only once. If the next line has a `pause`, it needs the one before: then both come, also only once. If a fight begins first, all of it is forgotten. Whoever is gone by then stays silent.
- The party may go to another scene while somebody makes a remark: they finish it on the way, and what still waited comes after it. Only who comes along speaks.
- Only one voice sounds at a time. A shout in a fight cuts off the recording of a bark: its text then stays as long as it takes to read. The next line waits until nobody shouts.
- The text goes along with the head, but never under the box of the quest: there it moves below or beside it.
- Nobody has to notice a bark. What the player needs for a quest belongs into a dialogue or the journal.
- Whoever has remarks but no `dialogue` and no shop is not offered to talk to: a click on them walks there.
- What was said can be asked for: `{ happened: barked, with: { bark: bark.pond } }`. A trigger with `times: every` needs that, or `pick: in-turn`, or people repeat themselves.
- A playthrough brings a remark about clothes about with `{ report: puts-on, with: { who: character.smith, item: item.full-plate } }`.
- Whoever saves and loads while the page is still open hears nothing about what was changed on it.
- A recording exists once per line, not once per speaker. Lines of `speaker` sound the same whoever says them, so record lines of named people first.
