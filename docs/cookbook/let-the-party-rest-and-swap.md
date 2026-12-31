# Let the party rest, and swap companions

Use this to say where the party can sleep, where the player decides who comes along, and what the story makes of a night.

## Files

| File | What you do there |
|---|---|
| `scenes/<name>.yaml` | Camps, `rest`, `swap`, and who waits at home |
| `game.yaml`, under `settings`, or `stories/<name>/settings.yaml` | The same for all scenes of the game or of a story, and the size of the party |
| `stories/<name>/*.yaml` | Reactions to a night, and who refuses to stay behind |

Who speaks up at the fire, and what happens before the sleep, is another recipe: [let-companions-speak-up-at-rest.md](let-companions-speak-up-at-rest.md). What a night heals, too: [change-what-a-night-does.md](change-what-a-night-does.md). How dangerous it is, and what a resting place gives, too: [choose-how-a-game-rests.md](choose-how-a-game-rests.md). What it costs, too: [make-nights-cost-food.md](make-nights-cost-food.md). What one sees of it, too: [change-what-one-sees-of-a-night.md](change-what-one-sees-of-a-night.md). What becomes of heroes who fall in a fight, too: [let-heroes-fall-and-get-up.md](let-heroes-fall-and-get-up.md).

## Steps

1. Put a camp into the scene. It is a mark on the ground that opens the page "Camp" of the book. A campfire, the taproom of an inn or the gate of a home base work the same way.

   <!-- from: scenes/fire-at-the-ford.yaml -->
   ```yaml
   swap: camps
   camps:
     - { key: fire, name: The fire, at: [7, 9], radius: 25, home: true }
   ```

   `radius` is in feet. Whoever stays at home stands around the camp with `home: true`, or around the first one.

2. Decide where one may rest and where one may swap. Both words take the same three values:

   | Value | `rest` | `swap` |
   |---|---|---|
   | `anywhere` | where the party stands. The default | wherever the party is |
   | `camps` | only at a camp. From elsewhere the window has **To the camp** and **Go back** | only at a camp. The default |
   | `nowhere` | not at all | only the story does it |

   In a scene they count for this scene. In the settings of the game or of a story they count for all scenes that say nothing. Six come along at most, if you do not say otherwise; `party-size: any` takes the limit away:

   <!-- from: stories/ford/settings.yaml -->
   ```yaml
   # How many come along. The others wait at the fire.
   party-size: 3
   ```

3. Say who waits at home. `reserve: true` works for heroes. A `character` with a dialogue can be talked to there; anybody else opens the window.

   <!-- from: scenes/fire-at-the-ford.yaml -->
   ```yaml
   - { key: iselin, character: character.iselin, side: heroes, hero: wizard 3, reserve: true, at: [6, 6.5] }
   - { key: dagna, hero: cleric 3, reserve: true, at: [4.5, 9.5] }
   ```

4. Let the story hear of the night. The event is `rested`, with `camp` if it was at one. Before the sleep it is `rest-begins`. A reaction fires once; with `again: true` it fires every time.

   <!-- from: stories/ford/ford.yaml -->
   ```yaml
   when: { happened: rested }
   again: true
   effects: [{ change: state.nights, by: 1 }]
   ```

   It may also start a dialogue or a fight. That begins when the player gets up:

   <!-- from: stories/ford/ford.yaml -->
   ```yaml
   when: { happened: rested, with: { camp: fire } }
   effects:
     - { do: arrive, with: { character: character.tam } }
     - { start: dialogue.tam }
   ```

5. Forbid something, with the reason the player reads. `on` is `swap` (with the character) or `rest` (with the key of the camp, or `nowhere`). With `redirect: dialogue.x` in place of `forbid` a conversation begins instead.

   <!-- from: stories/ford/ford.yaml -->
   ```yaml
   preflight: { on: swap, with: character.brana, forbid: "Brana: I'm not staying behind while there are wolves." }
   ```

6. Do it from a story: `{ do: rest }`, `{ do: bring-along, with: { who: character.iselin } }` and `{ do: send-home, with: { who: character.iselin } }`. The events are `comes-along` and `stays-home`, each with `who`.
7. Give them all of a night at once, without sleep: `{ do: renew }`. No time passes, the event `rested` does not happen, and only those who come along get it. For a blessing or a holy spring. Say which with `{ do: renew, with: { words: The blessing of the spring } }`: the player reads "The blessing of the spring: The party is rested" at the side, right away, also in the middle of a conversation. `rest` takes `words` as well. The event is `renewed`.
8. Give back only some hit points: `{ do: heal, with: { dice: 2d8, party: true } }`, rolled for each of them. Without `party` it is one, `character` or whoever talks. The player reads "Healed: Ann +9" at the side. For a spring that helps everybody once a day, `once` names a feature of yours that marks whom it has healed, for so many `hours`, or until the next night: `{ do: heal, with: { dice: 2d8, party: true, once: feature.drunk-from-the-spring, hours: 24 } }`. Whoever was unhurt is not marked. The fact `hurt` says how many hit points somebody lacks. Offer the drink only while it does something, with a derived state for each of them:

   <!-- story: crpg -->
   ```yaml
   id: state.can-be-healed
   summary: Hurt, and has not drunk from the spring today.
   kind: flag
   owner: character
   when: { all: [{ fact: hurt, of: owner, at-least: 1 }, { none: [{ fact: feature, of: owner, includes: drunk-from-the-spring }] }] }
   ```

   Then the option has `when: { state: state.can-be-healed, of: anyone }`.

   Add a playthrough that wounds somebody first, with the step `{ do: wound, with: { points: 5 } }`. In the check nobody is ever hurt, so without it the search for a way to that option goes on for minutes and finds none. The effect `wound` works in a story, too. Nobody falls by it.

## Check

- `pnpm story stamp stories/<name>` and `pnpm story check stories/<name>` find nothing.
- `npx vitest run packages/crpg/test/camp.test.ts apps/studio/test/company.test.ts` passes.
- `pnpm dev`, open "The fire at the ford", press Play, then N. Rest, and swap somebody.

## Pitfalls

- Nobody can rest or swap while an enemy who can reach the party is within 60 feet. An enemy in hiding is not mentioned.
- With `rest: camps` the party can go to the camp and back from anywhere. If the camp lies in the same scene as the danger, put it where no way leads out, or the visit is a shortcut.
- A scene in which nobody waits at home and rest is `anywhere` needs no camp at all.
- `bring-along` ignores `party-size`: the story knows best. `join` does not: whoever joins a full party goes home.
- Somebody has to come along. The last one cannot be sent home.
