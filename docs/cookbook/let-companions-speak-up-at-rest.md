# Let companions speak up at a rest

Use this when somebody has something on their mind and shall come up with it by themselves: at the fire in the evening, in the morning, or on the road when the player has time. And when something of your own shall happen before the party sleeps, such as cooking.

One of them speaks up by themselves at a rest. Everybody else who wants to talk has a sign over their head, on their face in the party, and on the page Camp. Nobody forgets anything: they wait until the player has listened, or until the story says that it is too late.

For a bubble over anybody else, such as a mayor who has work for the party: [show-who-has-something-to-say.md](show-who-has-something-to-say.md).

## Files

| File | What you do there |
|---|---|
| `stories/<name>/*.yaml` | The dialogue, with `wants-to-talk` |
| `game.yaml`, under `settings`, or `stories/<name>/settings.yaml` | `scenes-at-rest`: how many speak up by themselves |

## Steps

1. Give the speaker a character. In the scene, a hero needs `character` and `side: heroes`:

   <!-- from: scenes/fire-at-the-ford.yaml -->
   ```yaml
     - { key: pell, character: character.pell, side: heroes, hero: rogue 3, at: [10, 10] }
   ```

2. Write a dialogue with a `voice`, and say when they want to talk:

   <!-- from: stories/ford/talks.yaml -->
   ```yaml
   voice: character.pell
   # From the beginning on. After a few nights nobody needs to hear it any more.
   wants-to-talk: { when: { here: character.pell }, until: { state: state.nights, at-least: 3 } }
   ```

   | Field | Meaning |
   |---|---|
   | `when` | From the moment this is met they want to talk. It stays so, even if the condition is not met any more. Every [condition](../authoring/story.md) works, also a [value between two people](keep-a-value-between-two.md) |
   | `until` | The story has overtaken it: they do not want to any more. Leave it out if it can always be said |
   | `at` | `evening`, before the sleep (the default), or `morning`, after it |
   | `urgent` | Of several, the highest comes first, then whoever has waited longest. 0 if you leave it out |
   | `with` | Characters who have to be there as well |
   | `only-at-rest` | `true`: only for the fire. Nobody sees a sign on the road, and the page Camp offers it |

3. A talk that belongs to the fire:

   <!-- from: stories/ford/talks.yaml -->
   ```yaml
   wants-to-talk: { when: { state: state.nights, at-least: 1 }, only-at-rest: true }
   ```

4. How many begin by themselves in one rest is a setting. 1 is the default. With 0 all of them wait until the player talks to them:

   ```yaml
   scenes-at-rest: 0
   ```

5. Something else before the sleep, such as cooking: a reaction to `rest-begins`. It can start a dialogue, a sequence or a fight, or run an effect or a script of yours. The sleep comes when it is over. It does not count as one of the `scenes-at-rest`. With `again: true` it happens at every rest.

   <!-- from: stories/ford/supper.yaml -->
   ```yaml
   when: { happened: rest-begins, with: { kind: night, camp: fire } }
   effects: [{ start: dialogue.supper }]
   ```

   The order of a rest: `rest-begins` and what it starts, those who speak up in the evening, the sleep, `rested`, what that starts, and whoever speaks up in the morning if nobody has yet.

6. To call the rest off, such as for a raid, use the effect `{ do: stay-awake }`. A fight does it by itself. Whoever wanted to talk still does.

7. Prove it: in a playthrough, `{ talk: dialogue.first-night }` works only once they want to talk.

## Check

- `pnpm story stamp stories/<name>` and `pnpm story check stories/<name>` find nothing.
- `npx vitest run packages/story/test/wanting.test.ts apps/studio/test/company.test.ts` passes.
- `pnpm dev`, open "The fire at the ford", press Play. Pell has a sign. Press N, then Sleep: the pot boils, and then Pell speaks up. After the night, Iselin has a sign on the page Camp.

## Pitfalls

- A dialogue is heard once. Leaving early counts as heard.
- Whoever wants to talk begins with this, whatever their usual `dialogue` is. The next time it is the usual one again.
- Somebody speaks up at a rest only if they are with the party: come along, are at the same camp, or stand within 30 feet. Everybody else waits.
- If the one who goes first wants to talk, somebody else of the party listens. A hero who is alone has nobody to tell it to.
- A quest that needs such a talk needs a `when` that is certain to come, and no `until` that can come before it. `pnpm story check` tells.
- There are no short rests yet. Ask for `kind: night`, so that yours does not go off at another kind of rest later.
