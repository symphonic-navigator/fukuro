# Lead to another scene

Use this when the party shall leave a scene and arrive in another one: down into a cave, through a gate, into a dream. To walk across without a dark picture: [join-scenes-without-a-seam.md](join-scenes-without-a-seam.md).

## Files

| File | What you do there |
|---|---|
| `scenes/<here>.yaml`, `scenes/<there>.yaml` | `passages`, one in each |
| `stories/<name>/*.yaml` | Only if the story sends them, forbids it, or answers to it |

## Steps

1. Put a passage into both scenes. In the Studio: **Ways to other scenes** in the list on the left, then click where they leave.

   <!-- from: scenes/old-cellar.yaml -->
   ```yaml
   passages:
     - { key: down, name: Down to the cave lake, at: [16.5, 10], to: cave-lake }
   ```

   <!-- from: scenes/cave-lake.yaml -->
   ```yaml
   passages:
     - { key: up, name: Up to the old cellar, at: [19.5, 25.5], to: old-cellar }
   ```

   The player sees a golden sign there. A click, and the party walks to it, the picture goes dark, and they stand beside the way back. While it is dark, only the name of the other scene is on the screen, the `name` in its file, and below it a bar if the figures over there take a moment: [show-what-is-loading.md](show-what-is-loading.md). The interface goes and comes back with the picture.

   | Field | Meaning |
   |---|---|
   | `to` | The file of the other scene, without `.yaml` |
   | `arrive` | The key of a passage, spot or camp over there. Without it: the passage that leads back |
   | `through` | The key of a door or trapdoor. The way is open only while that is open. `state: locked` without a `dc` and without a key is a gate that only the story opens. The sign and the door are one to the player: a press on either opens it first, with the key if they have it, and the next press goes. While it is open, a press on it goes through and never shuts it |
   | `secret` | The key of a secret. Nobody sees the way before it is found |
   | `height` | On which floor, in feet |

2. Both scenes name the same `story`, or the scene they go to names none. The party of the first scene goes on. Heroes in the files of the others are there for trying that scene by itself; they stay out when a party arrives.

3. From a story: send them, forbid it, answer to it, or change something in a scene where nobody is.

   ```yaml
   effects: [{ do: travel, with: { to: cave-lake, arrive: up } }]
   ```

   ```yaml
   preflight: { on: travel, with: down, forbid: Not without a light. }
   ```

   ```yaml
   when: { happened: travelled, with: { to: cave-lake } }
   ```

   ```yaml
   effects: [{ do: set-object, with: { object: old-cellar/gate, to: open } }]
   ```

   Somebody can go to another scene while the party is elsewhere, and is found there at the place of their entry, also if the party has never been there. The scene needs a creature with this character. `away: true` keeps it empty until then. The proof of a quest tries every event that a reaction waits for, so this is much cheaper than a reaction to `travelled` that lets somebody arrive:

   ```yaml
   effects: [{ do: arrive, with: { character: character.tam, in: old-cellar } }]
   ```

   To ask the player before they go, and let them turn back: [ask-before-a-step.md](ask-before-a-step.md). `anyway: true` beside `to` carries them off without a question.

   `with` in `preflight` is the key of the passage, or the scene it leads to. The scene also works for a journey that the story sends them on. The event `travelled` has `to` and `from`. An object of another scene is written `scene/key`.

4. Nothing is needed for what happens over there meanwhile. A scene sleeps while nobody is there, and the time is made up when the party comes back:

   - Who is dead stays dead, what was taken is gone, doors stand as they stood.
   - Spells run out, guards stand where their round has taken them, merchants have new goods.
   - After 8 hours the wounded are well again.
   - A hero who goes through a passage without the others is asked first: everybody comes along, or only they go. Whoever stays behind waits there. The page Camp of the book says so. Where the story sends the party with `travel`, everybody goes, also those who were on their own.

5. A scene that is only for trying things out gets `tryout: true` at its top. The Studio opens it, and ways lead there while you work. The finished game (`pnpm player`) has neither the scene nor any passage to it. Nothing that a quest or a dialogue needs may lie in such a scene.

   ```yaml
   name: Test room
   tryout: true
   ```

## Check

```sh
pnpm check          # says where a way leads nowhere, and what cannot be reached
npx vitest run packages/crpg/test/travel.test.ts apps/studio/test/travel.test.ts
pnpm dev            # open "The old cellar", press Fight, win, and click the golden sign
```

## Pitfalls

- Nobody leaves in the middle of a fight.
- The scene has to be saved in a file. A new scene that was never saved cannot be left: nobody would find the way back.
- Put a passage where the whole party has room beside it, and not in sight of enemies, unless the fight shall begin at once.
- A key is used once among the passages, spots and camps of a scene. Otherwise nobody knows where to arrive.
- Never rename a scene file, or a passage somebody may arrive at, after a release: saves know the file. If it has to be, [bring-old-saves-up-to-date.md](bring-old-saves-up-to-date.md).
