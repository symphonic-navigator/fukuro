# Show players the map, and the way to a quest

Use this to put names on the map of a scene, to say where a quest goes on, to lay a picture under the map, or to change how map and needle look. Between the fights the map is a page of the book: M, or Back on a controller. On the road a small one stands in the corner, with a compass whose float shows the way to the quest.

## Files

| File | What you do there |
|---|---|
| `scenes/<scene>.yaml` | `landmarks`, `map`, `ground-name`, and `name` on floors, places and objects |
| `stories/<name>/*.yaml` | `where` at the objectives of a quest |
| `maps/<scene>.webp` | The picture under the map. `pnpm game . map-picture` takes it |
| `apps/studio/src/parts/map.tsx`, `apps/studio/src/gui/Land.tsx`, `apps/studio/src/ui/player-map.css`, `apps/studio/src/gui/Quest.tsx`, `apps/studio/src/parts/quest.tsx`, `apps/studio/src/parts/minimap.tsx`, `apps/studio/src/gui/LandAround.tsx` | Only for another look |

## Steps

1. Name what one would ask the way to. A landmark is only a name and a sign on the map; nothing in the scene changes.

   <!-- from: scenes/dry-cellar-tavern.yaml -->
   ```yaml
   landmarks:
     - { key: hearth, name: Hearth, at: [17.4, 1.5], sign: flame }
   ```

   `sign` is a symbol of `packages/ui/src/glyphs.ts`, for example `house`, `temple`, `tower`, `well`, `boat`, `tree`, `grave`, `mug`. Without one it is a pin. Another symbol: [add-a-symbol.md](add-a-symbol.md). People the party knows of, golden marks, camps, passages, chests and piles come onto the map by themselves.

2. Say how much of it the party knows. `map: known` is the default: the lie of the land is there from the beginning, darker where nobody has been, and only what lies behind something secret stays covered. With `map: explored` one sees what one has walked past, as in a dungeon.

3. Say where an objective can be done. It becomes a star on the map, or a fishing float if the player follows the quest. Then a small needle beside whoever goes first shows the way.

   <!-- from: stories/tavern/dry-cellar.yaml -->
   ```yaml
   - { id: open-door~r86rw1, text: Get the cellar open, where: cellar-door, done: { state: state.cellar-open } }
   ```

   | `where` | Meaning |
   |---|---|
   | `character.innkeeper` | That person, wherever they are right now. Nobody is shown who hides or is not there |
   | `cellar-door` | A spot, landmark, passage, camp, place, object or creature of a scene, by its key |
   | `old-cellar/ladder` | The same, in this one scene, if several have the key |
   | `[a, b]` | Several. The needle takes the nearest |
   | `{ at: a, when: … }` | Only while the condition is met, alone or in a list. For a door that is still shut, or a way that opens later |

   If it is in another scene, the map shows the way there. Leave `where` out if the player shall search: then the journal says that nobody knows.

4. Take the picture. It shows the scene straight from above, by day and without people. Take it again when the scene changes much. Models that a place reads from files are on it too: it waits for them, if the landscape says how many are missing (`files`).

   ```sh
   pnpm game . map-picture my-scene     # writes maps/my-scene.webp. Without a name: all scenes
   ```

   Without a picture the map is drawn from the squares. Any picture works, a painted one too: it has to show the whole scene, north up. Scenes that are [joined](join-scenes-without-a-seam.md) use the pictures of their regions, unless the joined scene has one of its own.

5. Name the floors, if there are several. The map has a tab for each.

   <!-- from: scenes/broken-fort.yaml -->
   ```yaml
   ground-name: The yard
   ```

6. The player sets waypoints of their own on the map: right mouse button, X, or the button in the note. They need nothing from you. They lie in `world.pins` of the scene and are saved with it. While `world.following` names one, such as `pin:1`, the needle leads there. A script or a page of a game can use `setPin`, `followPin`, `leavePin` and `dropPin` of `packages/crpg/src/pins.ts`.
7. Only for another look, or a window of your own: `playerMap` has everything that may be drawn: `floors` with `squares` (known ones, and `seen` if somebody has been there), `hidden` squares that a picture has to cover, and `spots`.

   <!-- from: packages/crpg/test/explore.test.ts -->
   ```ts
   const map = playerMap(t.world, t.deps)
   ```

   Where to go is a question without any drawing in it. `tale.pointer` says who is shown the way, in which direction it goes on (`toward`, one square long, along the real way around houses and over bridges), and how many squares are `left`. An arrow, a needle or a line of words can be made of it. `Quest.tsx` has the needle on the ground, the float above the goal, and the line in the corner with how far it is. The quest the player has picked is saved in `world.following`; the first main quest counts until they pick one.

   What the map does (looking around, coming closer, stepping from mark to mark) is in `apps/studio/src/story/atlas.ts`, for all three ways of steering it.
8. The small map needs nothing from you: it shows the same picture, the same dark and the same marks, without furniture. Players choose under Options, Game, whether it turns with the view (the default), has north up, or is not there. A game without it, for a maze in which one is to get lost: `minimap: { hide: true }` in [`interface/layout.yaml`](arrange-the-screen.md). Another compass: [replace the piece](replace-a-piece-of-the-screen.md). It is worked out anew once a second at most, `tale.landAround`.

## Check

```sh
pnpm check                    # says if a landmark has an unknown sign, or a quest a place that is in no scene
npx vitest run packages/crpg/test/explore.test.ts packages/crpg/test/goals.test.ts packages/crpg/test/pins.test.ts apps/studio/test/atlas.test.ts
pnpm dev                      # Play, get a quest, press M and J
```

## Pitfalls

- Never draw the map from the scene itself: it would show secret doors, hidden traps and rooms nobody has entered.
- A landmark is on the map from the beginning, if the scene is `known`. Do not name what shall be a surprise.
- Whoever picks a person or a spot of the story on the map goes there and talks to them, or looks at it. A landmark is only a place to walk to.
- A landmark, a thing and a passage with the same name, less than three squares apart, are one mark. With different names they are two.
- Put a landmark beside the place where people of a quest stand, not on top of them. Their names would lie over each other.
- `where` gives away where somebody is. The journal should say as much.
- A spot is a goal even if nothing can be done there yet. Two quests that follow each other, a key and then the way home, need `when` at the second one, and the first as a [part](make-a-quest-of-parts.md) of it. Otherwise the needle shows whoever follows the main quest a way that is still shut.
- `Atlas` of `@fukuro/crpg` is for authors and knows everything. The one in `apps/studio/src/story` is the open map of the player.
- The party explores while it walks. What happens in a fight is added when it takes its next step.
